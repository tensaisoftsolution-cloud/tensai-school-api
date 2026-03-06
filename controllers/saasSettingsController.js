const SaaSSettings = require('../models/SaaSSettings');
const { autoTranslateObject } = require('../utils/translator');

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = await SaaSSettings.create({ plans: [] }); }
    res.json(settings);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSSettings = async (req, res) => {
    // Keeping this here just in case the frontend ever uses the right route!
    try {
        let { plans } = req.body;
        if (plans && Array.isArray(plans)) {
            for (let i = 0; i < plans.length; i++) {
                if (typeof plans[i].name === 'string') plans[i].name = await autoTranslateObject(plans[i].name);
                if (plans[i].features && Array.isArray(plans[i].features)) {
                    for (let j = 0; j < plans[i].features.length; j++) {
                        if (typeof plans[i].features[j] === 'string') plans[i].features[j] = await autoTranslateObject(plans[i].features[j]);
                    }
                }
            }
        }
        let settings = await SaaSSettings.findOne({});
        if (!settings) settings = new SaaSSettings({ plans });
        else settings.plans = plans;
        
        const updatedSettings = await settings.save();
        res.json(updatedSettings);
    } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// @desc    Update SaaS Global Branding (Super Admin)
const updateSaaSBranding = async (req, res) => {
    try {
        console.log("--- 🌟 SUPER ADMIN SAVE TRIGGERED ---");
        
        let settings = await SaaSSettings.findOne({});
        if (!settings) { settings = new SaaSSettings({ plans: [] }); }

        // 1. BRANDING TRANSLATION
        if (req.body.platformName) {
            let translatedName = await autoTranslateObject(req.body.platformName);
            settings.platformName = typeof translatedName === 'object' ? JSON.stringify(translatedName) : translatedName;
        }

        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        if (req.file && req.file.path) { settings.platformLogo = req.file.path.replace(/\\/g, '/'); }

        // 🌟 2. THE SNEAKY PLANS FIX: Catch the plans even if they arrive at the wrong endpoint!
        let incomingPlans = req.body.plans;

        // Because of the logo upload, the frontend might send the plans array as a JSON string. We parse it safely!
        if (typeof incomingPlans === 'string') {
            try { incomingPlans = JSON.parse(incomingPlans); } catch(e) { incomingPlans = null; }
        }

        if (incomingPlans && Array.isArray(incomingPlans)) {
            console.log("🚀 Sneaky Interception: Translating Plans...");
            
            for (let i = 0; i < incomingPlans.length; i++) {
                let plan = incomingPlans[i];
                if (typeof plan.name === 'string') plan.name = await autoTranslateObject(plan.name);
                
                if (plan.features && Array.isArray(plan.features)) {
                    for (let j = 0; j < plan.features.length; j++) {
                        if (typeof plan.features[j] === 'string') {
                            plan.features[j] = await autoTranslateObject(plan.features[j]);
                        }
                    }
                }
            }
            settings.plans = incomingPlans;
            console.log("✅ Plans Translated and Saved!");
        }

        const updatedSettings = await settings.save();
        
        console.log("--- ✅ SAVED SUCCESSFULLY ---");
        res.json(updatedSettings);

    } catch (error) {
        console.error("🔥 SAAS SAVE CRASH:", error);
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };