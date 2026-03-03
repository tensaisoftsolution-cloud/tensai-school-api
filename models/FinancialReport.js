const mongoose = require('mongoose');

const financialReportSchema = mongoose.Schema({
  monthPeriod: { type: String, required: true, unique: true }, // e.g., "February 2026"
  
  // 💰 INCOME
  totalIncome: { type: Number, default: 0 },
  
  // 📉 EXPENSES & PAYROLL
  totalExpenses: { type: Number, default: 0 }, // Includes physical expenses + net payroll
  totalGrossPayroll: { type: Number, default: 0 },
  
  // 🏛️ GOVERNMENT TAXES (The generated bills)
  totalCnas: { type: Number, default: 0 }, // Total 9% Social Security to pay
  totalIrg: { type: Number, default: 0 },  // Total Income Tax to pay
  
  // 🏦 PROFIT
  netProfit: { type: Number, default: 0 },

  generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  generatedByName: { type: String },

}, { timestamps: true });

module.exports = mongoose.model('FinancialReport', financialReportSchema);