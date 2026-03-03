const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { 
    changePassword, 
    requestCurrentOtp, verifyCurrentOtp, 
    requestNewOtp, verifyNewOtp, 
    getSecurityStatus 
} = require('../controllers/securityController');

router.get('/status', protect, getSecurityStatus); 
router.post('/change-password', protect, changePassword);

// DUAL-STEP EMAIL VERIFICATION ROUTES
router.post('/request-current-otp', protect, requestCurrentOtp);
router.post('/verify-current-otp', protect, verifyCurrentOtp);
router.post('/request-new-otp', protect, requestNewOtp);
router.post('/verify-new-otp', protect, verifyNewOtp);

module.exports = router;