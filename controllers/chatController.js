const User = require("../models/User");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const { sendStandardPush } = require('../utils/pushHelper');

// @desc    Get Contacts (Dynamic based on Role)
const getContacts = async (req, res) => {
  try {
    const { _id, schoolId, role, email } = req.user;
    
    // 🌟 THE MAGIC HEARTBEAT & TYPING TRACKER
    const activeChat = req.query.activeChat || null;
    const isTyping = req.query.isTyping === 'true';

    // Using .collection.updateOne bypasses Mongoose strict mode to save these fields even if they aren't in your schema!
    await User.collection.updateOne(
        { _id: _id }, 
        { $set: { lastActive: new Date(), activeChat: activeChat, typingAt: isTyping ? new Date() : null } }
    );
    
    const activeThreshold = new Date(Date.now() - 15000); 
    const isOnline = (userDate) => userDate && new Date(userDate) > activeThreshold;

    const checkTyping = (userDoc) => {
        if (!userDoc || !userDoc.typingAt || !userDoc.activeChat) return false;
        const isRecent = (new Date() - new Date(userDoc.typingAt)) < 6000;
        const isToMe = userDoc.activeChat.toString() === _id.toString();
        return isRecent && isToMe;
    };

    // --- TEACHER LOGIC ---
    if (role === 'teacher') {
        const teacher = await User.findById(_id).select('teachingClasses').lean();
        const myClasses = teacher.teachingClasses || [];

        // 🌟 FIXED: Now only fetches Active students for the chat list!
        const studentQuery = { 
            schoolId, 
            role: 'student',
            $or: [{ status: "Active" }, { status: null }] 
        };
        if (myClasses.length > 0) studentQuery.studentClass = { $in: myClasses };
        
        const students = await User.find(studentQuery).select('name email _id studentClass parentEmail lastActive typingAt activeChat').lean();
        const parentEmails = [...new Set(students.map(s => s.parentEmail).filter(e => e))];
        
        const parents = await User.find({ 
            schoolId: schoolId, role: 'parent', email: { $in: parentEmails }
        }).select('name email _id lastActive typingAt activeChat').lean();

        const contacts = await Promise.all(students.map(async (student) => {
            const parent = parents.find(p => p.email === student.parentEmail);
            let parentUnread = parent ? await Message.countDocuments({ sender: parent._id, recipient: _id, isRead: false }) : 0;
            let studentUnread = await Message.countDocuments({ sender: student._id, recipient: _id, isRead: false });
            
            return {
                _id: student._id,
                className: student.studentClass,
                student: { _id: student._id, name: student.name, isOnline: isOnline(student.lastActive), isTyping: checkTyping(student) },
                parent: parent ? { _id: parent._id, name: parent.name, isOnline: isOnline(parent.lastActive), isTyping: checkTyping(parent) } : null,
                parentUnread,
                studentUnread 
            };
        }));
        return res.json(contacts);
    }

    // --- PARENT LOGIC ---
    if (role === 'parent') {
        const children = await User.find({ schoolId, role: 'student', parentEmail: email }).lean();
        const childrenClasses = [...new Set(children.map(c => c.studentClass))];

        const teachers = await User.find({ 
            schoolId, role: 'teacher', teachingClasses: { $in: childrenClasses } 
        }).select('name email _id lastActive typingAt activeChat teachingClasses teachingModule teachingSubjects').lean();

        const admins = await User.find({ schoolId, role: 'director' }).select('name email _id lastActive typingAt activeChat').lean();

        const teacherContacts = await Promise.all(teachers.map(async (t) => {
            const count = await Message.countDocuments({ sender: t._id, recipient: _id, isRead: false });
            const myKids = children.filter(c => t.teachingClasses?.includes(c.studentClass)).map(c => c.name);
            return { 
                _id: t._id, name: t.name, role: 'teacher', childName: myKids.join(', '), 
                subject: t.teachingModule || (t.teachingSubjects?.length > 0 ? t.teachingSubjects[0] : ""),
                isOnline: isOnline(t.lastActive), isTyping: checkTyping(t), unread: count 
            };
        }));

        const adminContacts = await Promise.all(admins.map(async (a) => {
            const count = await Message.countDocuments({ sender: a._id, recipient: _id, isRead: false });
            return { 
                _id: a._id, name: "Administration", role: 'admin', childName: "", subject: "",
                isOnline: isOnline(a.lastActive), isTyping: checkTyping(a), unread: count 
            };
        }));
        return res.json([...adminContacts, ...teacherContacts]);
    }

    // --- STUDENT LOGIC ---
    if (role === 'student') {
        const student = await User.findById(_id).lean();
        const teachers = await User.find({ 
            schoolId, role: 'teacher', teachingClasses: { $in: [student.studentClass] } 
        }).select('name email _id lastActive typingAt activeChat').lean();

        const contacts = await Promise.all(teachers.map(async (t) => {
            const count = await Message.countDocuments({ sender: t._id, recipient: _id, isRead: false });
            return { 
                _id: t._id, name: t.name, role: 'teacher', info: 'Teacher', 
                isOnline: isOnline(t.lastActive), isTyping: checkTyping(t), unread: count 
            };
        }));
        return res.json(contacts);
    }

    res.status(400).json({ message: "Role not authorized" });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error fetching contacts" });
  }
};

