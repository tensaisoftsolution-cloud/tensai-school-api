const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { getStudentDashboard, getMyHomework, submitHomework, removeSubmission } = require('../controllers/studentDashController');
const { protect, authorize } = require('../middleware/authMiddleware');

// 🌟 Set up Multer Storage for Homework Uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
      // Saves the student uploads into the 'uploads' folder
      cb(null, 'uploads/'); 
  },
  filename: function (req, file, cb) {
      // Names the file with a timestamp to avoid overwriting files with the same name
      cb(null, 'student-hw-' + Date.now() + path.extname(file.originalname));
  }
});
const upload = multer({ storage: storage });


// ================= ROUTES =================

// 1. Dashboard Stats
router.get('/dashboard', protect, authorize('student'), getStudentDashboard);

// 2. View Homework List
router.get('/homework', protect, authorize('student'), getMyHomework);

// 3. 🌟 NEW: Submit Homework (Accepts 1 file)
router.post('/homework/:id/submit', protect, authorize('student'), upload.single('file'), submitHomework);

// 4. 🌟 NEW: Remove Submission
router.delete('/homework/:id/remove-submission', protect, authorize('student'), removeSubmission);


module.exports = router;