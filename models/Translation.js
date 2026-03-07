const mongoose = require('mongoose');

const translationSchema = new mongoose.Schema({
    // The exact string saved in your main database (e.g., "Tensai School")
    originalText: { type: String, required: true, unique: true }, 
    
    // The translations
    ar: { type: String, default: "" },
    fr: { type: String, default: "" },
    en: { type: String, default: "" },
    
    // Optional: To help us organize later (e.g., 'schoolName', 'className', 'system')
    category: { type: String, default: "general" } 
}, { timestamps: true });

module.exports = mongoose.model('Translation', translationSchema);