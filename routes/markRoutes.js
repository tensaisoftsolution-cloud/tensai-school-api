const express = require('express');
const router = express.Router();
// 🌟 Ensure lockClassMarks is inside these curly braces
const { getMarksGrid, saveMark, lockClassMarks, getTeacherAssignments } = require('../controllers/markController');
const { protect, authorize } = require('../middleware/authMiddleware');


// 🌟 NEW ROUTE: Specific for Gradebook Class/Subject Dropdowns
router.get('/teacher-assignments', protect, authorize('teacher', 'secretary', 'director'), getTeacherAssignments);
router.get('/grid', protect, authorize('secretary', 'director', 'teacher'), getMarksGrid);
router.post('/', protect, authorize('secretary', 'director', 'teacher'), saveMark);
router.put('/lock', protect, authorize('secretary', 'director'), lockClassMarks);

module.exports = router;