const User = require("../models/User");
const bcrypt = require("bcryptjs");
const fs = require('fs');
const path = require('path');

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

        // 1. Update Basic Info (Checking !== undefined fixes the "Empty String" bug)
        if (req.body.phone !== undefined) user.phone = req.body.phone;
        if (req.body.address !== undefined) user.address = req.body.address;

        // 🌟 2. HANDLE PHOTO UPLOAD
        if (req.file) {
            // Delete old photo to save server storage
            if (user.photo && typeof user.photo === 'string') {
                const oldPath = path.join(__dirname, '../', user.photo);
                if (fs.existsSync(oldPath)) {
                    try { fs.unlinkSync(oldPath); } catch (e) { console.error("Could not delete old photo", e); }
                }
            }
            // Save the new path
            user.photo = req.file.path.replace(/\\/g, '/');
        }

        // 🌟 3. THE AD BRAIN TROJAN HORSE: Parse and Save Interests
        let interestsArray = req.body.interests;
        // Because we now send FormData, arrays arrive as JSON strings. We must parse it!
        if (typeof interestsArray === 'string') {
            try { interestsArray = JSON.parse(interestsArray); } 
            catch (e) { interestsArray = []; }
        }

        if (interestsArray && Array.isArray(interestsArray)) {
            const formattedInterests = interestsArray.map(interest => ({
                en: interest, 
                ar: "", fr: ""
            }));

            if (!user.adProfile) user.adProfile = {};
            user.adProfile.discoveredInterests = formattedInterests;
            user.adProfile.profileStatus = 'Learning'; 
        }

        const updatedUser = await user.save();
        
        res.json({
            _id: updatedUser._id,
            name: updatedUser.name,
            phone: updatedUser.phone,
            address: updatedUser.address,
            photo: updatedUser.photo,
            interests: updatedUser.adProfile?.discoveredInterests || [],
            role: updatedUser.role
        });
    } catch (error) {
        console.error(error);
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