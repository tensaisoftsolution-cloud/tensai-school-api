const Notification = require("../models/Notification");

// @desc    Send a specific notification (Used by SchoolsManager)
const createSpecificNotification = async (req, res) => {
  try {
    const { targetEmail, title, message, type } = req.body;
    if (!targetEmail || !message) return res.status(400).json({ message: "Target email and message are required." });

    const notification = await Notification.create({
      title: title || "System Alert", 
      message, 
      type: type || "info", 
      // 🌟 THE FIX: Tag it specifically for directors!
      targetAudience: "admin_to_director", 
      targetEmail: targetEmail, 
      sender: req.user.name || "Super Admin", 
      isReadBy: []
    });
    res.status(201).json(notification);
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

// 🌟 NEW: Create a generic notification (Used by Secretary to Directors)
const createNotification = async (req, res) => {
  try {
    const { title, message, type, targetAudience, sender } = req.body;
    
    if (!message) return res.status(400).json({ message: "Message is required." });

    const notification = await Notification.create({
      title: title || "New Alert",
      message,
      type: type || "info",
      targetAudience: targetAudience || "all", // e.g., 'directors'
      sender: sender || req.user.name || "System ERP",
      isReadBy: []
    });
    
    res.status(201).json(notification);
  } catch (error) {
    console.error("Create Notification Error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

// @desc    Get Notifications for Logged In User
const getMyNotifications = async (req, res) => {
  try {
    const userEmail = req.user.email;
    const userRole = req.user.role;
    const userName = req.user.name;
    const canSeeGlobal = ['director', 'superAdmin', 'admin', 'co_director'].includes(userRole);

    const query = {
      $and: [
        { sender: { $ne: userName } }, // Don't show me my own sent messages
        {
          $or: [
            { targetAudience: "specific", targetEmail: userEmail },
            { targetAudience: userRole + "s" }, 
            ...(canSeeGlobal ? [
                { targetAudience: "all" },
                // 🌟 THE SHIELD: Only Directors/Admins can query this tag!
                { targetAudience: "admin_to_director", targetEmail: userEmail }
            ] : [])
          ]
        }
      ]
    };

    const notifications = await Notification.find(query).sort({ createdAt: -1 }).limit(20);
    res.json(notifications);
  } catch (error) { res.status(500).json({ message: "Failed to fetch notifications" }); }
};

// @desc    Mark Notification as Read
const markAsRead = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user._id;
        await Notification.findByIdAndUpdate(id, { $addToSet: { isReadBy: userId } });
        res.json({ success: true });
    } catch (error) { res.status(500).json({ message: "Error marking read" }); }
};

module.exports = { createSpecificNotification, getMyNotifications, markAsRead, createNotification };