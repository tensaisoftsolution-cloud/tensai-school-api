const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware'); // Removed the breaking roleCheck
const { getDriverManifest, updateTripStatus, boardStudent, getDistanceMeters } = require('../controllers/transportController');
const { studentScanBusQR } = require('../controllers/studentDashController'); // Or wherever you put it
// 🌟 THE BULLETPROOF INLINE MIDDLEWARE
// This guarantees the user is a driver without relying on external files!
const checkDriver = (req, res, next) => {
    if (req.user && req.user.role === 'driver') {
        next();
    } else {
        res.status(403).json({ message: 'Access Denied: Not authorized as a driver' });
    }
};

// 🚌 DRIVER ROUTES
router.get('/manifest', protect, checkDriver, getDriverManifest);
router.put('/status', protect, checkDriver, updateTripStatus);
router.put('/board/:studentId', protect, checkDriver, boardStudent);
router.post('/student-scan', protect, studentScanBusQR);
router.get('/distance', protect, checkDriver, getDistanceMeters);

module.exports = router;