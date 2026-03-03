const mongoose = require('mongoose');

const walletTransactionSchema = mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    parentName: { type: String, required: true },
    
    // 🌟 VIP LIST UPDATED: Added 'Debt_Clearance'
    type: { 
        type: String, 
        enum: ['TopUp_Receipt', 'TopUp_PayLater', 'Purchase_Deduction', 'Debt_Clearance'], 
        required: true 
    },
    
    amount: { type: Number, required: true },
    receiptUrl: { type: String }, 
    
    // 🌟 VIP LIST UPDATED: Added 'Converted_To_Debt'
    status: { 
        type: String, 
        enum: ['Pending', 'Approved', 'Rejected', 'Completed', 'Converted_To_Debt'], 
        default: 'Pending' 
    },
    
    notes: { type: String },
    
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    processedAt: { type: Date }

}, { timestamps: true });

module.exports = mongoose.model('WalletTransaction', walletTransactionSchema);