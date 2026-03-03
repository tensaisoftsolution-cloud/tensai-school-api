const mongoose = require('mongoose');

const saasSettingsSchema = mongoose.Schema({
    // 🌟 FIX 3: You MUST add these fields so Mongoose actually saves them!
    platformName: { type: String, default: "Tensai School ERP" },
    platformColor: { type: String, default: "#2563eb" },
    platformLogo: { type: String },

    // Subscription Packages defined by You (Owner)
    plans: [{
        name: { type: String, required: true }, 
        price: { type: Number, required: true }, 
        durationMonths: { type: Number, required: true }, 
        description: String,
        features: [String]
    }]
}, { timestamps: true });

module.exports = mongoose.model('SaaSSettings', saasSettingsSchema);