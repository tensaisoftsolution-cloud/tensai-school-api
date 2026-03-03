const express = require('express');
const router = express.Router();
const { createSpecificNotification, getMyNotifications, markAsRead, createNotification } = require('../controllers/notificationController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/specific', protect, authorize('superAdmin', 'admin'), createSpecificNotification);
router.get('/', protect, getMyNotifications);
router.put('/:id/read', protect, markAsRead);

// 🌟 NEW: General Post Route for creating system notifications
router.post('/', protect, createNotification);

module.exports = router;