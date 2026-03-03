const mongoose = require("mongoose");

const logSchema = mongoose.Schema({
  schoolId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  // 👇 FIX: Use 'actorName' and 'actorRole' to match the Controller & Frontend
  actorName: { type: String, required: true }, 
  actorRole: { type: String, required: true }, 
  
  action: { type: String, required: true },   
  details: { type: String },                   
  ip: { type: String },                        
}, {
  timestamps: true 
});

module.exports = mongoose.model('Log', logSchema);