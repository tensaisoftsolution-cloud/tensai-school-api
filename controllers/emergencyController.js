const User = require('../models/User');
const Notification = require('../models/Notification');
const admin = require('firebase-admin');

// 1. LOAD YOUR FIREBASE MASTER KEY
const serviceAccount = require('../config/serviceAccountKey.json');

// 2. INITIALIZE FIREBASE (Only runs once when the server starts)
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

// @desc    Send Emergency Intercom Alert
// @route   POST /api/emergency
const sendEmergencyAlert = async (req, res) => {
    try {
        const { title, message, targetEmail, sender } = req.body;
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId; 
        const senderId = req.user._id;
        let targetUsers = [];

        console.log("--- 🚨 EMERGENCY PUSH DEBUG 🚨 ---");
        console.log("1. Alert sent by:", sender);
        console.log("2. Target Email string:", targetEmail);

        if (targetEmail === "admin_bridge") {
            targetUsers = await User.find({ 
                schoolId: schoolId, 
                role: { $in: ['secretary', 'director', 'superAdmin'] } 
            });
            if (targetUsers.length > 0) {
                const notifications = targetUsers.map(adminUser => ({
                    title, message, type: 'alert', targetAudience: 'specific', targetEmail: adminUser.email, sender: sender || "Emergency Bridge"
                }));
                await Notification.insertMany(notifications);
            }
        } else {
            targetUsers = await User.find({ email: targetEmail });
            await Notification.create({
                title, message, type: 'alert', targetAudience: 'specific', targetEmail: targetEmail, sender: sender || "Emergency Bridge"
            });
        }
		
        console.log("3. Target Users Found in DB:", targetUsers.map(u => u.email));

        // Extract tokens
        const tokens = targetUsers.map(u => u.fcmToken).filter(Boolean);
        console.log("4. Valid Firebase Tokens Found:", tokens.length);

        // 🌟 FIXED: Only send to Firebase if we have tokens, and close the bracket properly!
        if (tokens.length > 0) {
            const payload = {
                notification: { title: title, body: message },
                android: {
                    priority: "high",
                    notification: {
                        channelId: "emergency_alerts",
                        sound: "siren.mp3",
						icon: "ic_stat_tensai",
						color: "#FFFFFF",
                        defaultVibrateTimings: false,
                        vibrateTimingsMillis: [0, 500, 200, 500]
                    }
                },
                tokens: tokens
            };
            
            await admin.messaging().sendEachForMulticast(payload);
            console.log("5. 🔥 Firebase Push Sent to phones!");
        } // <-- This closing bracket was missing!

        // 🌟 FIXED: Web siren code is now OUTSIDE the if statement so it always plays
        const io = req.app.get('io');
        
        io.emit('play_siren', { 
            message: message, 
            title: title ,
			senderId: senderId.toString()
        });
        console.log("6. 📢 Web siren signal broadcasted!");

        // Send the final success response
        res.status(200).json({ success: true, message: "Emergency alert dispatched!" });

    } catch (error) {
        console.error("Emergency Alert Error:", error);
        res.status(500).json({ message: "Server Error" });
    }
};

module.exports = {
    sendEmergencyAlert
};