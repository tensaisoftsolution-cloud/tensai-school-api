const express = require('express');
const router = express.Router();
const { getStoreItems, createStoreItem, updateStoreItem, getStoreOrders, deliverOrder, placeOrder, getMyOrders, createRestockRequest, getRestockRequests, getStoreAnalytics, updateRestockStatus, getParentChildren } = require('../controllers/storeController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware'); // Smart upload

// ================= ITEMS =================
// Anyone logged in (including parents) can see the items
router.get('/items', protect, getStoreItems); 

// Only Stock Manager & Director can Add/Edit items
router.post('/items', protect, authorize('director', 'stock_manager'), upload.any(), createStoreItem);
router.put('/items/:id', protect, authorize('director', 'stock_manager'), upload.any(), updateStoreItem);

// ================= ORDERS =================
// Stock Manager sees incoming orders and marks them as delivered
router.get('/orders', protect, authorize('director', 'stock_manager'), getStoreOrders);
router.put('/orders/:id/deliver', protect, authorize('director', 'stock_manager'), deliverOrder);

// 🌟 NEW ROUTE: Get Parent's Linked Children
router.get('/mychildren', protect, authorize('parent'), getParentChildren);

// Parent places a new order
router.post('/orders', protect, authorize('parent'), require('../controllers/storeController').placeOrder);
// Parent checks their own order history
router.get('/myorders', protect, authorize('parent'), getMyOrders);
router.get('/mychildren', protect, authorize('parent'), require('../controllers/storeController').getParentChildren);
// ================= RESTOCK DEMANDS =================
// Stock Manager creates requests, Accountant & Director can view them
router.post('/restock', protect, authorize('director', 'stock_manager'), createRestockRequest);
router.get('/restock', protect, authorize('director', 'stock_manager', 'accountant'), getRestockRequests);
// ================= ACCOUNTANT =================
// Accountant Views Profit Analytics
router.get('/analytics', protect, authorize('director', 'accountant'), getStoreAnalytics);
// Accountant Approves/Rejects Budget Requests
router.put('/restock/:id', protect, authorize('director', 'accountant'), updateRestockStatus);

module.exports = router;