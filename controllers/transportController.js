const Transport = require('../models/Transport');
const User = require('../models/User');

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

// @desc    Update Trip Status (Start/Stop)
// @route   PUT /api/transport/status
// @access  Private (Driver)
const updateTripStatus = async (req, res) => {
    try {
        const { status } = req.body;
        
        // SMART RESET: If completing the trip, reset all students so it's ready for tomorrow!
        let updateQuery = { status };
        if (status === 'completed') {
            updateQuery['$set'] = { "students.$[].isBoarded": false, "students.$[].boardedAt": null };
        }

        const transport = await Transport.findOneAndUpdate(
            { driverId: req.user._id },
            updateQuery,
            { new: true }
        ).populate('students.studentId', 'name nameAr studentClass photo pickupLocation');

        res.json(transport);
    } catch (error) {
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

module.exports = { getDriverManifest, updateTripStatus, boardStudent };