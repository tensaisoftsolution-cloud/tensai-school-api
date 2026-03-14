const Transport = require('../models/Transport');
const User = require('../models/User');

const getDistanceMeters = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
    const R = 6371e3; const p1 = lat1 * Math.PI/180; const p2 = lat2 * Math.PI/180;
    const deltaP = p2 - p1; const deltaLon = (lon2 - lon1) * Math.PI/180;
    const a = Math.sin(deltaP/2) * Math.sin(deltaP/2) + Math.cos(p1) * Math.cos(p2) * Math.sin(deltaLon/2) * Math.sin(deltaLon/2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))); 
};

const getDriverManifest = async (req, res) => {
    try {
        const driverId = req.user._id;
        const schoolId = req.user.schoolId;

        // 🌟 YOUR LOGIC: Added 'parentId' to the database query!
        let transport = await Transport.findOne({ driverId }).populate('students.studentId', 'name nameAr studentClass photo pickupLocation parentId');

        if (!transport) {
            const driver = await User.findById(driverId);
            if (!driver.assignedRoute) return res.status(400).json({ message: "No route assigned to this driver. Contact Administration." });
            let routeData = {};
            try { routeData = JSON.parse(driver.assignedRoute); } catch(e) { routeData = { name: driver.assignedRoute }; }
            transport = await Transport.create({
                schoolId, routeName: routeData.name, busPlate: routeData.vehicle || "N/A", capacity: routeData.capacity || 30, driverId, students: [], status: 'idle'
            });
        }

        const activeStudents = await User.find({
            schoolId: schoolId,
            role: 'student',
            $or: [
                { transportRouteId: transport._id }, 
                { transportMode: new RegExp('^' + transport.routeName + '$', 'i') } 
            ]
        }).select('_id');

        const existingMap = new Map();
        transport.students.forEach(s => {
            if (s.studentId) existingMap.set(s.studentId._id ? s.studentId._id.toString() : s.studentId.toString(), s);
        });

        let isModified = false;
        const syncedStudents = activeStudents.map(student => {
            const studentIdStr = student._id.toString();
            if (existingMap.has(studentIdStr)) return existingMap.get(studentIdStr); 
            isModified = true;
            return { studentId: student._id, isBoarded: false, pickupOrder: 0 }; 
        });

        if (isModified || activeStudents.length !== transport.students.length) {
            transport.students = syncedStudents;
            await transport.save();
            // 🌟 YOUR LOGIC: Added 'parentId' here too!
            transport = await Transport.findById(transport._id).populate('students.studentId', 'name nameAr studentClass photo pickupLocation parentId');
        }

        res.json(transport);
    } catch (error) {
        console.error("Manifest Error:", error);
        res.status(500).json({ message: "Server Error" });
    }
};

const updateTripStatus = async (req, res) => {
    try {
        const { status, lat, lng, tripDirection } = req.body; 
        // 🌟 YOUR LOGIC: Added 'parentId' here too!
        let transport = await Transport.findOne({ driverId: req.user._id }).populate('students.studentId', 'name nameAr studentClass photo pickupLocation parentId');
        if (!transport) return res.status(404).json({ message: "Transport not found" });

        let updateQuery = { $set: { status: status } };
        
        if (status === 'in_transit' && lat && lng) {
            updateQuery.$set.tripStartLocation = { lat, lng };
            updateQuery.$set.tripDirection = tripDirection || 'to_home'; 
            let maxDistance = 0; let farthestLocation = null;
            transport.students.forEach(studentObj => {
                const student = studentObj.studentId;
                if (student && student.pickupLocation && student.pickupLocation.lat) {
                    const dist = getDistanceMeters(lat, lng, student.pickupLocation.lat, student.pickupLocation.lng);
                    if (dist > maxDistance) { maxDistance = dist; farthestLocation = { lat: student.pickupLocation.lat, lng: student.pickupLocation.lng }; }
                }
            });
            if (farthestLocation) { updateQuery.$set.tripEndLocation = farthestLocation; updateQuery.$set.tripTotalDistance = Math.round(maxDistance); }
        }

        if (status === 'completed') {
            updateQuery.$set = { ...updateQuery.$set, "students.$[].isBoarded": false, "students.$[].boardedAt": null, tripStartLocation: null, tripEndLocation: null, tripTotalDistance: 0, tripDirection: 'to_home' };
        }

        // 🌟 YOUR LOGIC: Added 'parentId' here too!
        transport = await Transport.findOneAndUpdate({ driverId: req.user._id }, updateQuery, { new: true }).populate('students.studentId', 'name nameAr studentClass photo pickupLocation parentId');
        res.json(transport);
    } catch (error) {
        console.error("Status Update Error:", error);
        res.status(500).json({ message: "Server Error" });
    }
};

const boardStudent = async (req, res) => {
    try {
        const { studentId } = req.params;
        // 🌟 YOUR LOGIC: Added 'parentId' here too!
        const transport = await Transport.findOneAndUpdate(
            { driverId: req.user._id, "students.studentId": studentId },
            { $set: { "students.$.isBoarded": true, "students.$.boardedAt": new Date() } },
            { new: true }
        ).populate('students.studentId', 'name nameAr studentClass photo pickupLocation parentId');

        if (!transport) return res.status(404).json({ message: "Student not found on this bus." });
        res.json(transport);
    } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

module.exports = { getDriverManifest, updateTripStatus, boardStudent, getDistanceMeters};