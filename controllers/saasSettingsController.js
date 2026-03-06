const SaaSSettings = require('../models/SaaSSettings');

// 🌟 THE TITANIUM SCANNER (Front and Center!)
const deepFlatten = (data) => {
    if (data === null || data === undefined) return data;
    let current = data;
    while (typeof current === 'string' && current.startsWith('{')) {
        try { current = JSON.parse(current); } catch(e) { break; }
    }
    if (Array.isArray(current)) return current.map(item => deepFlatten(item));
    if (typeof current === 'object') {
        if ('ar' in current || 'fr' in current || 'en' in current) {
            let val = current.en || current.fr || current.ar || "";
            return deepFlatten(val); 
        }
        let cleanObj = {};
        for (let key in current) cleanObj[key] = deepFlatten(current[key]);
        return cleanObj;
    }
    return current;
};

// Safely flattens everything, including logos and names!
const cleanResponse = (res, data) => {
    const raw = JSON.parse(JSON.stringify(data.toObject ? data.toObject() : data));
    return res.json(deepFlatten(raw));
};

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = await SaaSSettings.create({ plans: [] }); }
    cleanResponse(res, settings); // 👈 Safely formats Name, Color, Logo, and Plans!
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSSettings = async (req, res) => {
    try {
        let { plans } = req.body;
        let settings = await SaaSSettings.findOne({});
        if (!settings) settings = new SaaSSettings({ plans });
        else { settings.plans = plans; settings.markModified('plans'); }
        
        const updatedSettings = await settings.save();
        cleanResponse(res, updatedSettings);
    } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSBranding = async (req, res) => {
    try {
        let settings = await SaaSSettings.findOne({});
        if (!settings) { settings = new SaaSSettings({ plans: [] }); }

        if (req.body.platformName) { settings.platformName = req.body.platformName; settings.markModified('platformName'); }
        if (req.body.platformColor) settings.platformColor = req.body.platformColor;
        
        let uploadedLogo = null;
        if (req.file) uploadedLogo = req.file;
        else if (req.files && req.files.length > 0) uploadedLogo = req.files[0];

        if (uploadedLogo && uploadedLogo.path) settings.platformLogo = uploadedLogo.path.replace(/\\/g, '/');

        let incomingPlans = req.body.plans;
        if (typeof incomingPlans === 'string') {
            try { incomingPlans = JSON.parse(incomingPlans); } catch(e) { incomingPlans = null; }
        }
        if (incomingPlans && Array.isArray(incomingPlans)) { settings.plans = incomingPlans; settings.markModified('plans'); }

        const updatedSettings = await settings.save();
        cleanResponse(res, updatedSettings);

    } catch (error) { res.status(500).json({ message: error.message || 'Server Error' }); }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };