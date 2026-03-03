const express = require('express');
const router = express.Router();
const { getWalletDetails, requestTopUp, clearDebt, getAllTransactions, processTransaction, toggleDebtBlock } = require('../controllers/walletController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

// PARENT ROUTES
router.get('/', protect, authorize('parent'), getWalletDetails);
router.post('/topup', protect, authorize('parent'), upload.any(), requestTopUp);
router.post('/clear-debt', protect, authorize('parent'), upload.any(), clearDebt); // 🌟 NEW

// ACCOUNTANT / DIRECTOR ROUTES
router.get('/all', protect, authorize('director', 'accountant'), getAllTransactions);
router.put('/:id/process', protect, authorize('director', 'accountant'), processTransaction);
router.put('/block-debt/:parentId', protect, authorize('director', 'accountant'), toggleDebtBlock); // 🌟 NEW

module.exports = router;