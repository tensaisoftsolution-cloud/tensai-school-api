const express = require('express');
const router = express.Router();
const { 
    getDailyAttendance, 
    saveDailyAttendance,
    getArchiveLink 
} = require('../controllers/staffAttendanceController');
const { protect, authorize } = require('../middleware/authMiddleware');

// 🌟 IMPORTANT: Specific routes MUST come before root/parameterized routes!
router.get('/archive-link', protect, authorize('director', 'secretary'), getArchiveLink);

router.route('/')
    .get(protect, authorize('director', 'secretary'), getDailyAttendance)
    .post(protect, authorize('director', 'secretary'), saveDailyAttendance);

module.exports = router;