const express = require('express');
const router = express.Router();
const { getContacts, getMessages, sendMessage, broadcastMessage } = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 🌟 1. Ensure uploads folder exists
const uploadDir = 'uploads';
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

// 🌟 2. Configure Multer Storage & Limits
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadDir + '/');
    },
    filename: function (req, file, cb) {
        // Generates a unique filename: chat-16839281.jpg
        cb(null, `chat-${Date.now()}${path.extname(file.originalname)}`);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 🌟 STRICT 5 MB LIMIT!
    fileFilter: function (req, file, cb) {
        const filetypes = /jpeg|jpg|png|gif|webp/;
        const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = filetypes.test(file.mimetype);
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Images only!'));
        }
    }
});
router.post("/broadcast", protect, upload.single('image'), broadcastMessage);

router.get('/contacts', protect, getContacts);
router.get('/:contactId', protect, getMessages);
// 🌟 3. Hook up upload.single('image') to the sendMessage route!
router.post('/', protect, upload.single('image'), sendMessage);
router.post("/broadcast", protect, broadcastMessage);

module.exports = router;