const Schedule = require("../models/Schedule");
const User = require("../models/User");
const Notification = require("../models/Notification");
const { sendStandardPush } = require('../utils/pushHelper');

// 🌟 FIRE & FORGET HELPER: Safely loops through users without crashing!
const notifyUsers = (users, title, body) => {
    if (!users || users.length === 0) return;
    
    // 🌟 TARGETING FIX: Remove any duplicate users to prevent double-pinging a parent who has twins!
    const uniqueUsers = Array.from(new Map(users.map(user => [user._id.toString(), user])).values());

    uniqueUsers.forEach(user => {
        if (user && user._id) {
            sendStandardPush(user._id, title, body).catch(e => console.log("Push failed for user", user._id));
        }
    });
};

// 🌟 FORMATTING HELPER: Forces "9:00" to become "09:00"
const formatTime = (t) => {
    if (!t) return t;
    const [h, m] = t.split(':');
    return `${h.padStart(2, '0')}:${m}`;
};

// 🌟 TARGETING HELPER: Forces a strict, exact string match so "Class 1" never bleeds into "Class 1 AS"
const getStrictClassRegex = (className) => {
    const exactClass = String(className).trim();
    // The ^ means "starts with" and $ means "ends with". It forces an exact boundary.
    return new RegExp(`^${exactClass.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
};

const getScheduleData = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const schedule = await Schedule.find({ schoolId });
    const teachers = await User.find({ schoolId, role: 'teacher', isActive: true }).select('name _id email teachingSubjects');
    res.json({ schedule, teachers });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const createSlot = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const { className, day, start, end, subject, teacherId, room, isExam, examDate } = req.body;

    const teacher = await User.findById(teacherId);
    if (!teacher) return res.status(404).json({ message: "Teacher not found" });

    const formattedStart = formatTime(start);
    const formattedEnd = formatTime(end);
    
    const legacyStart = `${parseInt(formattedStart.split(':')[0])}:00`;

    // 🌟 VALIDATION 1 & 3: Exact-Match Conflict Checking
    const orConditions = [{ teacherId: teacher._id }];
    if (room && room.trim() !== "") {
        orConditions.push({ room: room });
    }

    const conflict = await Schedule.findOne({
        schoolId,
        dayOfWeek: day, 
        $or: orConditions,
        startTime: { $in: [formattedStart, legacyStart] } 
    });

    if (conflict) {
        const conflictReason = conflict.teacherId.toString() === teacher._id.toString() 
            ? `Teacher ${teacher.name} is already booked` 
            : `Room ${room} is already occupied`;
        return res.status(400).json({ message: `Conflict: ${conflictReason} at ${conflict.startTime}` });
    }

    const slot = await Schedule.create({
        schoolId, class: className, dayOfWeek: day, startTime: formattedStart, endTime: formattedEnd, subject, room, 
        teacher: teacher.name, teacherId: teacher._id,
        isExam: isExam || false, examDate: examDate || null
    });

    // 🌟 PUSH NOTIFICATION: Strict boundary matching
    if (isExam) {
        const strictClassQuery = getStrictClassRegex(className);
        const students = await User.find({ schoolId, studentClass: strictClassQuery, role: 'student' });
        const parentEmails = [...new Set(students.map(s => s.parentEmail).filter(Boolean))];
        const parents = await User.find({ schoolId, email: { $in: parentEmails }, role: 'parent' });

        notifyUsers([...students, ...parents], `📝 New Exam: ${subject}`, `An exam for ${className} has been scheduled.`);
    }
    
    res.status(201).json(slot);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const handleAbsence = async (req, res) => {
  try {
    const { scheduleId, date, action, replacementTeacher, replacementTeacherId } = req.body;
    
    const slot = await Schedule.findById(scheduleId).lean();
    if (!slot) return res.status(404).json({ message: "Slot not found" });

    // 🌟 VALIDATION 2: Ensure replacement teacher is free AND teaches the same module
    if (action === 'replace') {
        let teacherUser = null;
        if (replacementTeacherId) teacherUser = await User.findById(replacementTeacherId);
        else if (replacementTeacher) teacherUser = await User.findOne({ schoolId: slot.schoolId, name: replacementTeacher, role: 'teacher' });

        if (!teacherUser) return res.status(404).json({ message: "Replacement teacher not found" });

        if (teacherUser.teachingSubjects && teacherUser.teachingSubjects.length > 0) {
            if (!teacherUser.teachingSubjects.includes(slot.subject)) {
                return res.status(400).json({ message: `Teacher ${teacherUser.name} does not teach ${slot.subject}!` });
            }
        }

        const formattedStart = formatTime(slot.startTime);
        const legacyStart = `${parseInt(formattedStart.split(':')[0])}:00`;

        const conflict = await Schedule.findOne({
            schoolId: slot.schoolId,
            dayOfWeek: slot.dayOfWeek,
            teacherId: teacherUser._id,
            startTime: { $in: [formattedStart, legacyStart] }
        });
        
        if (conflict) {
            const isCancelled = conflict.exceptions?.some(e => e.date === date && e.type === 'Cancelled');
            if (!isCancelled) {
                return res.status(400).json({ message: `Teacher ${teacherUser.name} is busy with ${conflict.class} at this time!` });
            }
        }
    }

    let updatedExceptions = (slot.exceptions || []).filter(e => e.date !== date);

    if (action !== 'reset') {
        updatedExceptions.push({
            date,
            type: action === 'replace' ? 'Replaced' : 'Cancelled',
            replacementTeacher: action === 'replace' ? replacementTeacher : null
        });
    }

    await Schedule.findByIdAndUpdate(scheduleId, { $set: { exceptions: updatedExceptions } }, { strict: false });

    if (action === 'cancel') {
        const strictClassQuery = getStrictClassRegex(slot.class);
        const students = await User.find({ schoolId: slot.schoolId, studentClass: strictClassQuery });
        const parentEmails = [...new Set(students.map(s => s.parentEmail).filter(e => e))];

        if (parentEmails.length > 0) {
            const notifications = parentEmails.map(email => ({
                title: "⚠️ Class Cancelled / حصة ملغاة",
                message: `Class: ${slot.subject}\nDate: ${date}\nTime: ${slot.startTime}\nReason: Teacher Absence`,
                type: "warning", targetAudience: "specific", targetEmail: email, sender: "Administration"
            }));
            await Notification.insertMany(notifications);

            // 🌟 PUSH NOTIFICATION: Ping parents
            const parents = await User.find({ schoolId: slot.schoolId, email: { $in: parentEmails } });
            notifyUsers(parents, "⚠️ Class Cancelled / حصة ملغاة", `Class: ${slot.subject} on ${date} at ${slot.startTime} is cancelled.`);
        }
    }

    if (action === 'replace') {
        let teacherUser = null;
        if (replacementTeacherId) teacherUser = await User.findById(replacementTeacherId);
        else if (replacementTeacher) teacherUser = await User.findOne({ schoolId: slot.schoolId, name: replacementTeacher, role: 'teacher' });

        if (teacherUser && teacherUser.email) {
            await Notification.create({
                title: "🔄 Replacement Assignment / تعويض حصة",
                message: `You have been assigned to replace a class.\n\nSubject: ${slot.subject}\nClass: ${slot.class}\nRoom: ${slot.room || 'TBD'}\nDate: ${date}\nTime: ${slot.startTime}`,
                type: "info", targetAudience: "specific", targetEmail: teacherUser.email, sender: "Administration"
            });

            notifyUsers([teacherUser], "🔄 Replacement Assignment", `You are replacing ${slot.class} for ${slot.subject} on ${date} at ${slot.startTime}.`);
        }
    }

    res.json({ message: action === 'reset' ? "Schedule reverted to normal" : "Updated successfully" });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const markDevoir = async (req, res) => {
    try {
        const { scheduleId, date, note } = req.body;
        
        const slot = await Schedule.findById(scheduleId).lean();
        if (!slot) return res.status(404).json({ message: "Slot not found" });

        let updatedExceptions = (slot.exceptions || []).filter(e => e.date !== date);
        updatedExceptions.push({ date, type: 'Devoir', note });

        await Schedule.findByIdAndUpdate(scheduleId, { $set: { exceptions: updatedExceptions } }, { strict: false });

        const strictClassQuery = getStrictClassRegex(slot.class);
        const students = await User.find({ schoolId: slot.schoolId, studentClass: strictClassQuery, role: 'student' });
        const emails = [...new Set(students.flatMap(s => [s.email, s.parentEmail]).filter(e => e))];

        if (emails.length > 0) {
            const notifications = emails.map(email => ({
                title: `📝 Devoir Scheduled: ${slot.subject}`,
                message: `Teacher ${slot.teacher} has scheduled a Devoir (Exam/Quiz).\n\nDate: ${date}\nTime: ${slot.startTime}\nNote: ${note || 'Please prepare.'}`,
                type: "alert", targetAudience: "specific", targetEmail: email, sender: slot.teacher
            }));
            await Notification.insertMany(notifications);
        }

        // 🌟 PUSH NOTIFICATION: Ping students and parents
        const parentEmails = [...new Set(students.map(s => s.parentEmail).filter(Boolean))];
        const parents = await User.find({ schoolId: slot.schoolId, email: { $in: parentEmails }, role: 'parent' });
        
        notifyUsers([...students, ...parents], `📝 Devoir Scheduled: ${slot.subject}`, `Date: ${date} at ${slot.startTime}\nNote: ${note || 'Please prepare.'}`);

        res.json({ message: "Devoir scheduled and students notified!" });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const reportScheduleIssue = async (req, res) => {
    try {
        const { type, date, time, reason } = req.body; 
        const teacher = req.user;
        const admins = await User.find({ schoolId: teacher.schoolId, role: { $in: ['secretary', 'director'] } });
        
        if (admins.length === 0) return res.status(404).json({ message: "No admin found to notify" });

        const notifications = admins.map(admin => ({
            title: type === 'Absence' ? `🚨 Absence Report: ${teacher.name}` : `⚠️ Lateness Report: ${teacher.name}`, 
            message: `Teacher ${teacher.name} reported they will be ${type === 'Absence' ? 'ABSENT' : 'LATE'}.\n\n📅 Date: ${date}\n⏰ Time: ${time || 'All Day'}\n📝 Reason: ${reason || 'No reason provided'}`, 
            type: "alert", targetAudience: "specific", targetEmail: admin.email, sender: teacher.name, link: "/secretary/schedule" 
        }));
        
        await Notification.insertMany(notifications);
        res.json({ message: "Report sent to administration." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const deleteSlot = async (req, res) => {
    try { 
        await Schedule.findByIdAndDelete(req.params.id); 
        res.json({ message: "Slot deleted" }); 
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const getMySchedule = async (req, res) => {
  try {
    const user = req.user;
    let query = { schoolId: user.schoolId };

    if (user.role === 'teacher') {
        query.$or = [{ teacherId: user._id }, { "exceptions.replacementTeacher": user.name }];
    } else if (user.role === 'student') {
        if (!user.studentClass) return res.status(400).json({ message: "No class assigned" });
        query.class = user.studentClass;
    } else if (user.role === 'parent') {
        const children = await User.find({ schoolId: user.schoolId, role: 'student', parentEmail: user.email });
        if (children.length === 0) return res.json([]);
        const kidsClasses = [...new Set(children.map(c => c.studentClass).filter(c => c))];
        query.class = { $in: kidsClasses };
    } 
    const schedule = await Schedule.find(query);
    res.json(schedule);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const getStudentSchedule = async (req, res) => {
  try {
    const { studentId } = req.params;
    const parentEmail = req.user.email; 
    
    const student = await User.findById(studentId);
    if (!student) return res.status(404).json({ message: "Student not found" });
    
    if (req.user.role === 'parent' && (student.parentEmail !== parentEmail || student.schoolId.toString() !== req.user.schoolId.toString())) {
        return res.status(403).json({ message: "Not authorized" });
    }
    
    const schedules = await Schedule.find({ class: student.studentClass });
    res.json(schedules);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

module.exports = { getScheduleData, createSlot, handleAbsence, markDevoir, deleteSlot, getMySchedule, getStudentSchedule, reportScheduleIssue };