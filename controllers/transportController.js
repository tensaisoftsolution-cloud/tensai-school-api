const Transport = require('../models/Transport');
const User = require('../models/User');


// 🌟 MATH ENGINE: Calculates distance between two GPS coordinates
const getDistanceMeters = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
    const R = 6371e3;
    const p1 = lat1 * Math.PI/180;
    const p2 = lat2 * Math.PI/180;
    const deltaP = p2 - p1;
    const deltaLon = (lon2 - lon1) * Math.PI/180;
    const a = Math.sin(deltaP/2) * Math.sin(deltaP/2) + Math.cos(p1) * Math.cos(p2) * Math.sin(deltaLon/2) * Math.sin(deltaLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; 
};
// @desc    Get the Driver's Live Manifest
// @route   GET /api/transport/manifest
// @access  Private (Driver)
const getDriverManifest = async (req, res) => {
    try {
        const driverId = req.user._id;
        const schoolId = req.user.schoolId;

        // 1. Try to find the existing active Transport document for this driver
        let transport = await Transport.findOne({ driverId }).populate('students.studentId', 'name nameAr studentClass photo pickupLocation');

        // 2. Auto-Generate the route if it's their first time opening the app!
        if (!transport) {
            const driver = await User.findById(driverId);
            if (!driver.assignedRoute) {
                return res.status(400).json({ message: "No route assigned to this driver. Contact Administration." });
            }

            // Parse the JSON route we saved earlier
            let routeData = {};
            try { routeData = JSON.parse(driver.assignedRoute); } catch(e) { routeData = { name: driver.assignedRoute }; }

            transport = await Transport.create({
                schoolId,
                routeName: routeData.name,
                busPlate: routeData.vehicle || "N/A",
                capacity: routeData.capacity || 30,
                driverId,
                students: [], 
                status: 'idle'
            });
        }

        // 🌟🌟🌟 THE SYNC ENGINE (THE MISSING LINK) 🌟🌟🌟
        // Find all students who have this EXACT route selected in their profile
        const activeStudents = await User.find({
            schoolId: schoolId,
            role: 'student',
            transportMode: transport.routeName // Matches the Bus Name!
        }).select('_id');

        // Map existing students to preserve their check-in status during the trip
        const existingMap = new Map();
        transport.students.forEach(s => {
            if (s.studentId) {
                const sid = s.studentId._id ? s.studentId._id.toString() : s.studentId.toString();
                existingMap.set(sid, s);
            }
        });

        // Rebuild the manifest array safely
        let isModified = false;
        const syncedStudents = activeStudents.map(student => {
            const studentIdStr = student._id.toString();
            if (existingMap.has(studentIdStr)) {
                return existingMap.get(studentIdStr); // Keep them if they are already on the list
            } else {
                isModified = true;
                return { studentId: student._id, isBoarded: false, pickupOrder: 0 }; // Add new student!
            }
        });

        // If the secretary added/removed a student, save the new synced list to the DB
        if (isModified || activeStudents.length !== transport.students.length) {
            transport.students = syncedStudents;
            await transport.save();
            // Re-populate to get the names and photos for the new kids
            transport = await Transport.findById(transport._id).populate('students.studentId', 'name nameAr studentClass photo pickupLocation');
        }

        res.json(transport);
    } catch (error) {
        console.error("Manifest Error:", error);
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Update Trip Status (Start/Stop) & Calculate Route Pins
// @route   PUT /api/transport/status
// @access  Private (Driver)
const updateTripStatus = async (req, res) => {
    try {
        const { status, lat, lng } = req.body; // 🌟 Frontend will now send lat/lng!
        
        // 1. Find the transport document so we can read the students
        let transport = await Transport.findOne({ driverId: req.user._id })
            .populate('students.studentId', 'name nameAr studentClass photo pickupLocation');
        
        if (!transport) return res.status(404).json({ message: "Transport not found" });

        let updateQuery = { $set: { status: status } };
        
        // 🌟 2. IF STARTING TRIP: Calculate Start & End Pins
        if (status === 'in_transit' && lat && lng) {
            updateQuery.$set.tripStartLocation = { lat, lng };
            
            // Loop through all students to find the farthest one!
            let maxDistance = 0;
            let farthestLocation = null;
            
            transport.students.forEach(studentObj => {
                const student = studentObj.studentId;
                // Only calculate if the student has a confirmed GPS pin on their profile
                if (student && student.pickupLocation && student.pickupLocation.lat) {
                    const dist = getDistanceMeters(lat, lng, student.pickupLocation.lat, student.pickupLocation.lng);
                    if (dist > maxDistance) {
                        maxDistance = dist;
                        farthestLocation = { lat: student.pickupLocation.lat, lng: student.pickupLocation.lng };
                    }
                }
            });
            
            // Save the farthest student's house as the End Pin
            if (farthestLocation) {
                updateQuery.$set.tripEndLocation = farthestLocation;
                updateQuery.$set.tripTotalDistance = Math.round(maxDistance);
            }
        }

        // 🌟 3. IF COMPLETING TRIP: Reset everything for tomorrow!
        if (status === 'completed') {
            updateQuery.$set = { 
                ...updateQuery.$set, 
                "students.$[].isBoarded": false, 
                "students.$[].boardedAt": null,
                tripStartLocation: null,
                tripEndLocation: null,
                tripTotalDistance: 0
            };
        }

        transport = await Transport.findOneAndUpdate(
            { driverId: req.user._id },
            updateQuery,
            { new: true }
        ).populate('students.studentId', 'name nameAr studentClass photo pickupLocation');

        res.json(transport);
    } catch (error) {
        console.error("Status Update Error:", error);
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Mark Student as Boarded (Manual or QR)
// @route   PUT /api/transport/board/:studentId
// @access  Private (Driver)
const boardStudent = async (req, res) => {
    try {
        const { studentId } = req.params;
        
        const transport = await Transport.findOneAndUpdate(
            { driverId: req.user._id, "students.studentId": studentId },
            { 
                $set: { 
                    "students.$.isBoarded": true,
                    "students.$.boardedAt": new Date()
                } 
            },
            { new: true }
        ).populate('students.studentId', 'name nameAr studentClass photo pickupLocation');

        if (!transport) return res.status(404).json({ message: "Student not found on this bus." });

        res.json(transport);
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

module.exports = { getDriverManifest, updateTripStatus, boardStudent, getDistanceMeters};