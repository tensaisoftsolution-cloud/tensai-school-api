const express = require('express');
const router = express.Router();
const { getTeacherDashboard, getReportSettings, updateReportSettings} = require('../controllers/teacherController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Base Route: /api/teacher

// Dashboard
router.get('/dashboard', protect, authorize('teacher'), getTeacherDashboard);

// 🌟 NEW: Report Settings Routes
router.get('/report-settings', protect, authorize('teacher'), getReportSettings);
router.post('/report-settings', protect, authorize('teacher'), updateReportSettings);

module.exports = router;