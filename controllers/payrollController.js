const User = require('../models/User');
const Payroll = require('../models/Payroll');
const StaffAttendance = require('../models/StaffAttendance');
const Schedule = require('../models/Schedule');
const Expense = require('../models/Expense'); 
const { createLog } = require('./logController'); 

// 🧮 HELPER: Centralized Algerian Tax Engine
const calculateTaxes = (base, allow, inc, bon, ded) => {
    let gross = (Number(base) || 0) + (Number(allow) || 0) + (Number(inc) || 0) + (Number(bon) || 0) - (Number(ded) || 0);
    if (gross < 0) gross = 0;
    
    const cnas = Math.round(gross * 0.09);
    const taxable = gross - cnas;
    
    let irg = 0;
    if (taxable > 20000 && taxable <= 40000) irg = (taxable - 20000) * 0.23;
    else if (taxable > 40000 && taxable <= 80000) irg = (20000 * 0.23) + ((taxable - 40000) * 0.27);
    else if (taxable > 80000 && taxable <= 160000) irg = (20000 * 0.23) + (40000 * 0.27) + ((taxable - 80000) * 0.30);
    else if (taxable > 160000 && taxable <= 320000) irg = (20000 * 0.23) + (40000 * 0.27) + (80000 * 0.30) + ((taxable - 160000) * 0.33);
    else if (taxable > 320000) irg = (20000 * 0.23) + (40000 * 0.27) + (80000 * 0.30) + (160000 * 0.33) + ((taxable - 320000) * 0.35);
    
    irg = Math.round(irg);
    return { gross, cnas, irg, net: gross - cnas - irg };
};

const getPayrollList = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const requestedMonth = req.query.month || new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' });

        const dateObj = new Date(requestedMonth);
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const monthPrefix = `${year}-${month}`; 

        const staffList = await User.find({ 
            schoolId: schoolId,
            role: { $in: ['teacher', 'secretary', 'accountant', 'stock_manager', 'guard', 'driver', 'worker'] },
            isActive: true
        }).select('name nameAr role baseSalary allowance deductionRate replacementRate monthlyIncentive');

        const existingRecords = await Payroll.find({ monthPeriod: requestedMonth });

        const unpaidAttendances = await StaffAttendance.find({
            schoolId,
            date: { $regex: `^${monthPrefix}` },
            status: 'Absent - Unpaid' 
        });

        const schedules = await Schedule.find({ schoolId });

        const fullPayroll = staffList.map(staff => {
            const record = existingRecords.find(r => r.staffId.toString() === staff._id.toString());
            
            let absenceCount = 0;
            let replacementCount = 0;
            let finalDeduction = 0;
            let finalBonus = 0; 

            if (staff.role === 'teacher') {
                schedules.forEach(sched => {
                    if (sched.teacherId?.toString() === staff._id.toString()) {
                        sched.exceptions.forEach(exc => {
                            if (exc.date.startsWith(monthPrefix) && (exc.type === 'Cancelled' || exc.type === 'Replaced')) {
                                absenceCount++;
                            }
                        });
                    }
                    sched.exceptions.forEach(exc => {
                        if (exc.date.startsWith(monthPrefix) && exc.type === 'Replaced' && 
                           (exc.replacementTeacher === staff.name || exc.replacementTeacher === staff._id.toString())) {
                            replacementCount++;
                        }
                    });
                });
                
                finalDeduction = absenceCount * (staff.deductionRate || 0);
                finalBonus = (replacementCount * (staff.replacementRate || 0));
            } else {
                absenceCount = unpaidAttendances.filter(a => a.staffId.toString() === staff._id.toString()).length;
                finalDeduction = absenceCount * (staff.deductionRate || 0);
            }

            if (record) {
                return {
                    id: staff._id, name: staff.name, role: staff.role,
                    baseSalary: record.baseSalary, 
                    allowance: record.allowance,                 
                    monthlyIncentive: record.monthlyIncentive,   
                    bonus: record.bonus, 
                    deduction: record.deduction,
                    cnas: record.cnas, irg: record.irg, gross: record.grossSalary, net: record.netSalary,
                    status: record.status, month: record.monthPeriod,
                    paymentMethod: record.paymentMethod,
                    paymentDate: record.paymentDate 
                };
            } else {
                const taxes = calculateTaxes(staff.baseSalary, staff.allowance, staff.monthlyIncentive, finalBonus, finalDeduction);
                return {
                    id: staff._id, name: staff.name, role: staff.role,
                    baseSalary: staff.baseSalary || 0, 
                    allowance: staff.allowance || 0,                  
                    monthlyIncentive: staff.monthlyIncentive || 0,    
                    bonus: finalBonus, 
                    deduction: finalDeduction,
                    cnas: taxes.cnas, irg: taxes.irg, gross: taxes.gross, net: taxes.net,
                    status: 'Pending', month: requestedMonth, paymentMethod: 'Cash'
                };
            }
        });

        res.status(200).json(fullPayroll);
    } catch (error) { res.status(500).json({ message: "Failed to load payroll data" }); }
};

