const SaaSSettings = require('../models/SaaSSettings');

// 🌟 THE CHAINSAW SHAPE-SHIFTER
const flattenText = (textObj, defaultText = "") => {
    if (!textObj) return defaultText;
    let current = textObj;
    
    while (typeof current === 'string' && current.startsWith('{')) {
        try { current = JSON.parse(current); } 
        catch(e) { break; }
    }
    
    if (typeof current === 'object' && current !== null) {
        return current.en || current.fr || current.ar || defaultText;
    }
    
    return typeof current === 'string' ? current : defaultText;
};

// 🌟 THE MASTER FLATTENER (Now with Deep Clone!)
const flattenResponse = (settings) => {
    // 🚨 ULTIMATE FAILSAFE: Deep clone to destroy all Mongoose bindings completely!
    const flat = JSON.parse(JSON.stringify(settings.toObject ? settings.toObject() : settings));

    flat.platformName = flattenText(flat.platformName, "Tensai School");

    if (flat.plans && Array.isArray(flat.plans)) {
        flat.plans = flat.plans.map(plan => {
            if (plan.name) plan.name = flattenText(plan.name, "Plan");
            if (plan.features && Array.isArray(plan.features)) {
                plan.features = plan.features.map(feature => flattenText(feature, "Feature"));
            }
            return plan;
        });
    }

    return flat;
};

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = await SaaSSettings.create({ plans: [] }); }

    res.json(flattenResponse(settings));
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSSettings = async (req, res) => {
    try {
        let { plans } = req.body;
        let settings = await SaaSSettings.findOne({});
        if (!settings) settings = new SaaSSettings({ plans });
        else {
            settings.plans = plans; 
            settings.markModified('plans'); 
        }
        
        const updatedSettings = await settings.save();
        res.json(flattenResponse(updatedSettings));
    } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSBranding = async (req, res) => {
    try {
        let settings = await SaaSSettings.findOne({});
        if (!settings) { settings = new SaaSSettings({ plans: [] }); }

        if (req.body.platformName) {
            settings.platformName = req.body.platformName;
            settings.markModified('platformName');
        }
        
        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        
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
            settings.markModified('plans'); 
        }

        const updatedSettings = await settings.save();
        res.json(flattenResponse(updatedSettings));

    } catch (error) {
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };