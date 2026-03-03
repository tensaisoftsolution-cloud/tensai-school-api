const express = require('express');
const router = express.Router();
const { getStudentReport, saveAndSendReport, sendAppointmentRequest } = require('../controllers/aiReportController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Generate Preview
router.post('/teacher/generate', protect, authorize('teacher', 'director', 'admin'), getStudentReport);

// 🌟 NEW: Save & Send Report
router.post('/teacher/save-send', protect, authorize('teacher', 'director', 'admin'), saveAndSendReport);

// 🌟 NEW: Send Appointment
router.post('/teacher/appointment', protect, authorize('teacher', 'director', 'admin'), sendAppointmentRequest);

module.exports = router;