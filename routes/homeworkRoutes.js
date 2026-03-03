const express = require('express');
const router = express.Router();
const { 
  createHomework, getTeacherHomework, getAllHomework, updateHomeworkStatus, getPendingHomework 
} = require('../controllers/homeworkController');

const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

// TEACHER ROUTES
router.route('/')
  .post(protect, authorize('teacher'), upload.array('attachments', 5), createHomework)
  .get(protect, authorize('teacher'), getTeacherHomework);

// 🌟 NEW: SECRETARY DASHBOARD PENDING ROUTE (MUST be placed before /:id)
router.get('/pending', protect, authorize('secretary', 'director', 'co_director'), getPendingHomework);

// SECRETARY / ADMIN ROUTES
router.get('/admin', protect, authorize('secretary', 'director'), getAllHomework);
router.put('/:id/status', protect, authorize('secretary', 'director'), updateHomeworkStatus);

module.exports = router;