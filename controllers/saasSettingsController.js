const SaaSSettings = require('../models/SaaSSettings');

// @desc    Get SaaS Settings (Subscription Plans & Company Data)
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
// @desc    Get Public SaaS Settings (For Footer, Hides Financial & Legal Data)
// @route   GET /api/saas-settings/public
// @access  Public
const getPublicSaaSSettings = async (req, res) => {
  try {
    // 🌟 SELECT ONLY NON-SENSITIVE DATA!
    const settings = await SaaSSettings.findOne({}).select(
        'platformName platformColor platformLogo supportEmail offices'
    );
    res.json(settings || {});
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update SaaS Settings (Subscription Plans only)
const updateSaaSSettings = async (req, res) => {
  try {
    const { plans } = req.body;
    let settings = await SaaSSettings.findOne({});
    
    if (!settings) settings = new SaaSSettings({ plans });
    else settings.plans = plans;

    const updatedSettings = await settings.save();
    res.json(updatedSettings);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update SaaS Global Branding & Company Legal Info
const updateSaaSBranding = async (req, res) => {
    try {
        let settings = await SaaSSettings.findOne({});
        if (!settings) settings = new SaaSSettings({ plans: [] });

        // 🌟 1. Save Text Fields
        const textFields = [
            'platformName', 'platformColor', 'supportEmail', 'registerCommerceNumber', 
            'nifNumber', 'nisNumber', 'articleNumber', 
            'ccpAccount', 'bankAccount', 'baridiNumber'
        ];
        
        textFields.forEach(field => {
            if (req.body[field] !== undefined) settings[field] = req.body[field];
        });

        // 🌟 2. Save Multi-Office Array
        if (req.body.offices) {
            try { settings.offices = JSON.parse(req.body.offices); } catch(e) {}
        }
        
        // 🌟 3. MAP AND SAVE THE UPLOADED IMAGES
        // This ensures the database always receives a clean 'uploads/saas/filename.png' string!
        const extractUploadPath = (absolutePath) => {
            if (!absolutePath) return "";
            const normalized = absolutePath.replace(/\\/g, '/');
            const uploadIndex = normalized.indexOf('uploads/');
            return uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;
        };

        if (req.files) {
            if (req.files.logo && req.files.logo[0]) {
                settings.platformLogo = extractUploadPath(req.files.logo[0].path);
            }
            if (req.files.electronicStamp && req.files.electronicStamp[0]) {
                settings.electronicStamp = extractUploadPath(req.files.electronicStamp[0].path);
            }
            if (req.files.electronicSignature && req.files.electronicSignature[0]) {
                settings.electronicSignature = extractUploadPath(req.files.electronicSignature[0].path);
            }
        }

        const updatedSettings = await settings.save();
        res.json(updatedSettings);

    } catch (error) {
        console.error("🔥 SAAS SETTINGS CRASH:", error);
        res.status(500).json({ message: error.message || 'Server Error' });
    }
};

module.exports = { getSaaSSettings, updateSaaSSettings, updateSaaSBranding, getSaaSSettings , getPublicSaaSSettings };