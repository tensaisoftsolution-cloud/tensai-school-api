const FinancialReport = require('../models/FinancialReport');
const Expense = require('../models/Expense');
const Payroll = require('../models/Payroll');
const User = require('../models/User'); 

// @desc    Generate or Fetch Monthly/Yearly Archive Report
// @route   GET /api/reports/archive
const getMonthlyArchive = async (req, res) => {
    try {
        const { month, year } = req.query;
        
        let startDate, endDate;
        let periodName;
        let payrollQuery;

        // 🌟 IF YEARLY REPORT
        if (year) {
            periodName = `Year ${year}`;
            payrollQuery = { monthPeriod: { $regex: year }, status: 'Paid' }; 
            
            // Set boundaries for the entire year
            startDate = new Date(year, 0, 1);
            endDate = new Date(Number(year) + 1, 0, 1);
        } 
        // 🌟 IF MONTHLY REPORT
        else {
            const requestedMonth = month || new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' });
            periodName = requestedMonth;
            payrollQuery = { monthPeriod: requestedMonth, status: 'Paid' };
            
            // Extract month and year accurately for Date boundaries
            const dateObj = new Date(requestedMonth);
            const y = dateObj.getFullYear();
            const m = dateObj.getMonth(); 
            
            // Set boundaries for this specific month
            startDate = new Date(y, m, 1);
            endDate = new Date(y, m + 1, 1);
        }

        // 1. Calculate Total Income
        const students = await User.find({ role: 'student' }).select('paymentDetails');
        const totalIncome = students.reduce((sum, student) => sum + (student.paymentDetails?.amountPaid || 0), 0);

        // 2. Calculate Total Expenses (🌟 FIXED: Safe Date Range Query)
        const expenses = await Expense.find({ 
            date: { $gte: startDate, $lt: endDate } 
        });
        const totalExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);

        // 3. Calculate CNAS and IRG
        const payrolls = await Payroll.find(payrollQuery);
        let totalCnas = 0;
        let totalIrg = 0;
        let totalGrossPayroll = 0;

        payrolls.forEach(p => {
            totalCnas += (p.cnas || 0);
            totalIrg += (p.irg || 0);
            totalGrossPayroll += (p.grossSalary || 0);
        });

        // 4. Calculate Net Profit
        const netProfit = totalIncome - totalExpenses - totalCnas - totalIrg;

        // 5. Save or Update the Archive Model
        const report = await FinancialReport.findOneAndUpdate(
            { monthPeriod: periodName },
            {
                totalIncome,
                totalExpenses,
                totalGrossPayroll,
                totalCnas,
                totalIrg,
                netProfit,
                generatedBy: req.user._id,
                generatedByName: req.user.name
            },
            { new: true, upsert: true }
        );

        res.status(200).json({ 
            report, 
            expensesList: expenses, 
            payrollsList: payrolls 
        });

    } catch (error) {
        console.error("Archive Report Error:", error);
        res.status(500).json({ message: "Failed to generate archive report" });
    }
};

module.exports = { getMonthlyArchive };