const mongoose = require('mongoose');

const feeSchema = mongoose.Schema({
  // 🧑‍🎓 THE STUDENT
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  studentName: { type: String, required: true },
  studentClass: { type: String, required: true }, // e.g., "4A", "Nursery"

  // 💰 THE MONEY
  feeType: {
    type: String,
    enum: ['Tuition', 'Transport', 'Library', 'Registration', 'Other'],
    default: 'Tuition'
  },
  title: { 
    type: String, 
    required: true 
    // e.g., "September 2026 Tuition" or "Annual Bus Fee"
  },
  totalAmount: { 
    type: Number, 
    required: true 
  },
  paidAmount: { 
    type: Number, 
    default: 0 
  },

  // 🚥 THE STATUS
  status: {
    type: String,
    enum: ['Pending', 'Partial', 'Paid', 'Overdue'],
    default: 'Pending'
  },

  // 📅 THE DATES
  dueDate: { 
    type: Date, 
    required: true 
  },
  paymentDate: { 
    type: Date // Only filled when they actually pay
  },

  // 👨‍💼 THE ACCOUNTANT (Who collected the money?)
  collectedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  paymentMethod: {
    type: String,
    enum: ['Cash', 'Bank Transfer', 'Credit Card', 'Check', 'Unpaid'],
    default: 'Unpaid'
  }

}, {
  timestamps: true
});

// 🌟 SMART TRIGGER: Automatically update status before saving!
feeSchema.pre('save', function(next) {
    // If they paid everything
    if (this.paidAmount >= this.totalAmount) {
        this.status = 'Paid';
        if (!this.paymentDate) this.paymentDate = new Date();
    } 
    // If they paid something, but not all of it
    else if (this.paidAmount > 0 && this.paidAmount < this.totalAmount) {
        this.status = 'Partial';
    }
    // If they paid nothing and the due date has passed
    else if (this.paidAmount === 0 && this.dueDate < new Date()) {
        this.status = 'Overdue';
    }
    // If they paid nothing but it's not due yet
    else if (this.paidAmount === 0) {
        this.status = 'Pending';
    }
    
    next();
});

module.exports = mongoose.model('Fee', feeSchema);