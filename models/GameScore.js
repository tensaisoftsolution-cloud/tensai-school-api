const mongoose = require('mongoose');

const gameScoreSchema = mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  studentName: { type: String, required: true },
  studentClass: { type: String, required: true },
  
  gameType: { type: String, required: true }, 
  score: { type: Number, required: true },
  totalQuestions: { type: Number, required: true },
  
  // 🌟 NEW: ADVANCED ANALYTICS VARIABLES 🌟
  language: { type: String, default: 'en' }, 
  difficultyLevel: { type: Number, default: 1 }, 
  attempts: { type: Number, default: 1 }, 
  isFirstTry: { type: Boolean, default: true }, 
  timeSpentSeconds: { type: Number, default: 0 }, 
  
  weaknesses: [{ type: String }] 

}, { timestamps: true });

module.exports = mongoose.model('GameScore', gameScoreSchema);