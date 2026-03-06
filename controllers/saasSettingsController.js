const SaaSSettings = require('../models/SaaSSettings');

// 🌟 THE SHAPE-SHIFTER: Only used to clean data BEFORE sending it to React!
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

    const flatSettings = settings.toObject ? settings.toObject() : settings;
    flatSettings.platformName = flattenName(flatSettings.platformName, "Tensai School");

    res.json(flatSettings);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSSettings = async (req, res) => {
    try {
        let { plans } = req.body;
        let settings = await SaaSSettings.findOne({});
        if (!settings) settings = new SaaSSettings({ plans });
        else {
            settings.plans = plans; 
            settings.markModified('plans'); // 🌟 WAKE UP MONGOOSE!
        }
        
        // 🔥 The Vault Guard automatically translates this during save()!
        const updatedSettings = await settings.save();

        const flatResponse = updatedSettings.toObject ? updatedSettings.toObject() : updatedSettings;
        flatResponse.platformName = flattenName(flatResponse.platformName, "Tensai School");

        res.json(flatResponse);
    } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSBranding = async (req, res) => {
    try {
        let settings = await SaaSSettings.findOne({});
        if (!settings) { settings = new SaaSSettings({ plans: [] }); }

        if (req.body.platformName) {
            settings.platformName = req.body.platformName;
            settings.markModified('platformName'); // 🌟 WAKE UP MONGOOSE!
        }
        
        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        
        // 🌟 THE RESTORED MULTER FIX
        let uploadedLogo = null;
        if (req.file) uploadedLogo = req.file;
        else if (req.files && req.files.length > 0) uploadedLogo = req.files[0];

        if (uploadedLogo && uploadedLogo.path) {
            settings.platformLogo = uploadedLogo.path.replace(/\\/g, '/');
        }

        let incomingPlans = req.body.plans;
        if (typeof incomingPlans === 'string') {
            try { incomingPlans = JSON.parse(incomingPlans); } catch(e) { incomingPlans = null; }
        }
        if (incomingPlans && Array.isArray(incomingPlans)) {
            settings.plans = incomingPlans; 
            settings.markModified('plans'); // 🌟 WAKE UP MONGOOSE!
        }

        // 🔥 The Vault Guard automatically translates this during save()!
        const updatedSettings = await settings.save();
        
        const flatResponse = updatedSettings.toObject ? updatedSettings.toObject() : updatedSettings;
        flatResponse.platformName = flattenName(flatResponse.platformName, "Tensai School");

        res.json(flatResponse);

    } catch (error) {
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };