const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getProfile, updateProfile, changePassword } = require('../controllers/profileController');
const { protect } = require('../middleware/authMiddleware');

// 🌟 SETUP MULTER FOR PROFILE PICTURE UPLOADS
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = 'uploads/profiles/';
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname);
        // Rename file to prevent duplicates: profile_userId_timestamp.jpg
        cb(null, `profile_${req.user._id}_${Date.now()}${ext}`);
    }
});

const upload = multer({ storage });

// 🌟 Get or Update the Profile (Protected & Handles File Uploads)
router.route('/')
    .get(protect, getProfile)
    .put(protect, upload.single('photo'), updateProfile);

// 🌟 Change Password (Protected)
router.put('/password', protect, changePassword);

module.exports = router;