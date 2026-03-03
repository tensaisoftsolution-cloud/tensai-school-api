const User = require('../models/User');
const WalletTransaction = require('../models/WalletTransaction');
const Notification = require('../models/Notification'); 

// ==========================================
// 👨‍👩‍👧‍👦 PARENT FUNCTIONS
// ==========================================
const getWalletDetails = async (req, res) => {
    try {
        const parent = await User.findById(req.user._id).select('walletBalance storeDebt isDebtBlocked');
        const transactions = await WalletTransaction.find({ parentId: req.user._id }).sort({ createdAt: -1 });

        res.status(200).json({
            walletBalance: parent.walletBalance || 0,
            storeDebt: parent.storeDebt || 0,
            isDebtBlocked: parent.isDebtBlocked || false,
            transactions
        });
    } catch (error) { res.status(500).json({ message: "Failed to load wallet data" }); }
};

const requestTopUp = async (req, res) => {
    try {
        const { amount, method } = req.body;
        if (!amount || amount <= 0) return res.status(400).json({ message: "Invalid amount" });

        const parent = await User.findById(req.user._id);

        if (method === 'Pay Later' && parent.isDebtBlocked) {
            return res.status(403).json({ message: "Your 'Pay Later' privilege has been temporarily suspended by the administration." });
        }

        const type = method === 'Pay Later' ? 'TopUp_PayLater' : 'TopUp_Receipt';
        let receiptUrl = req.files && req.files.length > 0 ? req.files[0].path.replace(/\\/g, "/") : null;

        if (type === 'TopUp_Receipt' && !receiptUrl) {
            return res.status(400).json({ message: "A receipt image is required." });
        }

        const transaction = await WalletTransaction.create({
            schoolId: req.user.schoolId, parentId: req.user._id, parentName: req.user.name,
            type, amount: Number(amount), receiptUrl, status: 'Pending',
            notes: method === 'Pay Later' ? 'Requested Pay Later trust credit' : `Uploaded ${method} receipt`
        });

        const accountants = await User.find({ schoolId: req.user.schoolId, role: 'accountant' });
        for (const acc of accountants) {
            if (acc.email) {
                await Notification.create({
                    title: "💰 New Wallet Request",
                    message: `Parent ${req.user.name} requested a top-up of ${amount} DA via ${method}.`,
                    type: "alert", targetAudience: "specific", targetEmail: acc.email, sender: "System ERP"
                });
            }
        }

        res.status(201).json({ message: "Request submitted successfully", transaction });
    } catch (error) { res.status(500).json({ message: "Failed to submit request" }); }
};

const clearDebt = async (req, res) => {
    try {
        const { amount } = req.body;
        let receiptUrl = req.files && req.files.length > 0 ? req.files[0].path.replace(/\\/g, "/") : null;

        if (!receiptUrl) return res.status(400).json({ message: "A receipt image is required to clear debt." });

        const transaction = await WalletTransaction.create({
            schoolId: req.user.schoolId, parentId: req.user._id, parentName: req.user.name,
            type: 'Debt_Clearance', amount: Number(amount), receiptUrl, status: 'Pending',
            notes: `Uploaded receipt to clear store debt`
        });

        const accountants = await User.find({ schoolId: req.user.schoolId, role: 'accountant' });
        for (const acc of accountants) {
            if (acc.email) {
                await Notification.create({
                    title: "🧾 Debt Clearance Upload",
                    message: `Parent ${req.user.name} uploaded a receipt to clear ${amount} DA of debt.`,
                    type: "info", targetAudience: "specific", targetEmail: acc.email, sender: "System ERP"
                });
            }
        }

        res.status(201).json({ message: "Debt clearance receipt submitted for review.", transaction });
    } catch (error) { res.status(500).json({ message: "Server error" }); }
};

// ==========================================
// 💼 ACCOUNTANT FUNCTIONS
// ==========================================
const getAllTransactions = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        // 🌟 FIX: Added .populate so frontend can see if parent is blocked!
        const transactions = await WalletTransaction.find({ schoolId })
            .populate('parentId', 'isDebtBlocked') 
            .sort({ createdAt: -1 });
            
        res.status(200).json(transactions);
    } catch (error) { res.status(500).json({ message: "Failed to load transactions" }); }
};

const processTransaction = async (req, res) => {
    try {
        const { status } = req.body; 
        const transaction = await WalletTransaction.findById(req.params.id);
        
        if (!transaction) return res.status(404).json({ message: "Transaction not found" });
        if (transaction.status !== 'Pending') return res.status(400).json({ message: "Transaction already processed" });

        const parent = await User.findById(transaction.parentId);
        if (!parent) return res.status(404).json({ message: "Parent not found" });

        let notifyMessage = "";

        if (status === 'Approved') {
            if (transaction.type === 'TopUp_Receipt') {
                parent.walletBalance = (parent.walletBalance || 0) + transaction.amount;
                notifyMessage = `Your top-up of ${transaction.amount} DA was approved and added to your wallet!`;
            } else if (transaction.type === 'TopUp_PayLater') {
                parent.walletBalance = (parent.walletBalance || 0) + transaction.amount;
                parent.storeDebt = (parent.storeDebt || 0) + transaction.amount; 
                notifyMessage = `Your Pay Later request for ${transaction.amount} DA was approved.`;
            } else if (transaction.type === 'Debt_Clearance') {
                parent.storeDebt = Math.max(0, (parent.storeDebt || 0) - transaction.amount);
                notifyMessage = `Your debt clearance receipt of ${transaction.amount} DA was verified!`;
            }
        } 
        else if (status === 'Converted_To_Debt') {
            parent.walletBalance = (parent.walletBalance || 0) + transaction.amount;
            parent.storeDebt = (parent.storeDebt || 0) + transaction.amount;
            notifyMessage = `Your receipt for ${transaction.amount} DA is pending bank clearance. The amount has been added to your wallet as temporary debt so your child can buy items immediately.`;
        } 
        else if (status === 'Rejected') {
            notifyMessage = `Your request for ${transaction.amount} DA was rejected. Please contact the administration.`;
        }

        await parent.save();

        transaction.status = status;
        transaction.processedBy = req.user._id;
        transaction.processedAt = Date.now();
        await transaction.save();

        if (parent.email) {
            await Notification.create({
                title: "💳 Wallet Update",
                message: notifyMessage,
                type: status === 'Rejected' ? "warning" : "info",
                targetAudience: "specific", targetEmail: parent.email, sender: "Accountant"
            });
        }

        res.status(200).json({ message: `Transaction ${status}`, transaction });
    } catch (error) { res.status(500).json({ message: "Failed to process transaction" }); }
};

const toggleDebtBlock = async (req, res) => {
    try {
        const parent = await User.findById(req.params.parentId);
        if (!parent) return res.status(404).json({ message: "Parent not found" });

        parent.isDebtBlocked = !parent.isDebtBlocked;
        await parent.save();

        res.json({ message: `Parent debt status successfully updated to: ${parent.isDebtBlocked ? 'Suspended' : 'Active'}` });
    } catch (error) { res.status(500).json({ message: "Server error" }); }
};

module.exports = { getWalletDetails, requestTopUp, clearDebt, getAllTransactions, processTransaction, toggleDebtBlock };