const Club = require('../models/Club');
const Activity = require('../models/Activity');
const { createLog } = require('./logController');

// @desc    Get All Clubs (Private Dashboard)
const getClubs = async (req, res) => {
  try {
    let targetId;
    if (req.user.role === 'director') {
      targetId = req.user._id;
    } else if (req.user.role === 'secretary' || req.user.role === 'teacher') {
      targetId = req.user.schoolId;
    }

    if (!targetId) {
      return res.status(403).json({ message: 'Access Denied: Account not linked to a school.' });
    }

    const clubs = await Club.find({ schoolId: targetId }).sort({ createdAt: -1 });
    res.json(clubs);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get Public Clubs for Guest Activities Page
const getPublicClubs = async (req, res) => {
  try {
    const { schoolId } = req.params;
    // Strictly find clubs belonging to this specific school ID
    const clubs = await Club.find({ schoolId: schoolId });

    const clubsWithActivities = await Promise.all(clubs.map(async (club) => {
        // Find activities belonging to this specific clubId
        const activities = await Activity.find({ clubId: club._id }).sort({ date: 1 });
        return {
            ...club.toObject(),
            activities: activities || []
        };
    }));

    res.json(clubsWithActivities);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch public clubs" });
  }
};

// @desc    Create New Club
const createClub = async (req, res) => {
  const { category, name, nameAr, description, descriptionAr, managerName, managerId } = req.body;
  const logo = req.file ? req.file.path : null;

  try {
    let targetId;
    if (req.user.role === 'director') {
      targetId = req.user._id;
    } else if (req.user.role === 'secretary' || req.user.role === 'teacher') {
      targetId = req.user.schoolId;
    }

    if (!targetId) {
      return res.status(403).json({ message: 'Only School Staff can establish clubs.' });
    }

    const club = await Club.create({
      schoolId: targetId,
      category: category || "Other",
      name,
      nameAr,
      description,
      descriptionAr,
      managerName: managerName || "TBD",
      managerId: managerId || null,
      logo
    });

    await createLog(targetId, req.user.name, req.user.role, 'Create Club', `Established: ${name}`);
    res.status(201).json(club);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update Club
const updateClub = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const club = await Club.findOne({ _id: req.params.id, schoolId });

    if (!club) return res.status(404).json({ message: 'Club not found' });

    club.name = req.body.name || club.name;
    club.nameAr = req.body.nameAr || club.nameAr;
    club.category = req.body.category || club.category;
    club.managerName = req.body.managerName || club.managerName;
    club.description = req.body.description || club.description;
    club.descriptionAr = req.body.descriptionAr || club.descriptionAr;
    
    if (req.body.managerId !== undefined) {
        club.managerId = req.body.managerId === "" ? null : req.body.managerId;
    }

    if (req.file) club.logo = req.file.path;

    await club.save();

    await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Update Club', `Updated club: ${club.name}`);
    
    res.json(club);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete Club
const deleteClub = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const club = await Club.findOne({ _id: req.params.id, schoolId });

    if (club) {
      await club.deleteOne();
      await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Delete Club', `Dissolved club: ${club.name}`);
      res.json({ message: 'Club removed' });
    } else {
      res.status(404).json({ message: 'Club not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Apply for a Club (Student/Parent)
const applyToClub = async (req, res) => {
  try {
      const User = require('../models/User');
      const Notification = require('../models/Notification'); 
      
      const club = await Club.findById(req.params.id);
      if (!club) return res.status(404).json({ message: 'Club not found' });

      const studentId = req.user.role === 'student' ? req.user._id : req.body.studentId;
      if (!studentId) return res.status(400).json({ message: 'Student ID required' });

      if (club.pendingStudents.includes(studentId)) {
          return res.status(400).json({ message: 'Already applied' });
      }

      club.pendingStudents.push(studentId);
      await club.save();

      try {
          const student = await User.findById(studentId);
          if (student) {
              await Notification.create({
                  schoolId: club.schoolId,
                  title: "✨ طلب انضمام لنادي", 
                  message: `طلب التلميذ ${student.nameAr || student.name} الانضمام إلى ${club.nameAr || club.name}.`, 
                  type: "alert",
                  targetAudience: "secretarys", 
                  sender: student.name
              });
          }
      } catch (notifErr) {
          console.error("Notification Error:", notifErr);
      }

      res.json({ message: 'Application submitted successfully' });
  } catch (error) {
      res.status(500).json({ message: error.message });
  }
};

// Fetch Club Members and Pending Applications
const getClubMembers = async (req, res) => {
    try {
        const User = require('../models/User'); 
        const club = await Club.findById(req.params.id).populate('pendingStudents', 'name nameAr studentClass');
        if (!club) return res.status(404).json({ message: 'Club not found' });

        const active = await User.find({ schoolId: club.schoolId, role: 'student', clubs: club.name }).select('name nameAr studentClass');
        
        res.json({ pending: club.pendingStudents, active });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

// Approve or Reject an Application 
const processApplication = async (req, res) => {
    try {
        const User = require('../models/User');
        const { studentId, action } = req.body; 
        const club = await Club.findById(req.params.id);
        
        if (!club) return res.status(404).json({ message: 'Club not found' });

        if (action === 'approve') {
            await User.findByIdAndUpdate(
                studentId, 
                { $addToSet: { clubs: club.name } } 
            );
        }

        await Club.findByIdAndUpdate(
            req.params.id,
            { $pull: { pendingStudents: studentId } } 
        );
        
        res.json({ message: `Application ${action}d` });
    } catch (error) { 
        console.error("Error processing application:", error);
        res.status(500).json({ message: error.message }); 
    }
};

// Remove an Active Member 
const removeMember = async (req, res) => {
    try {
        const User = require('../models/User');
        const { studentId } = req.body;
        const club = await Club.findById(req.params.id);
        
        if (club) {
            await User.findByIdAndUpdate(
                studentId,
                { $pull: { clubs: club.name } }
            );
        }
        res.json({ message: 'Member removed' });
    } catch (error) { 
        console.error("Error removing member:", error);
        res.status(500).json({ message: error.message }); 
    }
};

module.exports = { getClubs, getPublicClubs, createClub, updateClub, deleteClub, applyToClub, getClubMembers, processApplication, removeMember };