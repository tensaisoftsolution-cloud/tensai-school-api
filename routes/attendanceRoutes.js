const express = require('express');
const router = express.Router();
const { 
    getAttendance, 
    markAttendance, 
    getMyClasses, 
    getAllClasses, 
    getDailyAbsentees, 
    notifyParent,
    uploadDailyAttendance, // 👈 New
    exportMonthlyAttendance,
	getArchiveLink
} = require('../controllers/attendanceController');

const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware'); // 👈 Import Upload Middleware

// Teacher Route
router.get('/my-classes', protect, getMyClasses);

// 🌟 SECRETARY ROUTES (The Harvest)
router.get('/all-classes', protect, authorize('secretary', 'director'), getAllClasses);
router.get('/report/:date', protect, authorize('secretary', 'director'), getDailyAbsentees);
router.get('/archive-link', protect, authorize('secretary', 'director'), getArchiveLink);

// 🌟 NOTIFICATIONS
router.post('/notify', protect, authorize('secretary', 'director', 'admin'), notifyParent);

// 🌟 NEW FEATURES (Upload & Export)
// Note: 'upload.single' processes the file before the controller runs
router.post('/upload-daily', protect, authorize('secretary', 'director'), upload.single('file'), uploadDailyAttendance);
router.get('/export', protect, authorize('secretary', 'director'), exportMonthlyAttendance);

// General Attendance Ops (Shared)
router.get('/:classId/:date', protect, getAttendance);
router.post('/', protect, authorize('teacher', 'admin', 'director', 'secretary'), markAttendance);

module.exports = router;