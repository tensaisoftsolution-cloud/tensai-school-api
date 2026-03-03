const mongoose = require("mongoose");

const notificationSchema = mongoose.Schema(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ["info", "warning", "alert", "report", "appointment"], default: "info" },
    
    // 👇 UPDATE THIS LINE: Add "specific" to the allowed list
    targetAudience: { type: String, enum: ["all", "directors", "teachers", "specific", "secretarys"], default: "all" },
    
    // 👇 ADD THIS LINE: To store the specific email
    targetEmail: { type: String }, 

    sender: { type: String, default: "Super Admin" },
    isReadBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Notification", notificationSchema);