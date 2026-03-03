const Expense = require('../models/Expense');
const Payroll = require('../models/Payroll'); // 🌟 IMPORTED PAYROLL MODEL

// @desc    Get all expenses for the school (Now dynamically injects Payroll!)
// @route   GET /api/expenses
const getExpenses = async (req, res) => {
    try {
        // 1. Find all physical expenses and sort by newest first
        let expenses = await Expense.find().sort({ date: -1 });
        expenses = expenses.map(exp => exp.toObject ? exp.toObject() : exp);

        // 🌟 2. Fetch all Paid Salaries to generate Dynamic Payroll Expenses
        const paidPayrolls = await Payroll.find({ status: 'Paid' });

        // Group the paid salaries by month (e.g., "February 2026")
        const payrollSummary = {};
        paidPayrolls.forEach(p => {
            if (!payrollSummary[p.monthPeriod]) {
                payrollSummary[p.monthPeriod] = {
                    amount: 0,
                    date: p.paymentDate || p.createdAt || new Date(),
                };
            }
            // Calculate what was actually paid
            const netSalary = Number(p.baseSalary) + Number(p.bonus) - Number(p.deduction);
            payrollSummary[p.monthPeriod].amount += netSalary;
            
            // Keep the most recent payment date for the month's summary
            if (p.paymentDate && p.paymentDate > payrollSummary[p.monthPeriod].date) {
                payrollSummary[p.monthPeriod].date = p.paymentDate;
            }
        });

        // Create a virtual expense object for each month's total payroll
        const virtualPayrollExpenses = Object.keys(payrollSummary).map(month => ({
            _id: `payroll-${month.replace(/\s+/g, '-')}`, // Virtual ID so React doesn't complain
            title: `Staff Payroll - ${month}`,
            category: 'Payroll',
            amount: payrollSummary[month].amount,
            date: payrollSummary[month].date,
            paymentMethod: 'Auto-Transfer',
            notes: `Automated aggregated salaries for ${month}.`,
            receiptUrl: null
        }));

        // 3. Merge physical expenses with the virtual payrolls, and sort by newest date
        const combinedExpenses = [...expenses, ...virtualPayrollExpenses].sort((a, b) => new Date(b.date) - new Date(a.date));

        res.status(200).json(combinedExpenses);
    } catch (error) {
        console.error("Fetch Expenses Error:", error);
        res.status(500).json({ message: "Failed to load expenses" });
    }
};

// @desc    Record a new expense
// @route   POST /api/expenses
const recordExpense = async (req, res) => {
    try {
        const { title, category, amount, date, paymentMethod, notes } = req.body;

        // Create the expense object
        const newExpense = new Expense({
            title,
            category,
            amount: Number(amount),
            date: date || Date.now(),
            paymentMethod: paymentMethod || 'Cash',
            notes,
            recordedBy: req.user._id, // The accountant making the request
            recordedByName: req.user.name,
            receiptUrl: req.file ? req.file.path : null // Save the image path if uploaded
        });

        const savedExpense = await newExpense.save();
        res.status(201).json({ message: "Expense recorded successfully", expense: savedExpense });
    } catch (error) {
        console.error("Record Expense Error:", error);
        res.status(500).json({ message: "Failed to record expense" });
    }
};

// @desc    Delete an expense (Optional: if they made a mistake)
// @route   DELETE /api/expenses/:id
const deleteExpense = async (req, res) => {
    try {
        const expense = await Expense.findById(req.params.id);
        if (!expense) return res.status(404).json({ message: 'Expense not found' });

        await expense.deleteOne();
        res.status(200).json({ message: 'Expense deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete expense' });
    }
};

module.exports = { getExpenses, recordExpense, deleteExpense };