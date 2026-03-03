const mongoose = require('mongoose');

const reportSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipientRole: { type: String, required: true }, // e.g., 'director', 'accountant'
  message: { type: String, required: true },
  type: { type: String, default: 'report' }, // 'report', 'alert', 'request'
  status: { type: String, default: 'unread' },
}, { timestamps: true });

module.exports = mongoose.model('Report', reportSchema);