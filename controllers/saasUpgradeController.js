const SaasUpgrade = require('../models/SaasUpgrade');

// @desc    Get the Saas Upgrade profile for the current user
// @route   GET /api/saas-upgrade
const getUpgradeProfile = async (req, res) => {
    try {
        let upgrade = await SaasUpgrade.findOne({ userId: req.user._id });
        
        // Auto-create a blank upgrade profile if they don't have one yet
        if (!upgrade) {
            upgrade = await SaasUpgrade.create({ userId: req.user._id });
        }
        
        res.json(upgrade);
    } catch (error) {
        console.error("Error fetching Saas Upgrade:", error);
        res.status(500).json({ message: 'Error fetching upgrade profile' });
    }
};

// @desc    Update the Saas Upgrade profile
// @route   PUT /api/saas-upgrade
const updateUpgradeProfile = async (req, res) => {
    try {
        let upgrade = await SaasUpgrade.findOne({ userId: req.user._id });
        
        if (!upgrade) {
            upgrade = new SaasUpgrade({ userId: req.user._id, ...req.body });
        } else {
            // Safely merge nested objects without destroying existing data
            if (req.body.advertiserProfile) {
                upgrade.advertiserProfile = { ...upgrade.advertiserProfile, ...req.body.advertiserProfile };
            }
            if (req.body.adProfile) {
                upgrade.adProfile = { ...upgrade.adProfile, ...req.body.adProfile };
            }
            if (req.body.creatorMonetization) {
                upgrade.creatorMonetization = { ...upgrade.creatorMonetization, ...req.body.creatorMonetization };
            }
            if (req.body.connectedApps) {
                upgrade.connectedApps = req.body.connectedApps; // Overwrites the array with the new list of apps
            }
        }

        const updatedUpgrade = await upgrade.save();
        res.json(updatedUpgrade);
    } catch (error) {
        console.error("Error updating Saas Upgrade:", error);
        res.status(500).json({ message: 'Error updating upgrade profile' });
    }
};

module.exports = { getUpgradeProfile, updateUpgradeProfile };