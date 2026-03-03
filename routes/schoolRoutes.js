const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { getSchools, createSchool, toggleSchoolStatus, updateSchool } = require('../controllers/schoolController');
const { protect, superAdminOnly } = require('../middleware/authMiddleware');

// 🌟 CONFIGURE MULTER FOR SCHOOL LOGOS
const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, 'uploads/'); // Ensure this directory exists
  },
  filename(req, file, cb) {
    cb(null, `schoollogo-${Date.now()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({ storage });

// All routes protected for Super Admin
router.route('/')
  .get(protect, superAdminOnly, getSchools)
  .post(protect, superAdminOnly, upload.single('schoolLogo'), createSchool);

router.put('/:id/status', protect, superAdminOnly, toggleSchoolStatus);

// 🌟 THE FIX: 'upload' is now defined and ready for use here
router.put('/:id', protect, superAdminOnly, upload.single('schoolLogo'), updateSchool);

module.exports = router;