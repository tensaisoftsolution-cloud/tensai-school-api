const SaaSSettings = require('../models/SaaSSettings');
const { autoTranslateObject } = require('../utils/translator');

// 🌟 THE SHAPE-SHIFTER: Safely flattens the 3-language object into a simple String for your UI text box!
const flattenName = (nameObj, defaultName = "Tensai ERP") => {
    if (!nameObj) return defaultName;
    if (typeof nameObj === 'string') {
        try {
            if (nameObj.startsWith('{')) {
                const parsed = JSON.parse(nameObj);
                return parsed.en || parsed.fr || parsed.ar || defaultName;
            }
        } catch(e) {}
        return nameObj;
    }
    if (typeof nameObj === 'object') {
        return nameObj.en || nameObj.fr || nameObj.ar || defaultName;
    }
    return defaultName;
};

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = await SaaSSettings.create({ plans: [] }); }

    // 🌟 FLATTEN BEFORE SENDING TO REACT
    const flatSettings = settings.toObject ? settings.toObject() : settings;
    flatSettings.platformName = flattenName(flatSettings.platformName, "Tensai School");

    res.json(flatSettings);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// 🔵 TRIGGERED BY THE BLUE BUTTON (Subscription Plans)
const updateSaaSSettings = async (req, res) => {
    try {
        console.log("--- 🔵 BLUE BUTTON TRIGGERED (updateSaaSSettings) ---");
        let { plans } = req.body;
        
        if (plans && Array.isArray(plans)) {
            console.log("🚀 BLUE DOOR: Translating Plans...");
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

        // 🌟 FLATTEN AFTER SAVING SO UI DOESN'T GLITCH
        const flatResponse = updatedSettings.toObject ? updatedSettings.toObject() : updatedSettings;
        flatResponse.platformName = flattenName(flatResponse.platformName, "Tensai School");

        res.json(flatResponse);
    } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// ⬛ TRIGGERED BY THE BLACK BUTTON (Branding)
const updateSaaSBranding = async (req, res) => {
    try {
        console.log("--- ⬛ BLACK BUTTON TRIGGERED (updateSaaSBranding) ---");
        
        let settings = await SaaSSettings.findOne({});
        if (!settings) { settings = new SaaSSettings({ plans: [] }); }

        if (req.body.platformName) {
            console.log("🚀 Translating Platform Name...");
            let translatedName = await autoTranslateObject(req.body.platformName);
            settings.platformName = typeof translatedName === 'object' ? JSON.stringify(translatedName) : translatedName;
        }

        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        if (req.file && req.file.path) { settings.platformLogo = req.file.path.replace(/\\/g, '/'); }

        let incomingPlans = req.body.plans;
        if (typeof incomingPlans === 'string') {
            try { incomingPlans = JSON.parse(incomingPlans); } catch(e) { incomingPlans = null; }
        }

        if (incomingPlans && Array.isArray(incomingPlans)) {
            console.log("🚀 BLACK DOOR: Sneaky Interception Translating Plans...");
            for (let i = 0; i < incomingPlans.length; i++) {
                let plan = incomingPlans[i];
                if (typeof plan.name === 'string') plan.name = await autoTranslateObject(plan.name);
                if (plan.features && Array.isArray(plan.features)) {
                    for (let j = 0; j < plan.features.length; j++) {
                        if (typeof plan.features[j] === 'string') plan.features[j] = await autoTranslateObject(plan.features[j]);
                    }
                }
            }
            settings.plans = incomingPlans;
        }

        const updatedSettings = await settings.save();
        
        // 🌟 FLATTEN AFTER SAVING SO UI DOESN'T GLITCH
        const flatResponse = updatedSettings.toObject ? updatedSettings.toObject() : updatedSettings;
        flatResponse.platformName = flattenName(flatResponse.platformName, "Tensai School");

        console.log("--- ✅ SAVED SUCCESSFULLY ---");
        res.json(flatResponse);

    } catch (error) {
        console.error("🔥 SAAS SAVE CRASH:", error);
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };