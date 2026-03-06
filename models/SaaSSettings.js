const mongoose = require('mongoose');
const { autoTranslateObject } = require('../utils/translator');

const saasSettingsSchema = new mongoose.Schema({
    platformName: { type: mongoose.Schema.Types.Mixed, default: "Tensai School ERP" },
    platformColor: { type: String, default: "#4f46e5" },
    platformLogo: { type: String, default: "" },
    plans: { type: Array, default: [] }
}, { strict: false, timestamps: true });

// 📥 THE ENTRANCE GUARD (Translates text when saving)
saasSettingsSchema.pre('save', async function() {
    try {
        if (this.isModified('platformName') && typeof this.platformName === 'string' && !this.platformName.startsWith('{')) {
            this.platformName = await autoTranslateObject(this.platformName);
        }
        
        if (this.isModified('plans') && Array.isArray(this.plans)) {
            let plansUpdated = false; // 🌟 Track if we actually translated something
            for (let i = 0; i < this.plans.length; i++) {
                let plan = this.plans[i];
                if (typeof plan.name === 'string' && !plan.name.startsWith('{')) {
                    plan.name = await autoTranslateObject(plan.name);
                    plansUpdated = true;
                }
                if (plan.features && Array.isArray(plan.features)) {
                    for (let j = 0; j < plan.features.length; j++) {
                        if (typeof plan.features[j] === 'string' && !plan.features[j].startsWith('{')) {
                            plan.features[j] = await autoTranslateObject(plan.features[j]);
                            plansUpdated = true;
                        }
                    }
                }
                this.plans[i] = plan; 
            }
            // 🌟 FORCE MONGOOSE TO SAVE THE ARRAY
            if (plansUpdated) this.markModified('plans');
        }
    } catch (error) { console.error("Vault Guard Error:", error); }
});

module.exports = mongoose.model('SaaSSettings', saasSettingsSchema);