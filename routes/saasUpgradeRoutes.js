const express = require('express');
const router = express.Router();
const { getUpgrades, updateUpgrades } = require('../controllers/saasUpgradeController');
const middleware = require('../middleware/authMiddleware');

const protect = (req, res, next) => middleware && middleware.protect ? middleware.protect(req, res, next) : next();
const authorize = (role) => (req, res, next) => middleware && middleware.authorize ? middleware.authorize(role)(req, res, next) : next();

// Only SuperAdmins can touch the core upgrade settings
router.get('/', protect, authorize('superAdmin'), getUpgrades);
router.put('/', protect, authorize('superAdmin'), updateUpgrades);

module.exports = router;