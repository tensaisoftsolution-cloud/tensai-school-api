const User = require("../models/User");
const bcrypt = require("bcryptjs");

// @desc    Get user profile (Universal for all roles)
// @route   GET /api/profile
const getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select("-password");
        if (!user) return res.status(404).json({ message: "User not found" });
        res.json(user);
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Update user profile & Feed the Ad Brain!
// @route   PUT /api/profile
const updateProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: "User not found" });

        // 1. Update Basic Info
        if (req.body.phone) user.phone = req.body.phone;
        if (req.body.address) user.address = req.body.address;

        // 🌟 2. THE AD BRAIN TROJAN HORSE: Save Interests!
        if (req.body.interests && Array.isArray(req.body.interests)) {
            // We map the raw strings into your multiLangSchema format!
            const formattedInterests = req.body.interests.map(interest => ({
                en: interest, // For now, we save the raw tag as English
                ar: "", fr: ""
            }));

            if (!user.adProfile) user.adProfile = {};
            user.adProfile.discoveredInterests = formattedInterests;
            
            // Upgrade their ad profile status if they provide data
            user.adProfile.profileStatus = 'Learning'; 
        }

        const updatedUser = await user.save();
        res.json({
            _id: updatedUser._id,
            name: updatedUser.name,
            phone: updatedUser.phone,
            address: updatedUser.address,
            interests: updatedUser.adProfile?.discoveredInterests || []
        });
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

// @desc    Change Password
// @route   PUT /api/profile/password
const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const user = await User.findById(req.user._id);

        const isMatch = await user.matchPassword(currentPassword);
        if (!isMatch) return res.status(400).json({ message: "Incorrect current password" });

        user.password = newPassword;
        await user.save();

        res.json({ message: "Password updated successfully!" });
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

module.exports = { getProfile, updateProfile, changePassword };