const getMessages = async (req, res) => {
    try {
        const myId = req.user._id;
        const myEmail = req.user.email; 
        const { contactId } = req.params;

        // 1. Mark chat messages as read
        await Message.updateMany(
            { sender: contactId, recipient: myId, isRead: false },
            { $set: { isRead: true } }
        );

        // 🌟 2. SMART FIX: Include "Class Announcement" in the auto-clear logic!
        const contact = await User.findById(contactId).select('name').lean();
        if (contact && myEmail) {
            await Notification.updateMany(
                { 
                    title: { $in: ["New Message", "Class Announcement"] }, // 👈 Fixed here!
                    targetEmail: myEmail, 
                    sender: contact.name 
                },
                { 
                    $addToSet: { isReadBy: myId } 
                }
            );
        }

        // 3. Fetch the actual messages for the UI
        const messages = await Message.find({
            $or: [
                { sender: myId, recipient: contactId },
                { sender: contactId, recipient: myId },
            ],
        }).sort({ createdAt: 1 }).lean();

        res.json(messages);
    } catch (error) {
        res.status(500).json({ message: "Error fetching messages" });
    }
};

const sendMessage = async (req, res) => {
    try {
        const { recipientId, text } = req.body;
        const senderName = req.user.name;

        // 🌟 FIXED: Removed leading slash so it matches your other uploads perfectly!
        let imagePath = null;
        if (req.file) {
            imagePath = `uploads/${req.file.filename}`;
        }

        // Prevent sending absolute ghost messages
        if (!text && !imagePath) {
            return res.status(400).json({ message: "Message cannot be completely empty." });
        }

        const newMessage = await Message.create({
            schoolId: req.user.schoolId,
            sender: req.user._id,
            recipient: recipientId,
            text: text || "",
            image: imagePath 
        });
		
        // 🌟 THE FIX: Wrap Firebase in a safety net so it doesn't crash the web notifications!
        try {
            await sendStandardPush(
                recipientId, 
                `New Message from ${req.user.name}`, 
                text                                 
            );
        } catch (pushErr) {
            console.log("Firebase Push skipped: User might not have a mobile token yet.");
        }

        // 🌟 ANTI-SPAM LOGIC
        const recipient = await User.findById(recipientId).lean();
        const activeThreshold = new Date(Date.now() - 15000);
        const isRecipientOnline = recipient && recipient.lastActive && new Date(recipient.lastActive) > activeThreshold;
        const isLookingAtMe = recipient && recipient.activeChat === req.user._id.toString();

        const shouldNotify = !isRecipientOnline || !isLookingAtMe;
        
        if (recipient && recipient.email && shouldNotify) {
            await Notification.create({
                title: "New Message",
                message: `You have a new message from ${senderName}`, // We can keep this generic for privacy!
                type: "info",
                targetAudience: "specific",
                targetEmail: recipient.email,
                sender: senderName,
                isReadBy: []
            });
        }
		//await sendStandardPush(recipientId, req.user.name, text);

        res.status(201).json(newMessage);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Error sending message" });
    }
};

// 🌟 THE BROADCAST ENGINE
const broadcastMessage = async (req, res) => {
    try {
        const { targetClass, audience, text } = req.body;
        const senderId = req.user._id;
        const schoolId = req.user.schoolId;
        const senderName = req.user.name;

        // 🌟 FIXED: Removed leading slash so it matches your other uploads perfectly!
        let imagePath = null;
        if (req.file) {
            imagePath = `uploads/${req.file.filename}`;
        }

        if (!text && !imagePath) {
            return res.status(400).json({ message: "Message cannot be entirely empty." });
        }

        // 🌟 FIXED: Only finds Active students in this class for the broadcast!
        const students = await User.find({ 
            schoolId, 
            role: 'student', 
            studentClass: targetClass,
            $or: [{ status: "Active" }, { status: null }]
        }).lean();
        
        let recipients = [];

        // Add Students
        if (audience === 'students' || audience === 'both') {
            students.forEach(s => recipients.push({ _id: s._id, email: s.email, lastActive: s.lastActive, activeChat: s.activeChat }));
        }

        // Add Parents
        if (audience === 'parents' || audience === 'both') {
            const parentEmails = [...new Set(students.map(s => s.parentEmail).filter(e => e))];
            const parents = await User.find({ schoolId, role: 'parent', email: { $in: parentEmails } }).lean();
            parents.forEach(p => recipients.push({ _id: p._id, email: p.email, lastActive: p.lastActive, activeChat: p.activeChat }));
        }

        if (recipients.length === 0) {
            return res.status(400).json({ message: "No recipients found for this class." });
        }

        // 2. Prepare and Insert Messages in bulk
        const messagesToInsert = recipients.map(r => ({
            schoolId,
            sender: senderId,
            recipient: r._id,
            text: text || "",
            image: imagePath // 🌟 SAVE THE IMAGE
        }));

        await Message.insertMany(messagesToInsert);

        // 3. Smart Notifications
        const activeThreshold = new Date(Date.now() - 15000);
        const notificationsToInsert = [];
        
        // Use text for notification, or generic if it's just an image
        const notifText = text ? text.substring(0, 40) + "..." : "Sent a photo";

        recipients.forEach(r => {
            const isOnline = r.lastActive && new Date(r.lastActive) > activeThreshold;
            const isLookingAtMe = r.activeChat === senderId.toString();
            
            if (r.email && (!isOnline || !isLookingAtMe)) {
                notificationsToInsert.push({
                    title: "Class Announcement",
                    message: `Broadcast from ${senderName}: ${notifText}`,
                    type: "info",
                    targetAudience: "specific",
                    targetEmail: r.email,
                    sender: senderName,
                    isReadBy: []
                });
            }
        });

        if (notificationsToInsert.length > 0) {
            await Notification.insertMany(notificationsToInsert);
        }

        res.status(201).json({ message: "Broadcast sent successfully", count: recipients.length });
    } catch (error) {
        console.error("Broadcast Error:", error);
        res.status(500).json({ message: "Error sending broadcast" });
    }
};

module.exports = { getContacts, getMessages, sendMessage, broadcastMessage };