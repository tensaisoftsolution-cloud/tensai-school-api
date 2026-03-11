const express = require('express');
const router = express.Router();
const { getProfile, updateProfile, changePassword } = require('../controllers/profileController');
const { protect } = require('../middleware/authMiddleware');

// 🌟 Get or Update the Profile (Protected)
router.route('/')
    .get(protect, getProfile)
    .put(protect, updateProfile);

// 🌟 Change Password (Protected)
router.put('/password', protect, changePassword);

module.exports = router;