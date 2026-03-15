const express = require('express');
const router = express.Router();
const { getAllTranslations, saveTranslation } = require('../controllers/translationController');

// GET: /api/translations -> Fetches the dictionary
router.get('/', getAllTranslations);

// POST: /api/translations -> Adds or updates a translated word
router.post('/', saveTranslation);

module.exports = router;