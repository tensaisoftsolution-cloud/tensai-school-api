const express = require('express');
const router = express.Router();
const { authUser } = require('../controllers/userController');
const User = require('../models/User'); 
const { protect } = require('../middleware/authMiddleware'); // 🌟 Added missing protect middleware

// 🌟 1. ROUTE TO SAVE FCM TOKEN (Must be at the top)
router.post('/update-fcm-token', protect, async (req, res) => {
    try {
        // Find the logged-in user and save their phone's Firebase token
        await User.findByIdAndUpdate(req.user._id, { fcmToken: req.body.fcmToken });
        
        res.status(200).json({ 
            success: true, 
            message: "Token saved perfectly!" 
        });
    } catch (error) {
        console.error("FCM Token Save Error:", error);
        res.status(500).json({ message: "Server error saving token" });
    }
});

// 🌟 2. LOGIN ROUTE
// This matches POST /api/users/login (or /api/auth/login depending on server.js)
router.post('/login', authUser);

module.exports = router;