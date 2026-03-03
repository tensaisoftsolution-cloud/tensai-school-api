const mongoose = require('mongoose');

const restockRequestSchema = mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    // The Stock Manager who is asking for money
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, 
    requesterName: { type: String },

    // What do they need to buy? (e.g., "100x Math Books, 50x Small Uniforms")
    itemsNeeded: { type: String, required: true }, 
    
    // How much money do they need from the school budget?
    estimatedCost: { type: Number, required: true },
    
    // Accountant's decision
    status: { 
        type: String, 
        enum: ['Pending', 'Approved', 'Rejected'], 
        default: 'Pending' 
    },
    
    accountantNotes: { type: String }, // e.g., "Approved, get the cash from the safe"
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // The Accountant
    processedAt: { type: Date }

}, { timestamps: true });

module.exports = mongoose.model('RestockRequest', restockRequestSchema);