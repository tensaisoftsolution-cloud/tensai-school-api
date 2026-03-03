const admin = require('firebase-admin');
const User = require('../models/User');

// 1. SINGLE PUSH (Used for direct chat messages)
const sendStandardPush = async (targetUserId, title, body) => {
    try {
        const user = await User.findById(targetUserId);
        if (!user || !user.fcmToken) return; 

        const payload = {
            notification: {
                title: title,
                body: body
            },
            android: {
                priority: "high",
                notification: {
                    channelId: "chat_notifications_v2", 
                    sound: "default", 					
                    icon: "ic_stat_tensai", 
                    color: "#FFFFFF"
			  }
            },
            token: user.fcmToken
        };
        
        await admin.messaging().send(payload);
    } catch (error) {
        console.error("Standard Push Error:", error);
    }
};

// 🌟 2. NEW: MULTICAST PUSH (Used for Exams, Homework, and Class Cancellations)
const sendMulticastPush = async (tokens, title, body) => {
    try {
        // If there are no valid tokens, silently skip without crashing
        if (!tokens || tokens.length === 0) return;

        const payload = {
            notification: {
                title: title,
                body: body
            },
            android: {
                priority: "high",
                notification: {
                    channelId: "chat_notifications_v2",
                    sound: "default",
                    icon: "ic_stat_tensai",
                    color: "#FFFFFF"
                }
            },
            tokens: tokens
        };
        
        await admin.messaging().sendEachForMulticast(payload);
        console.log(`📱 Successfully pushed to ${tokens.length} devices!`);
    } catch (error) {
        console.error("Multicast Push Error:", error);
    }
};

module.exports = { sendStandardPush, sendMulticastPush };