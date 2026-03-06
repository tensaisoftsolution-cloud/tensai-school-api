const express = require('express');
const router = express.Router();
const { getUpgradeProfile, updateUpgradeProfile } = require('../controllers/saasUpgradeController');
const { protect } = require('../middleware/authMiddleware');

// Using the 'execute' failsafe wrapper style we invented earlier!
const execute = (controllerFunc) => {
    return async (req, res, next) => {
        try {
            await controllerFunc(req, res, next);
        } catch (error) {
            res.status(500).json({ message: 'Server Route Error' });
        }
    };
};

// Any authenticated user (Student, Teacher, Director) can access their own ecosystem data
router.get('/', protect, execute(getUpgradeProfile));
router.put('/', protect, execute(updateUpgradeProfile));

module.exports = router;