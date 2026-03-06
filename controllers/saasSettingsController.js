const SaaSSettings = require('../models/SaaSSettings');
// 🌟 1. IMPORT THE INVISIBLE INTERCEPTOR
const { autoTranslateObject } = require('../utils/translator');

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) {
        return res.json({ 
            platformName: "Tensai School ERP", 
            platformColor: "#4f46e5",
            plans: []
        });
    }
    res.json(settings);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSSettings = async (req, res) => {
  try {
    let { plans } = req.body;
    
    // 🌟 2. THE AUTO-TRANSLATOR MAGIC FOR PLANS
    if (plans && Array.isArray(plans)) {
        console.log("🚀 Intercepting Subscription Plans for Translation...");
        
        for (let i = 0; i < plans.length; i++) {
            let plan = plans[i];

            // A. Translate the Plan Name (if it's a normal string like "Pro Plan")
            if (typeof plan.name === 'string') {
                plan.name = await autoTranslateObject(plan.name);
            }

            // B. Translate every single feature in the plan!
            if (plan.features && Array.isArray(plan.features)) {
                for (let j = 0; j < plan.features.length; j++) {
                    if (typeof plan.features[j] === 'string') {
                        plan.features[j] = await autoTranslateObject(plan.features[j]);
                    }
                }
            }
        }
        console.log("✅ Translation Complete!");
    }

    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = new SaaSSettings({ plans }); } 
    else { settings.plans = plans; }
    
    const updatedSettings = await settings.save();
    res.json(updatedSettings);

  } catch (error) { 
      console.error(error);
      res.status(500).json({ message: 'Server Error' }); 
  }
};

const updateSaaSBranding = async (req, res) => {
    try {
        let settings = await SaaSSettings.findOne({});
        if (!settings) { settings = new SaaSSettings({ plans: [] }); }

        if (req.body.platformName && req.body.platformName !== "[object Object]") {
            try { settings.platformName = JSON.parse(req.body.platformName); } 
            catch (e) { settings.platformName = { ar: req.body.platformName, fr: req.body.platformName, en: req.body.platformName }; }
        }
        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        if (req.file && req.file.path) { settings.platformLogo = req.file.path.replace(/\\/g, '/'); }

        if (req.body.contactEmail !== undefined) settings.contactEmail = req.body.contactEmail;
        if (req.body.contactPhone !== undefined) settings.contactPhone = req.body.contactPhone;
        if (req.body.ccp !== undefined) settings.ccp = req.body.ccp;
        if (req.body.baridiMob !== undefined) settings.baridiMob = req.body.baridiMob;
        if (req.body.registerCommerce !== undefined) settings.registerCommerce = req.body.registerCommerce;
        if (req.body.nif !== undefined) settings.nif = req.body.nif;
        if (req.body.nis !== undefined) settings.nis = req.body.nis;
        
        if (req.body.electronicSignature !== undefined) settings.electronicSignature = req.body.electronicSignature;
        if (req.body.electronicStamp !== undefined) settings.electronicStamp = req.body.electronicStamp;

        if (req.body.legalAddress && req.body.legalAddress !== "[object Object]") {
            try { settings.legalAddress = JSON.parse(req.body.legalAddress); } 
            catch (e) { settings.legalAddress = { ar: req.body.legalAddress, fr: req.body.legalAddress, en: req.body.legalAddress }; }
        }

        const updatedSettings = await settings.save();
        res.json(updatedSettings);

    } catch (error) {
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };