const SecretarySettings = require('../models/SecretarySettings');
const User = require('../models/User');
const Schedule = require('../models/Schedule');
const Mark = require('../models/Mark');

let Club, ReportCard;
try { Club = require('../models/Club'); } catch (e) {}
try { ReportCard = require('../models/ReportCard'); } catch (e) {}

const getSecretarySettings = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    let settings = await SecretarySettings.findOne({ schoolId });

    if (!settings) {
        return res.json({
            schoolId,
            educationLevels: [],
            paymentConfig: { isOneTimePayment: false, structure: 'Monthly', dueDate: 5, monthsInYear: 10 },
            baseFee: 0, canteenFee: 0,
            transportOptions: [], boardingTypes: [], extraFees: [],
            subjects: [], workerRoles: [], studentStatuses: [], clubCategories: [],
            rooms: [] // 🌟 NEW
        });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch settings" });
  }
};

const updateSecretarySettings = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    
    const oldSettings = await SecretarySettings.findOne({ schoolId });

    if (oldSettings) {
        
        // 🛡️ CHECK 1: SUBJECTS
        const oldSubs = (oldSettings.subjects || []).map(s => typeof s === 'object' ? s.name : s);
        const newSubs = (req.body.subjects || []).map(s => typeof s === 'object' ? s.name : s);
        const removedSubjects = oldSubs.filter(s => !newSubs.includes(s));

        for (const sub of removedSubjects) {
            const teacherCount = await User.countDocuments({ schoolId, role: 'teacher', teachingSubjects: sub });
            if (teacherCount > 0) return res.status(400).json({ message: `⛔ Blocked: Cannot delete subject '${sub}'. It is assigned to ${teacherCount} teachers.` });
            
            const schedCount = await Schedule.countDocuments({ schoolId, subject: sub });
            if (schedCount > 0) return res.status(400).json({ message: `⛔ Blocked: Cannot delete subject '${sub}'. It is active in the Schedule.` });
            
            const markCount = await Mark.countDocuments({ schoolId, subjectId: sub });
            if (markCount > 0) return res.status(400).json({ message: `⛔ Blocked: Cannot delete subject '${sub}'. Grades have been recorded for it.` });
        }

        // 🛡️ CHECK 2: CLASSES 
        // 🌟 UPDATED: Drill down through the new 'years' layer!
        const extractClasses = (levels) => levels?.flatMap(l => l.divisions?.flatMap(d => (d.years ? d.years.flatMap(y => y.classes) : d.classes) || [])) || [];
        
        const oldClasses = extractClasses(oldSettings.educationLevels);
        const newClasses = extractClasses(req.body.educationLevels);
        const removedClasses = oldClasses.filter(c => !newClasses.includes(c));

        for (const cls of removedClasses) {
            const studentCount = await User.countDocuments({ schoolId, role: 'student', studentClass: cls });
            if (studentCount > 0) return res.status(400).json({ message: `⛔ Blocked: Cannot delete class '${cls}'. There are ${studentCount} students enrolled in it.` });
            
            const schedCount = await Schedule.countDocuments({ schoolId, class: cls });
            if (schedCount > 0) return res.status(400).json({ message: `⛔ Blocked: Cannot delete class '${cls}'. It has an active schedule.` });
        }

        // 🛡️ CHECK 3: WORKER ROLES
        const oldRoles = (oldSettings.workerRoles || []).map(r => typeof r === 'object' ? r.name : r);
        const newRoles = (req.body.workerRoles || []).map(r => typeof r === 'object' ? r.name : r);
        const removedRoles = oldRoles.filter(r => !newRoles.includes(r));

        for (const role of removedRoles) {
             const workerCount = await User.countDocuments({ schoolId, role: { $regex: new RegExp(`^${role}$`, "i") } });
             if (workerCount > 0) { return res.status(400).json({ message: `⛔ Blocked: Cannot delete role '${role}'. There are ${workerCount} staff members with this role.` }); }
        }

        // 🛡️ CHECK 4: STUDENT STATUSES
        const oldStatuses = oldSettings.studentStatuses || [];
        const newStatuses = req.body.studentStatuses || [];
        const removedStatuses = oldStatuses.filter(s => !newStatuses.includes(s));

        for (const status of removedStatuses) {
            const count = await User.countDocuments({ schoolId, role: 'student', status: status });
            if (count > 0) { return res.status(400).json({ message: `⛔ Blocked: Cannot delete status '${status}'. There are ${count} students currently marked as '${status}'.` }); }
        }

        // 🛡️ CHECK 5: CLUB CATEGORIES 
        if (Club) {
            const oldCats = oldSettings.clubCategories || [];
            const newCats = req.body.clubCategories || [];
            const removedCats = oldCats.filter(c => !newCats.includes(c));

            for (const cat of removedCats) {
                const count = await Club.countDocuments({ schoolId, category: cat });
                if (count > 0) { return res.status(400).json({ message: `⛔ Blocked: Cannot delete category '${cat}'. There are ${count} active clubs in this category.` }); }
            }
        }

        // 🛡️ CHECK 6: DECISION RULES 
        if (ReportCard) {
            const oldRules = [...(oldSettings.trimesterDecisions || []), ...(oldSettings.annualDecisions || [])];
            const newRules = [...(req.body.trimesterDecisions || []), ...(req.body.annualDecisions || [])];
            
            const removedRules = oldRules.filter(oldR => !newRules.some(newR => newR.decisionEn === oldR.decisionEn));

            for (const rule of removedRules) {
                const count = await ReportCard.countDocuments({ schoolId, finalDecision: rule.decisionEn });
                if (count > 0) { return res.status(400).json({ message: `⛔ Blocked: Cannot delete rule '${rule.decisionEn}'. It has been applied to ${count} report cards.` }); }
            }
        }

        // 🌟 NEW: 🛡️ CHECK 7: ROOMS
        const oldRooms = oldSettings.rooms || [];
        const newRooms = req.body.rooms || [];
        const removedRooms = oldRooms.filter(r => !newRooms.includes(r));

        for (const rm of removedRooms) {
            // Check if room is used in Schedule
            const schedCount = await Schedule.countDocuments({ schoolId, room: rm });
            if (schedCount > 0) {
                return res.status(400).json({ message: `⛔ Blocked: Cannot delete room '${rm}'. It is currently used in the active Schedule.` });
            }
        }
    }

    const updateData = { ...req.body };
    delete updateData._id;
    delete updateData.schoolId;
    delete updateData.createdAt;
    delete updateData.updatedAt;

    const settings = await SecretarySettings.findOneAndUpdate(
      { schoolId },
      { $set: updateData, $setOnInsert: { schoolId } },
      { new: true, upsert: true }
    );

    res.json(settings);
  } catch (error) {
    console.error("Update Settings Error:", error);
    res.status(500).json({ message: "Failed to update settings" });
  }
};

module.exports = { getSecretarySettings, updateSecretarySettings };