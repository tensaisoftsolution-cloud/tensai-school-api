const mongoose = require("mongoose");

const scheduleSchema = mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    class: { type: String, required: true }, 
    dayOfWeek: { type: String, required: true }, 
    startTime: { type: String, required: true }, 
    endTime: { type: String, required: true },   
    subject: { type: String, required: true },
    
    // 🌟 PHYSICAL ROOM
    room: { type: String, required: true }, 
    
    // Teacher Link
    teacher: { type: String, required: true },   
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, 

    // 🌟 NEW: EXAM OVERRIDE FLAGS
    isExam: { type: Boolean, default: false },
    examDate: { type: String }, // Specific date this exam occurs (e.g., "2026-03-01")
    
    // EXCEPTIONS (For specific date changes/absences/devoirs)
    exceptions: [{
        date: { type: String }, 
        // 🌟 FIX: ADDED 'Devoir' TO THE ALLOWED DATABASE LIST!
        type: { type: String, enum: ['Cancelled', 'Replaced', 'Devoir'] }, 
        replacementTeacher: { type: String },
        note: String
    }]
  },
  { timestamps: true }
);

module.exports = mongoose.model("Schedule", scheduleSchema);