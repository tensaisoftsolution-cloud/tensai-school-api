const SaaSSettings = require('../models/SaaSSettings');
const { syncToDictionary } = require('./translationController');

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
    const { plans } = req.body;
    let settings = await SaaSSettings.findOne({});
    
    if (!settings) {
      settings = new SaaSSettings({ plans });
    } else {
      settings.plans = plans;
    }

    const updatedSettings = await settings.save();
    res.json(updatedSettings);

    if (req.body.platformName) {
    console.log("🔥 Triggering Translation Helper for Platform Name:", req.body.platformName);
    await syncToDictionary(req.body.platformName, "System");
}

if (incomingPlans && Array.isArray(incomingPlans)) {
    for (let plan of incomingPlans) {
        if (plan.name) await syncToDictionary(plan.name, "Plan");
    }
}

  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update SaaS Global Branding (Super Admin)
// @route   PUT /api/auth/saas-settings/branding
const updateSaaSBranding = async (req, res) => {
    try {
        console.log("--- 🌟 SUPER ADMIN BRANDING SAVE TRIGGERED ---");
        console.log("BODY:", req.body);
        console.log("FILE:", req.file);

        let settings = await SaaSSettings.findOne({});
        
        // Create if missing
        if (!settings) {
            settings = new SaaSSettings({ plans: [] });
        }

        // Apply new text fields
        if (req.body.platformName) settings.platformName = req.body.platformName;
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