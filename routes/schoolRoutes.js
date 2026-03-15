const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
// 🌟 Added downloadInvoice here!
const { getSchools, createSchool, toggleSchoolStatus, updateSchool, downloadInvoice } = require('../controllers/schoolController');
const { protect, superAdminOnly } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, 'uploads/'); 
  },
  filename(req, file, cb) {
    cb(null, `schoollogo-${Date.now()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({ storage });

router.route('/')
  .get(protect, superAdminOnly, getSchools)
  .post(protect, superAdminOnly, upload.single('schoolLogo'), createSchool);

router.put('/:id/status', protect, superAdminOnly, toggleSchoolStatus);

router.put('/:id', protect, superAdminOnly, upload.single('schoolLogo'), updateSchool);

// 🌟 THE NEW ROUTE: Downloads the perfect PDF
router.get('/:id/invoice', protect, superAdminOnly, downloadInvoice);

module.exports = router;