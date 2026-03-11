const mongoose = require('mongoose');

const transportSchema = mongoose.Schema({
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    // 🚌 BUS DETAILS
    routeName: { type: String, required: true }, // e.g., "Route A - North City"
    busPlate: { type: String, required: true },
    capacity: { type: Number, default: 30 },
    
    // 👨‍✈️ THE DRIVER
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    // 🎒 THE PASSENGERS (Students assigned to this bus)
    students: [{ 
        studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        pickupOrder: { type: Number, default: 0 }, // Sorts the list for the driver
        isBoarded: { type: Boolean, default: false }, // 🌟 NEW: Check-in status!
        boardedAt: { type: Date }                     // 🌟 NEW: Exact time they boarded
    }],
    
    // 📍 REAL-TIME TRACKING ENGINE
    status: { type: String, enum: ['idle', 'in_transit', 'completed', 'maintenance'], default: 'idle' },
    currentLocation: { 
        lat: { type: Number }, 
        lng: { type: Number },
        speed: { type: Number } // Optional: track how fast they are driving!
    },
    lastUpdated: { type: Date }
    
}, { timestamps: true });

module.exports = mongoose.model('Transport', transportSchema);