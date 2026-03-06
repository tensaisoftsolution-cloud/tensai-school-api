const SaasUpgrade = require('../models/SaasUpgrade');

// @desc    Get Upgrade Settings
// @route   GET /api/saas-upgrade
const getUpgrades = async (req, res) => {
    try {
        let upgradeConfig = await SaasUpgrade.findOne({});
        if (!upgradeConfig) {
            upgradeConfig = await SaasUpgrade.create({});
        }
        res.json(upgradeConfig);
    } catch (error) {
        console.error("Upgrade Config Error:", error);
        res.status(500).json({ message: "Failed to load upgrade config" });
    }
};

// @desc    Update Upgrade Settings
// @route   PUT /api/saas-upgrade
const updateUpgrades = async (req, res) => {
    try {
        let upgradeConfig = await SaasUpgrade.findOne({});
        if (!upgradeConfig) {
            upgradeConfig = new SaasUpgrade(req.body);
        } else {
            // 🌟 THIS ACTUALLY SAVES THE TRANSLATION RULES NOW!
            if (req.body.translation) upgradeConfig.translation = { ...upgradeConfig.translation, ...req.body.translation };
            if (req.body.adNetwork) upgradeConfig.adNetwork = { ...upgradeConfig.adNetwork, ...req.body.adNetwork };
        }
        
        await upgradeConfig.save();
        res.json(upgradeConfig);
    } catch (error) {
        console.error("Upgrade Save Error:", error);
        res.status(500).json({ message: "Failed to save upgrade config" });
    }
};

module.exports = { getUpgrades, updateUpgrades };