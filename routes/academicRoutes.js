const express = require('express');
const router = express.Router();
// 👇 FIX: Now we are importing from the secure module.exports object
const { 
  createSubject, 
  getSubjects, 
  updateMarks, 
  generateReportCard, 
  getClassMarks 
} = require('../controllers/academicController'); 

const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/subjects', protect, authorize('director', 'secretary'), createSubject);
router.get('/subjects', protect, getSubjects);

// 🌟 THE CRITICAL ROUTE
router.get('/marks', protect, getClassMarks); 
router.post('/marks', protect, authorize('director', 'secretary', 'teacher'), updateMarks);

router.post('/report-card', protect, authorize('director', 'secretary'), generateReportCard);

module.exports = router;