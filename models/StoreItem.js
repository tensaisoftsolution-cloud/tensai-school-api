const mongoose = require('mongoose');

const storeItemSchema = mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    name: { type: String, required: true },
    nameAr: { type: String },
    nameFr: { type: String },
    
    category: { 
        type: String, 
        enum: ['Books', 'Uniforms', 'Supplies', 'Other'], 
        required: true 
    },
    
    price: { type: Number, required: true }, // Selling Price
    buyingPrice: { type: Number, default: 0 }, // Cost Price
    
    // 🌟 THE MATH LOCKS: Prevents profit bugs during restocking
    stock: { type: Number, required: true, default: 0 }, 
    initialStock: { type: Number, default: 0 }, 
    
    // Supplier Billing Data
    billNumber: { type: String },
    totalWithoutTva: { type: Number, default: 0 },
    totalWithTva: { type: Number, default: 0 },
    
    image: { type: String }, 
    billPdfUrl: { type: String },
    
    isActive: { type: Boolean, default: true }

}, { timestamps: true });

module.exports = mongoose.model('StoreItem', storeItemSchema);