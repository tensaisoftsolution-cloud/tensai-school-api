const Activity = require('../models/Activity');
const Club = require('../models/Club'); 
const User = require('../models/User'); 
const Notification = require('../models/Notification'); 
const { createLog } = require('./logController');

// @desc    Get all activities (🌟 SMART FILTERED BY ROLE)
const getActivities = async (req, res) => {
  try {
    const user = req.user;
    const schoolId = user.role === 'director' ? user._id : user.schoolId;
    
    let query = { schoolId };

    if (user.role === 'student') {
        const myClubs = await Club.find({ schoolId, name: { $in: user.clubs || [] } }).select('_id');
        const myClubIds = myClubs.map(c => c._id);
        query.$or = [{ clubId: null }, { clubId: { $in: myClubIds } }];
    } else if (user.role === 'parent') {
        const children = await User.find({ parentId: user._id, role: 'student' });
        let childClubNames = [];
        children.forEach(child => {
            if (child.clubs && child.clubs.length > 0) childClubNames.push(...child.clubs);
        });
        const myKidsClubs = await Club.find({ schoolId, name: { $in: childClubNames } }).select('_id');
        const myKidsClubIds = myKidsClubs.map(c => c._id);
        query.$or = [{ clubId: null }, { clubId: { $in: myKidsClubIds } }];
    } else if (user.role === 'teacher') {
        const managedClubs = await Club.find({ schoolId, managerId: user._id }).select('_id');
        const managedClubIds = managedClubs.map(c => c._id);
        query.$or = [{ clubId: null }, { clubId: { $in: managedClubIds } }];
    }

    const activities = await Activity.find(query).sort({ createdAt: -1 });
    res.json(activities);
  } catch (error) {
    console.error("Fetch Activities Error:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// 🌟 THE FIX: Add a public route so Guests can fetch activities for a specific club
// @desc    Get public activities for a club
// @route   GET /api/activities/public/clubs/:clubId
const getPublicActivities = async (req, res) => {
    try {
        const activities = await Activity.find({ 
            clubId: req.params.clubId, 
            status: 'Published' 
        }).sort({ schedule: 1, createdAt: -1 }); // Sort by upcoming date
        
        res.json(activities);
    } catch (error) {
        console.error("Fetch Public Activities Error:", error);
        res.status(500).json({ message: 'Server Error' });
    }
};

const createActivity = async (req, res) => {
  const { 
    clubId, category, type, title, titleAr, 
    description, descriptionAr, schedule, 
    conditions, conditionsAr, status 
  } = req.body;
  
  const photo = req.file ? req.file.path : null;

  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const actorRole = req.user.role === 'director' ? 'Director' : 'Secretary';

    const activity = await Activity.create({
      schoolId, clubId: clubId || null, category: category || 'Other', type: type || 'General',
      title, titleAr: titleAr || title, description: description || "", descriptionAr: descriptionAr || description || "",
      schedule, conditions: conditions || "None", conditionsAr: conditionsAr || conditions || "لا توجد",
      status: status || 'Published', photo
    });

    if (clubId) {
        try {
            const club = await Club.findById(clubId);
            if (club) {
                const members = await User.find({ schoolId, role: 'student', clubs: club.name });
                let manager = null;
                if (club.managerId) manager = await User.findById(club.managerId);

                const targetUsers = [...members];
                if (manager) targetUsers.push(manager);

                const notifications = targetUsers.filter(u => u.email).map(user => ({
                        title: `✨ نشاط نادي جديد / New Club Activity`,
                        message: `تمت برمجة نشاط "${titleAr || title}" لنادي ${club.nameAr || club.name}. الموعد: ${schedule.replace('T', ' ')}`,
                        type: "info", targetAudience: "specific", targetEmail: user.email, sender: req.user.name || "Administration"
                    }));

                if (notifications.length > 0) await Notification.insertMany(notifications); 
            }
        } catch (notifErr) { console.error("Club Notification Error:", notifErr); }
    }

    try { await createLog(schoolId, req.user.name, actorRole, 'Create Activity', `Published: ${title}`); } catch (logErr) {}
    res.status(201).json(activity);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateActivity = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const activity = await Activity.findOne({ _id: req.params.id, schoolId });

    if (!activity) return res.status(404).json({ message: 'Activity not found' });

    activity.clubId = req.body.clubId || null; 
    activity.category = req.body.category || activity.category;
    activity.type = req.body.type || activity.type;
    activity.title = req.body.title || activity.title;
    activity.titleAr = req.body.titleAr || activity.titleAr;
    activity.description = req.body.description !== undefined ? req.body.description : activity.description;
    activity.descriptionAr = req.body.descriptionAr !== undefined ? req.body.descriptionAr : activity.descriptionAr;
    activity.schedule = req.body.schedule || activity.schedule;
    activity.conditions = req.body.conditions !== undefined ? req.body.conditions : activity.conditions;
    activity.conditionsAr = req.body.conditionsAr !== undefined ? req.body.conditionsAr : activity.conditionsAr;

    if (req.file) activity.photo = req.file.path;

    await activity.save();

    if (activity.clubId) {
        try {
            const club = await Club.findById(activity.clubId);
            if (club) {
                const members = await User.find({ schoolId, role: 'student', clubs: club.name });
                let manager = null;
                if (club.managerId) manager = await User.findById(club.managerId);

                const targetUsers = [...members];
                if (manager) targetUsers.push(manager);

                const notifications = targetUsers.filter(u => u.email).map(user => ({
                        title: `🔄 تحديث نشاط / Activity Updated`,
                        message: `تم تحديث بيانات نشاط "${activity.titleAr || activity.title}" لنادي ${club.nameAr || club.name}. الموعد: ${activity.schedule.replace('T', ' ')}`,
                        type: "info", targetAudience: "specific", targetEmail: user.email, sender: req.user.name || "Administration"
                    }));

                if (notifications.length > 0) await Notification.insertMany(notifications); 
            }
        } catch (notifErr) { console.error("Club Update Notification Error:", notifErr); }
    }

    try { await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Update Activity', `Updated activity: ${activity.title}`); } catch (e) {}
    res.json(activity);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteActivity = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const activity = await Activity.findOne({ _id: req.params.id, schoolId });

    if (activity) {
      await activity.deleteOne();
      try { await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Delete Activity', `Removed: ${activity.title}`); } catch (e) {}
      res.json({ message: 'Activity removed' });
    } else {
      res.status(404).json({ message: 'Activity not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

module.exports = { getActivities, getPublicActivities, createActivity, updateActivity, deleteActivity };