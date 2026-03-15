const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { getSettings, updateSettings, updateStaffContracts } = require('../controllers/settingsController');
const { protect, authorize } = require('../middleware/authMiddleware');

// 🌟 CONFIGURE MULTER FOR DIRECTOR DOCUMENTS
const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, 'uploads/'); 
  },
  filename(req, file, cb) {
    cb(null, `director-doc-${Date.now()}${path.extname(file.originalname)}`);
  },
});

const upload = multer({ storage });

// Only Director and Co-Director can modify school settings!
const allowedRoles = authorize('director', 'co_director');

// 🔓 UNLOCKED: Anyone can get the settings
router.get('/', getSettings);

// 🔒 LOCKED & UPGRADED: Accepts Multipart FormData for images!
router.put('/', protect, allowedRoles, upload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'electronicStamp', maxCount: 1 },
    { name: 'electronicSignature', maxCount: 1 }
]), updateSettings);

// 🔒 LOCKED: Only Directors can save staff salaries
router.put('/contracts', protect, allowedRoles, updateStaffContracts);

module.exports = router;