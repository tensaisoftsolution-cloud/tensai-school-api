const User = require('../models/User');
const GameScore = require('../models/GameScore'); 

const saveGameScore = async (req, res) => {
    try {
        const { 
            gameType, score, totalQuestions, weaknesses,
            language = 'en', difficultyLevel = 1, attempts = 1, 
            isFirstTry = true, timeSpentSeconds = 0 
        } = req.body;

        const student = await User.findById(req.user._id).lean();
        if (!student) return res.status(404).json({ message: "Student not found" });

        const newScore = await GameScore.create({
            student: student._id,
            studentName: student.name,
            studentClass: student.studentClass,
            gameType, score, totalQuestions,
            language, difficultyLevel, attempts, isFirstTry, timeSpentSeconds,
            weaknesses: weaknesses || []
        });

        let currentStats = student.gameStats;
        if (!currentStats || typeof currentStats === 'string' || typeof currentStats !== 'object') {
            currentStats = {};
        }
        if (!currentStats.languages || typeof currentStats.languages !== 'object') {
            currentStats.languages = { ar: 0, fr: 0, en: 0 };
        }

        currentStats[gameType] = (Number(currentStats[gameType]) || 0) + score;
        currentStats.globalXp = (Number(currentStats.globalXp) || 0) + score;

        if (['ar', 'fr', 'en'].includes(language)) {
            currentStats.languages[language] = (Number(currentStats.languages[language]) || 0) + score;
        }

        currentStats.totalPlayTimeMinutes = (Number(currentStats.totalPlayTimeMinutes) || 0) + (timeSpentSeconds / 60);
        
        const today = new Date();
        today.setHours(0, 0, 0, 0); 
        
        if (currentStats.lastPlayedDate) {
            const lastPlayed = new Date(currentStats.lastPlayedDate);
            if (!isNaN(lastPlayed)) {
                lastPlayed.setHours(0, 0, 0, 0);
                const diffDays = Math.ceil(Math.abs(today - lastPlayed) / (1000 * 60 * 60 * 24)); 
                
                if (diffDays === 1) currentStats.playStreakDays = (Number(currentStats.playStreakDays) || 0) + 1;
                else if (diffDays > 1) currentStats.playStreakDays = 1;
            } else {
                currentStats.playStreakDays = 1;
            }
        } else {
            currentStats.playStreakDays = 1;
        }
        currentStats.lastPlayedDate = new Date();

        if (isFirstTry) currentStats.firstTrySuccesses = (Number(currentStats.firstTrySuccesses) || 0) + 1;
        if (attempts > 1 || (weaknesses && weaknesses.length > 0)) {
            currentStats.totalMistakesMade = (Number(currentStats.totalMistakesMade) || 0) + Math.max(0, attempts - 1);
        }

        await User.updateOne(
            { _id: req.user._id },
            { $set: { gameStats: currentStats } }
        );

        res.status(201).json({ message: "Score saved permanently!", data: newScore, newStats: currentStats });
    } catch (error) {
        console.error("Game Engine Error:", error);
        res.status(500).json({ message: "Failed to save game data" });
    }
};

const getLeaderboard = async (req, res) => {
    try {
        const leaderboard = await GameScore.aggregate([
            { $group: { _id: "$student", studentName: { $first: "$studentName" }, studentClass: { $first: "$studentClass" }, totalScore: { $sum: "$score" } }},
            { $sort: { totalScore: -1 } },
            { $limit: 10 } 
        ]);
        res.json(leaderboard);
    } catch (error) { res.status(500).json({ message: "Failed to fetch leaderboard" }); }
};

const getTeacherDashboardData = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        
        // 🌟 Filter out inactive students cleanly
        let query = { 
            role: 'student', 
            schoolId: schoolId,
            $or: [{ status: 'Active' }, { status: { $exists: false } }, { status: '' }, { status: null }]
        };

        if (req.user.role === 'teacher') {
            const teacher = await User.findById(req.user._id);
            if (teacher && teacher.teachingClasses && teacher.teachingClasses.length > 0) {
                query.studentClass = { $in: teacher.teachingClasses };
            } else {
                return res.json({ students: [], recentActivity: [] });
            }
        }
        
        const students = await User.find(query)
            .select('name nameAr studentClass academicLevel gameStats photo')
            .sort({ 'gameStats.globalXp': -1 });

        // 🌟 Pull a deep history (100 events) for the Aggregation Engine to analyze
        const recentActivity = await GameScore.find({ 
            student: { $in: students.map(s => s._id) }
        }).sort({ createdAt: -1 }).limit(100); 

        res.json({ students, recentActivity });
    } catch (error) {
        console.error("Dashboard Engine Error:", error);
        res.status(500).json({ message: "Failed to fetch dashboard data" });
    }
};

module.exports = { saveGameScore, getLeaderboard, getTeacherDashboardData };