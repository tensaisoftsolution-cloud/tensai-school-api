const express = require('express');
const router = express.Router();
const { getScheduleData, createSlot, handleAbsence, deleteSlot, getMySchedule,
    getStudentSchedule, reportScheduleIssue, markDevoir } = require('../controllers/scheduleController'); // 🌟 ADDED markDevoir
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/', protect, getScheduleData);
router.get('/my-schedule', protect, getMySchedule);
router.post('/', protect, authorize('secretary', 'director'), createSlot);
router.post('/absence', protect, authorize('secretary', 'director'), handleAbsence);
router.delete('/:id', protect, authorize('secretary', 'director'), deleteSlot); 
router.get('/student/:studentId', protect, getStudentSchedule);
router.post('/report', protect, authorize('teacher'), reportScheduleIssue);

// 🌟 NEW: TEACHER DEVOIR ROUTE
router.post('/devoir', protect, authorize('teacher'), markDevoir);

module.exports = router;