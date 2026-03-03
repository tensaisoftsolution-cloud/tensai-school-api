const express = require('express');
const router = express.Router();
const { getLogs } = require('../controllers/logController');
// 👇 We only need 'protect'. The controller decides what they see.
const { protect } = require('../middleware/authMiddleware');

router.get('/', protect, getLogs);

module.exports = router;