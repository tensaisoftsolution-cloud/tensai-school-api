const mongoose = require('mongoose');

const elementSchema = new mongoose.Schema({
    id: { type: String, required: true },
    type: { type: String, enum: ['text', 'variable', 'image', 'list', 'html'], required: true },
    content: { type: String, default: '' }, 
    field: { type: String, default: '' }, 
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    
    // 🌟 FIXED: Changed from Number to Mixed so it accepts both '150' and 'auto'
    width: { type: mongoose.Schema.Types.Mixed, default: 'auto' }, 
    height: { type: mongoose.Schema.Types.Mixed, default: 'auto' }, 
    
    fontSize: { type: Number, default: 14 },
    fontWeight: { type: String, default: 'normal' },
    color: { type: String, default: '#000000' },
    filters: {
        targetClass: { type: String, default: 'all' },
        condition: { type: String, default: 'all' },
        term: { type: String, default: '1' }
    }
});

const documentTemplateSchema = new mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    purpose: { type: String, enum: ['certificate', 'convocation', 'report', 'general'], default: 'general' },
    isFavorite: { type: Boolean, default: false },
    backgroundUrl: { type: String, default: null },
    bgOpacity: { type: Number, default: 1 }, 
    elements: [elementSchema] 
}, { timestamps: true });

module.exports = mongoose.model('DocumentTemplate', documentTemplateSchema);