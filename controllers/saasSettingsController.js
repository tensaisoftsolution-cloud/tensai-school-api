const SaaSSettings = require('../models/SaaSSettings');

// 🌟 THE TITANIUM SCANNER (Now Language-Aware!)
const deepFlatten = (data, lang = 'en') => {
    if (data === null || data === undefined) return data;
    let current = data;
    while (typeof current === 'string' && current.startsWith('{')) {
        try { current = JSON.parse(current); } catch(e) { break; }
    }
    if (Array.isArray(current)) return current.map(item => deepFlatten(item, lang));
    if (typeof current === 'object') {
        if ('ar' in current || 'fr' in current || 'en' in current) {
            // 🚨 FIX: Prioritize the requested language from the frontend!
            let val = current[lang] || current.en || current.fr || current.ar || "";
            return deepFlatten(val, lang); 
        }
        let cleanObj = {};
        for (let key in current) cleanObj[key] = deepFlatten(current[key], lang);
        return cleanObj;
    }
    return current;
};

// Safely flattens everything, reading the React language stamp!
const cleanResponse = (req, res, data) => {
    const langHeader = req.headers['x-language'] || req.headers['accept-language'] || 'en';
    const reqLang = langHeader.slice(0, 2).toLowerCase();
    
    const raw = JSON.parse(JSON.stringify(data.toObject ? data.toObject() : data));
    return res.json(deepFlatten(raw, reqLang));
};

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = await SaaSSettings.create({ plans: [] }); }
    cleanResponse(req, res, settings); // 👈 Passes req to read language
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

const updateSaaSSettings = async (req, res) => {
    try {
        let { plans } = req.body;
        let settings = await SaaSSettings.findOne({});
        if (!settings) settings = new SaaSSettings({ plans });
        else { settings.plans = plans; settings.markModified('plans'); }
        
        const updatedSettings = await settings.save();
        cleanResponse(req, res, updatedSettings);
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
        cleanResponse(req, res, updatedSettings);

    } catch (error) { res.status(500).json({ message: error.message || 'Server Error' }); }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };