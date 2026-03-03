const mongoose = require('mongoose');

const storeOrderSchema = mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    parentName: { type: String },
    
    // Optional: Which student is this for? (Helps Stock Manager know who to give it to)
    studentName: { type: String }, 
    studentClass: { type: String },

    // The Cart
    items: [{
        itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoreItem' },
        name: String,
        quantity: { type: Number, required: true },
        priceAtPurchase: { type: Number, required: true } // Locks the price in case it changes later!
    }],
    
    totalAmount: { type: Number, required: true },
    
    // 📦 Stock Manager Delivery Status
    status: {
        type: String,
        enum: ['Pending Fulfillment', 'Delivered', 'Cancelled'],
        default: 'Pending Fulfillment'
    },
    
    // Who handed the item to the kid?
    deliveredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deliveredAt: { type: Date }

}, { timestamps: true });

module.exports = mongoose.model('StoreOrder', storeOrderSchema);