const mongoose = require("mongoose");

const attendanceSchema = mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true },
    class: { type: String, required: true },
    date: { type: String, required: true },
    
    // 🌟 NEW: THE HOURLY UPGRADE
    timeSlot: { type: String, required: true }, // e.g. "08:00 - 09:00"
    subject: { type: String, default: "General" }, // e.g. "Mathematics"

    status: { type: String, enum: ["Present", "Absent", "Late", "Excused"], default: "Present" },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    note: { type: String },
  },
  { timestamps: true }
);

// 🌟 CRITICAL FIX: The index now requires the timeSlot to be unique, meaning a student can have multiple records a day, as long as the hour is different!
attendanceSchema.index({ student: 1, date: 1, timeSlot: 1 }, { unique: true });

module.exports = mongoose.model("Attendance", attendanceSchema);