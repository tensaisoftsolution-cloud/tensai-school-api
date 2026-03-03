const mongoose = require('mongoose');

const payrollSchema = mongoose.Schema({
  staffId: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'User', 
      required: true 
  },
  staffName: { type: String, required: true },
  role: { type: String, required: true },
  
  monthPeriod: { type: String, required: true }, 

  // 💰 INCOME
  baseSalary: { type: Number, required: true, default: 0 },
  allowance: { type: Number, default: 0 },
  monthlyIncentive: { type: Number, default: 0 },
  bonus: { type: Number, default: 0 }, 
  
  // 📉 DEDUCTIONS & TAXES
  deduction: { type: Number, default: 0 }, // Absence penalties
  grossSalary: { type: Number, default: 0 },
  cnas: { type: Number, default: 0 }, // 9% Social Security
  irg: { type: Number, default: 0 },  // Progressive Income Tax
  
  netSalary: { type: Number, required: true },

  status: {
      type: String,
      enum: ['Pending', 'Paid'],
      default: 'Pending'
  },

  paymentDate: { type: Date },
  paymentMethod: { type: String, default: 'Cash' }, 
  
  processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
  }
}, {
  timestamps: true
});

// 🌟 SMART TAX ENGINE: Auto-calculates Algerian Gov Taxes before saving
payrollSchema.pre('save', function(next) {
    let gross = this.baseSalary + (this.allowance || 0) + (this.monthlyIncentive || 0) + (this.bonus || 0) - (this.deduction || 0);
    if (gross < 0) gross = 0;
    this.grossSalary = gross;

    // 1. CNAS (9%)
    this.cnas = Math.round(gross * 0.09);
    
    // 2. IRG (Progressive Tax on remaining amount)
    const taxable = gross - this.cnas;
    let tax = 0;
    
    if (taxable > 20000 && taxable <= 40000) tax = (taxable - 20000) * 0.23;
    else if (taxable > 40000 && taxable <= 80000) tax = (20000 * 0.23) + ((taxable - 40000) * 0.27);
    else if (taxable > 80000 && taxable <= 160000) tax = (20000 * 0.23) + (40000 * 0.27) + ((taxable - 80000) * 0.30);
    else if (taxable > 160000 && taxable <= 320000) tax = (20000 * 0.23) + (40000 * 0.27) + (80000 * 0.30) + ((taxable - 160000) * 0.33);
    else if (taxable > 320000) tax = (20000 * 0.23) + (40000 * 0.27) + (80000 * 0.30) + (160000 * 0.33) + ((taxable - 320000) * 0.35);

    this.irg = Math.round(tax);
    this.netSalary = this.grossSalary - this.cnas - this.irg;
    
    next();
});

module.exports = mongoose.model('Payroll', payrollSchema);