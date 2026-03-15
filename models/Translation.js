const mongoose = require('mongoose');

const translationSchema = new mongoose.Schema({
    // 🌟 The exact ID from the real table (e.g., the specific Student ID or Store Item ID)
    referenceId: { 
        type: mongoose.Schema.Types.ObjectId, 
        required: false, 
        index: true 
    },
    // 🌟 The name of the table this belongs to (e.g., 'User', 'StoreItem', 'Settings')
    referenceModel: { 
        type: String, 
        required: false 
    },

    // The Text Data
    originalText: { type: String, required: true }, 
    ar: { type: String, default: "" },
    fr: { type: String, default: "" },
    en: { type: String, default: "" },
    
    // What field is this? (e.g., 'status', 'name', 'healthStatus')
    category: { type: String, default: "general" } 
}, { timestamps: true });

// 🌟 ANTI-DUPLICATE SHIELD: 
// Ensures we never translate the exact same word for the exact same document twice!
translationSchema.index({ referenceId: 1, originalText: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Translation', translationSchema);