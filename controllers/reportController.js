const User = require('../models/User');
const Notification = require('../models/Notification');

// @desc    Send a Report (Internal Notification to Specific Role)
// @route   POST /api/reports
const sendReport = async (req, res) => {
  try {
    const { recipientRole, message, title } = req.body;
    const senderName = req.user.name;
    
    // 1. Determine School ID
    // If Secretary, use their schoolId. If Director, use their ID.
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    if (!recipientRole || !message) {
        return res.status(400).json({ message: "Recipient and Message are required." });
    }

    // 2. Find the Target User(s) in THIS School
    // e.g., Find the 'director' or 'accountant' of this specific school
    let query = { schoolId, role: recipientRole };
    
    // Special case: If sending TO Director, the Director's schoolId is their own _id usually, 
    // OR they are the user where role='director' and _id=schoolId. 
    // To be safe, we look for users with that role associated with this school context.
    if (recipientRole === 'director') {
        // The director is the user whose ID matches the schoolId (in single-director model)
        // OR simply find user with role 'director' where _id equals the secretary's schoolId
        query = { _id: schoolId }; 
    } else {
        // For accountants/co-directors, they have schoolId set to the Director's ID
        query = { schoolId, role: recipientRole };
    }

    const targets = await User.find(query);

    if (targets.length === 0) {
        return res.status(404).json({ message: `No user found with role '${recipientRole}' in this school.` });
    }

    // 3. Create Notification for each target found
    const notifications = targets.map(target => ({
        title: title || `New Report from ${senderName}`,
        message: message,
        type: 'warning', // Reports are important
        targetAudience: 'specific',
        targetEmail: target.email, // 🎯 The key to making the bell flash
        sender: senderName,
        isReadBy: []
    }));

    await Notification.insertMany(notifications);

    res.status(201).json({ message: "Report sent and recipients notified." });

  } catch (error) {
    console.error("Report Error:", error);
    res.status(500).json({ message: "Failed to send report." });
  }
};

module.exports = { sendReport };