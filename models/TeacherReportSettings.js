const mongoose = require('mongoose');

const teacherReportSettingsSchema = mongoose.Schema({
    teacher: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true, 
        unique: true 
    },
    behaviors: { 
        type: [String], 
        default: ["Polite", "Active Participation", "Distracted", "Chatty", "Helpful", "Shy"] 
    },
    strengths: { 
        type: [String], 
        default: ["Mathematics", "Creative Writing", "Oral Expression", "Teamwork", "Problem Solving"] 
    },
    weaknesses: { 
        type: [String], 
        default: ["Focus", "Homework Submission", "Basic Grammar", "Handwriting", "Attendance"] 
    },
    recommendations: { 
        type: [String], 
        default: ["Daily Home Review", "More Reading", "Parent Meeting Required", "Encourage Participation"] 
    }
}, { timestamps: true });

module.exports = mongoose.model('TeacherReportSettings', teacherReportSettingsSchema);