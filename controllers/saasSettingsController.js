const SaaSSettings = require('../models/SaaSSettings');
// 🌟 1. IMPORT THE INVISIBLE INTERCEPTOR
const { autoTranslateObject } = require('../utils/translator');

// @desc    Get SaaS Settings (Subscription Plans)
// @route   GET /api/auth/saas-settings
const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    
    if (!settings) {
      settings = await SaaSSettings.create({ plans: [] });
    }
    
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update SaaS Settings (Subscription Plans)
// @route   PUT /api/auth/saas-settings
const updateSaaSSettings = async (req, res) => {
  try {
    let { plans } = req.body;

    // 🌟 2. THE MAGIC: INTERCEPT PLANS BEFORE SAVING
    if (plans && Array.isArray(plans)) {
        console.log("🚀 Intercepting Subscription Plans for Translation...");
        
        for (let i = 0; i < plans.length; i++) {
            let plan = plans[i];

            // A. Translate Plan Name
            if (typeof plan.name === 'string') {
                plan.name = await autoTranslateObject(plan.name);
            }

            // B. Translate Every Feature
            if (plan.features && Array.isArray(plan.features)) {
                for (let j = 0; j < plan.features.length; j++) {
                    if (typeof plan.features[j] === 'string') {
                        plan.features[j] = await autoTranslateObject(plan.features[j]);
                    }
                }
            }
        }
        console.log("✅ Plan Translation Complete!");
    }

    let settings = await SaaSSettings.findOne({});
    
    if (!settings) {
      settings = new SaaSSettings({ plans });
    } else {
      settings.plans = plans;
    }

    const updatedSettings = await settings.save();
    res.json(updatedSettings);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update SaaS Global Branding (Super Admin)
// @route   PUT /api/auth/saas-settings/branding
const updateSaaSBranding = async (req, res) => {
    try {
        console.log("--- 🌟 SUPER ADMIN BRANDING SAVE TRIGGERED ---");
        
        let settings = await SaaSSettings.findOne({});
        
        // Create if missing
        if (!settings) {
            settings = new SaaSSettings({ plans: [] });
        }

        // 🌟 3. THE MAGIC: INTERCEPT PLATFORM NAME
        if (req.body.platformName) {
            let translatedName = await autoTranslateObject(req.body.platformName);
            // We stringify the translated object safely so Mongoose doesn't crash!
            settings.platformName = typeof translatedName === 'object' ? JSON.stringify(translatedName) : translatedName;
        }

        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        
        // Save the uploaded logo file path
        if (req.file && req.file.path) {
            settings.platformLogo = req.file.path.replace(/\\/g, '/');
        }

        const updatedSettings = await settings.save();
        
        console.log("--- ✅ SAVED SUCCESSFULLY ---");
        res.json(updatedSettings);

    } catch (error) {
        console.error("🔥 SAAS BRANDING CRASH:", error);
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { 
    getSaaSSettings, 
    updateSaaSSettings, 
    updateSaaSBranding 
};