const SaaSSettings = require('../models/SaaSSettings');

// 🌟 THE GLOBAL SMART SCANNER (Hunts down translations anywhere in the data!)
const deepFlatten = (data) => {
    if (!data) return data;

    // 1. Unbox stringified JSON if it exists
    if (typeof data === 'string' && data.startsWith('{')) {
        try {
            let parsed = JSON.parse(data);
            if (parsed.ar || parsed.fr || parsed.en) return parsed.en || parsed.fr || parsed.ar || "";
        } catch(e) {}
        return data;
    }

    // 2. If it's an array (like plans), scan inside every single item
    if (Array.isArray(data)) {
        return data.map(item => deepFlatten(item));
    }

    // 3. If it's an object, check if it's a translation ghost!
    if (typeof data === 'object' && data !== null) {
        // Found a translation object! Flatten it immediately!
        if (data.ar || data.fr || data.en) {
            return data.en || data.fr || data.ar || "";
        }

        // It's a normal object (like a Plan). Scan all its keys!
        let cleanObj = {};
        for (let key in data) {
            cleanObj[key] = deepFlatten(data[key]);
        }
        return cleanObj;
    }

    return data; // Return normal strings, numbers, etc.
};

const getSaaSSettings = async (req, res) => {
  try {
    let settings = await SaaSSettings.findOne({});
    if (!settings) { settings = await SaaSSettings.create({ plans: [] }); }

    // Strip out all Mongoose formatting safely
    const rawData = JSON.parse(JSON.stringify(settings.toObject ? settings.toObject() : settings));
    
    // Scan and destroy all ghosts before sending to React!
    res.json(deepFlatten(rawData));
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
        const rawData = JSON.parse(JSON.stringify(updatedSettings.toObject ? updatedSettings.toObject() : updatedSettings));
        res.json(deepFlatten(rawData));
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
        const rawData = JSON.parse(JSON.stringify(updatedSettings.toObject ? updatedSettings.toObject() : updatedSettings));
        res.json(deepFlatten(rawData));

    } catch (error) {
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding };