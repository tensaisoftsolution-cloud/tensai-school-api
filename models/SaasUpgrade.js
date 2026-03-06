const mongoose = require('mongoose');

const saasUpgradeSchema = new mongoose.Schema({
    // 🌍 Auto-Translation Ecosystem
    translation: {
        defaultLanguage: { type: String, default: 'fr' },
        activeLanguages: { type: [String], default: ['ar', 'fr', 'en'] },
        forceTranslation: { type: Boolean, default: false }
    },
    // 💰 Ad Network Ecosystem
    adNetwork: {
        provider: { type: String, enum: ['google', 'custom', 'none'], default: 'none' },
        clientId: { type: String, default: '' },
        activeOnFreePlans: { type: Boolean, default: true }
    }
}, { strict: false, timestamps: true }); // 🌟 STRICT: FALSE STOPS THE BOUNCER

module.exports = mongoose.model('SaasUpgrade', saasUpgradeSchema);