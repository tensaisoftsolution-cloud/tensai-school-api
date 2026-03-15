const express = require('express');
const router = express.Router();
const multer = require('multer'); 
const fs = require('fs');
const path = require('path');

// 🌟 ADDED 'getPublicSaaSSettings' TO THE IMPORTS
const { getSaaSSettings, updateSaaSSettings, updateSaaSBranding, getPublicSaaSSettings } = require('../controllers/saasSettingsController');
const { protect, authorize } = require('../middleware/authMiddleware');

const saasStorage = multer.diskStorage({
    destination(req, file, cb) {
        // 🌟 FORCE ABSOLUTE PATH: Ensures it drops straight into the mounted disk
        const absoluteDir = path.join(__dirname, '../uploads/saas');
        if (!fs.existsSync(absoluteDir)) fs.mkdirSync(absoluteDir, { recursive: true });
        cb(null, absoluteDir); 
    },
    filename(req, file, cb) {
        cb(null, `${file.fieldname}_${Date.now()}${path.extname(file.originalname)}`);
    }
});
const saasUpload = multer({ storage: saasStorage });

// 🌟 OPENED THE DOOR FOR THE GUEST FOOTER
router.get('/public', getPublicSaaSSettings);

router.route('/')
  .get(getSaaSSettings)
  .put(protect, authorize('superAdmin'), updateSaaSSettings);

// 🌟 UPGRADED TO ACCEPT ALL 3 IMAGES AT ONCE!
router.put('/branding', protect, authorize('superAdmin'), saasUpload.fields([
    { name: 'logo', maxCount: 1 },
    { name: 'electronicStamp', maxCount: 1 },
    { name: 'electronicSignature', maxCount: 1 }
]), updateSaaSBranding);

module.exports = router;