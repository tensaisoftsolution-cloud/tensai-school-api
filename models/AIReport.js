const mongoose = require('mongoose');

const aiReportSchema = mongoose.Schema({
    student: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    teacher: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true 
    },
    content: { 
        type: String, 
        required: true 
    },
    // Snapshot of stats at the time of report
    stats: {
        attendance: String,
        average: String
    },
    isSent: { 
        type: Boolean, 
        default: false 
    }
}, { timestamps: true });

module.exports = mongoose.model('AIReport', aiReportSchema);