const processPayment = async (req, res) => {
    try {
        const { staffId, staffName, role, baseSalary, allowance, monthlyIncentive, bonus, deduction, monthPeriod, paymentMethod, paymentDate } = req.body; 
        const actualPaymentDate = paymentDate ? new Date(paymentDate) : Date.now();

        // Calculate taxes so findOneAndUpdate doesn't crash from the bypassed hook
        const taxes = calculateTaxes(baseSalary, allowance, monthlyIncentive, bonus, deduction);

        const payslip = await Payroll.findOneAndUpdate(
            { staffId, monthPeriod },
            {
                staffName, role,
                baseSalary: Number(baseSalary),
                allowance: Number(allowance || 0),
                monthlyIncentive: Number(monthlyIncentive || 0),
                bonus: Number(bonus || 0),
                deduction: Number(deduction || 0),
                
                // INJECT CALCULATED TAXES
                grossSalary: taxes.gross,
                cnas: taxes.cnas,
                irg: taxes.irg,
                netSalary: taxes.net,

                paymentMethod: paymentMethod || 'Cash',
                status: 'Paid',
                paymentDate: actualPaymentDate, 
                processedBy: req.user._id
            },
            { new: true, upsert: true } 
        );

        // Wipe incentive
        await User.findByIdAndUpdate(staffId, { monthlyIncentive: 0 });

        // MASTER EXPENSE CONSOLIDATOR
        const allPaidThisMonth = await Payroll.find({ monthPeriod, status: 'Paid' });
        
        // 🌟 THE FIX: Fallback calculation for older database records that don't have netSalary saved
        const totalMonthlyPayroll = allPaidThisMonth.reduce((sum, p) => {
            const oldFallbackNet = (Number(p.baseSalary) || 0) + (Number(p.allowance) || 0) + (Number(p.monthlyIncentive) || 0) + (Number(p.bonus) || 0) - (Number(p.deduction) || 0);
            return sum + (Number(p.netSalary) || oldFallbackNet);
        }, 0);

        await Expense.findOneAndUpdate(
            { title: `Staff Payroll - ${monthPeriod}`, category: 'Payroll' },
            {
                amount: totalMonthlyPayroll,
                date: actualPaymentDate,
                paymentMethod: 'Auto-Transfer',
                notes: `Automated aggregated payroll for ${monthPeriod}. Total staff paid: ${allPaidThisMonth.length}`,
                recordedBy: req.user._id,
            },
            { upsert: true, new: true } 
        );

        // CREATE SECURE LOG 
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        await createLog(schoolId, req.user.name, req.user.role, 'Payroll Paid', `Paid ${payslip.netSalary} DA to ${staffName} for ${monthPeriod} via ${paymentMethod}`);

        res.status(200).json({ message: "Payment processed successfully", payslip });
    } catch (error) { 
        console.error(error);
        res.status(500).json({ message: "Failed to process payment" }); 
    }
};

module.exports = { getPayrollList, processPayment };