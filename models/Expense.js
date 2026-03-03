const mongoose = require('mongoose');

const expenseSchema = mongoose.Schema({
  title: { 
    type: String, 
    required: true // e.g., "January Electricity Bill" or "New Desks for Class 4A"
  },
  category: {
    type: String,
    enum: ['Utilities', 'Maintenance', 'Supplies', 'Equipment', 'Events', 'Other'],
    required: true
  },
  amount: { 
    type: Number, 
    required: true 
  },
  date: { 
    type: Date, 
    required: true,
    default: Date.now
  },
  recordedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User', // The accountant who recorded it
    required: true
  },
  recordedByName: { 
    type: String 
  },
  paymentMethod: {
    type: String,
    enum: ['Cash', 'Bank Transfer', 'Credit Card', 'Check'],
    default: 'Cash'
  },
  receiptUrl: { 
    type: String // To store a picture/PDF of the actual receipt!
  },
  notes: { 
    type: String 
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Expense', expenseSchema);