const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware'); 
const { saveGameScore, getLeaderboard, getTeacherDashboardData } = require('../controllers/gameController');

router.post('/score', protect, saveGameScore);
router.get('/leaderboard', getLeaderboard);
router.get('/teacher-dashboard', protect, getTeacherDashboardData);

module.exports = router;