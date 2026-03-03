const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { getExpenses, recordExpense, deleteExpense } = require('../controllers/expenseController');
const { protect, authorize } = require('../middleware/authMiddleware');

// 🌟 Set up Multer for Receipt Uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/'); // Saving to your existing uploads folder
    },
    filename: function (req, file, cb) {
        cb(null, 'receipt-' + Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// ================= ROUTES =================
// Only the Director, Co-Director, and Accountant should access these!
const allowedRoles = authorize('director', 'co_director', 'accountant');

router.get('/', protect, allowedRoles, getExpenses);
router.post('/', protect, allowedRoles, upload.single('receipt'), recordExpense);
router.delete('/:id', protect, allowedRoles, deleteExpense);

module.exports = router;