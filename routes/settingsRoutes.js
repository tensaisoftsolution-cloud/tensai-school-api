const express = require('express');
const router = express.Router();
const { getSettings, updateSettings, updateStaffContracts } = require('../controllers/settingsController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Only Director and Co-Director can modify school settings and salaries!
const allowedRoles = authorize('director', 'co_director');

// 🔓 UNLOCKED: Anyone can get the settings (needed for the Login screen logo/branding)
router.get('/', getSettings);

// 🔒 LOCKED: Only Directors can change the settings
router.put('/', protect, allowedRoles, updateSettings);

// 🔒 LOCKED: Only Directors can save staff salaries and allowances
router.put('/contracts', protect, allowedRoles, updateStaffContracts);

module.exports = router;