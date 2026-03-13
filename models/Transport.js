const mongoose = require('mongoose');

const transportSchema = mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    // 🚌 BUS DETAILS
    routeName: { type: String, required: true }, 
    busPlate: { type: String, required: true },
    capacity: { type: Number, default: 30 },
    
    // 👨‍✈️ THE DRIVER
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    // 🎒 THE PASSENGERS
    students: [{ 
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        pickupOrder: { type: Number, default: 0 }, 
        isBoarded: { type: Boolean, default: false }, 
        boardedAt: { type: Date }                     
    }],
    
    // 📍 REAL-TIME TRACKING ENGINE
    status: { type: String, enum: ['idle', 'in_transit', 'completed', 'maintenance'], default: 'idle' },
    
    // 🌟 NEW: MORNING VS AFTERNOON
    tripDirection: { type: String, enum: ['to_school', 'to_home'], default: 'to_home' },

    currentLocation: { 
        lat: { type: Number }, 
        lng: { type: Number },
        speed: { type: Number } 
    },
    lastUpdated: { type: Date },

    // 🌟 THE ROUTE ENGINE PINS
    tripStartLocation: { lat: { type: Number }, lng: { type: Number } },
    tripEndLocation: { lat: { type: Number }, lng: { type: Number } },
    tripTotalDistance: { type: Number } 
    
}, { timestamps: true });

module.exports = mongoose.model('Transport', transportSchema);