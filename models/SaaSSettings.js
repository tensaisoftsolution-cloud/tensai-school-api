const mongoose = require('mongoose');
const { autoTranslateObject } = require('../utils/translator'); // 🌟 IMPORT THE TRANSLATOR

const saasSettingsSchema = new mongoose.Schema({
    // We use Schema.Types.Mixed so Mongoose accepts both Strings AND Objects!
    platformName: { type: mongoose.Schema.Types.Mixed, default: "Tensai School ERP" },
    platformColor: { type: String, default: "#4f46e5" },
    platformLogo: { type: String, default: "" },
    plans: { type: Array, default: [] }
}, { strict: false, timestamps: true });

// 🛡️ THE VAULT GUARD (Pre-Save Interceptor)
// This runs automatically every time ANY controller calls settings.save()!
saasSettingsSchema.pre('save', async function(next) {
    try {
        console.log("🛡️ Vault Guard Activated: Checking for untranslated text...");

        // 1. Translate Platform Name
        // We check if it's a normal string AND make sure it's not already a JSON string!
        if (this.isModified('platformName') && typeof this.platformName === 'string' && !this.platformName.startsWith('{')) {
            const translated = await autoTranslateObject(this.platformName);
            this.platformName = typeof translated === 'object' ? JSON.stringify(translated) : translated;
        }

        // 2. Translate Subscription Plans
        if (this.isModified('plans') && Array.isArray(this.plans)) {
            for (let i = 0; i < this.plans.length; i++) {
                let plan = this.plans[i];
                
                if (typeof plan.name === 'string' && !plan.name.startsWith('{')) {
                    plan.name = await autoTranslateObject(plan.name);
                }
                
                if (plan.features && Array.isArray(plan.features)) {
                    for (let j = 0; j < plan.features.length; j++) {
                        if (typeof plan.features[j] === 'string' && !plan.features[j].startsWith('{')) {
                            plan.features[j] = await autoTranslateObject(plan.features[j]);
                        }
                    }
                }
            }
        }
        
        console.log("✅ Vault Guard: Data is clean and translated. Locking vault!");
        next(); // This tells MongoDB to officially save the data!
    } catch (error) {
        console.error("🛡️ Vault Guard Error:", error);
        next(); // If translation fails, just save the English text so the app doesn't crash!
    }
});

module.exports = mongoose.model('SaaSSettings', saasSettingsSchema);