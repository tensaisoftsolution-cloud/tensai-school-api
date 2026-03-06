const dotenv = require("dotenv");
dotenv.config();

// socket.io imports
const http = require('http');
const { Server } = require('socket.io');

const express = require("express");
const cors = require("cors");
const path = require('path');
const serveIndex = require('serve-index');
const connectDB = require("./config/db"); 
const { notFound, errorHandler } = require("./middleware/errorMiddleware"); 

// Import Routes
const userRoutes = require('./routes/userRoutes');
const staffRoutes = require("./routes/staffRoutes");
const authRoutes = require("./routes/authRoutes"); 
const schoolRoutes = require("./routes/schoolRoutes"); 
const studentRoutes = require("./routes/studentRoutes");
const logRoutes = require("./routes/logRoutes");
const settingsRoutes = require("./routes/settingsRoutes"); 
const statsRoutes = require('./routes/statsRoutes');
const reportRoutes = require('./routes/reportRoutes');
const secretarySettingsRoutes = require('./routes/secretarySettingsRoutes');
const academicRoutes = require('./routes/academicRoutes'); 
const markRoutes = require('./routes/markRoutes');
const bulletinRoutes = require('./routes/bulletinRoutes'); 
const activityRoutes = require('./routes/activityRoutes');
const clubRoutes = require('./routes/clubRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const homeworkRoutes = require('./routes/homeworkRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const scheduleRoutes = require('./routes/scheduleRoutes');
const chatRoutes = require('./routes/chatRoutes');
const parentRoutes = require('./routes/parentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const aiReportRoutes = require('./routes/aiReportRoutes');
const gameRoutes = require('./routes/gameRoutes');
const expenseRoutes = require('./routes/expenseRoutes'); 
const payrollRoutes = require('./routes/payrollRoutes'); 
const staffAttendanceRoutes = require('./routes/staffAttendanceRoutes'); 
const reportFinancialRoutes = require('./routes/reportFinancialRoutes');
const walletRoutes = require('./routes/walletRoutes');
const storeRoutes = require('./routes/storeRoutes');
const securityRoutes = require('./routes/securityRoutes');
const templateRoutes = require('./routes/templateRoutes');
const saasSettingsRoutes = require('./routes/saasSettingsRoutes');
const emergencyRoutes = require('./routes/emergencyRoutes');
const saasUpgradeRoutes = require('./routes/saasUpgradeRoutes');

// 🛡️ THE GLOBAL TITANIUM INTERCEPTOR 🛡️
// This destroys every translation ghost in the entire app before it reaches React!
const deepFlatten = (data) => {
    if (data === null || data === undefined) return data;
    let current = data;
    while (typeof current === 'string' && current.startsWith('{')) {
        try { current = JSON.parse(current); } catch(e) { break; }
    }
    if (Array.isArray(current)) return current.map(item => deepFlatten(item));
    if (typeof current === 'object') {
        if ('ar' in current || 'fr' in current || 'en' in current) {
            let val = current.en || current.fr || current.ar || "";
            return deepFlatten(val); 
        }
        let cleanObj = {};
        for (let key in current) cleanObj[key] = deepFlatten(current[key]);
        return cleanObj;
    }
    return current;
};


// -------------------------------------------------

// Your routes should be down here!
// app.use('/api/auth', authRoutes);
// etc...
// Connect to Database
connectDB();

const app = express();
const server = http.createServer(app);

// 🌟 FIXED CORS: The '*' allows your React frontend to connect regardless of its port
const io = new Server(server, {
    cors: {
        origin: "*", 
        methods: ["GET", "POST"]
    }
});

app.set('io', io);

io.on('connection', (socket) => {
    console.log(`🔌 A user connected to WebSockets: ${socket.id}`);
});

// Middleware
app.use(cors({
    origin: ['http://localhost:5173', 'https://tensai-school.com', 'https://www.tensai-school.com', 'capacitor://localhost', 'http://localhost'],
    credentials: true
}));
app.use(express.json({ limit: "50mb" })); 
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// 📂 SERVE FILES & ARCHIVES
app.use('/uploads', 
    express.static(path.join(__dirname, 'uploads')), 
    serveIndex(path.join(__dirname, 'uploads'), { icons: true })
);
// 🌟 THE UPLOAD FIX: Catch frontend API requests and route them to the uploads folder
app.use('/api/uploads', 
    express.static(path.join(__dirname, 'uploads')), 
    serveIndex(path.join(__dirname, 'uploads'), { icons: true })
);

app.use('/archives', 
    express.static(path.join(__dirname, 'archives')), 
    serveIndex(path.join(__dirname, 'archives'), { icons: true })
);

// 🛡️ THE BILINGUAL TITANIUM INTERCEPTOR 🛡️
app.use((req, res, next) => {
    // 1. Guess what language the React frontend is asking for!
    // It checks 'x-language' custom header, or standard 'accept-language', and defaults to 'en'
    // Change the 'en' at the very end of this line to 'ar'
   // It will now listen to React, but fallback to English if React forgets to tell it!
    const langHeader = req.headers['x-language'] || req.headers['accept-language'] || 'en';
    const reqLang = langHeader.slice(0, 2).toLowerCase(); // extracts 'en', 'fr', or 'ar'

    // 2. The Scanner now knows which language to look for!
    const deepFlatten = (data, lang) => {
        if (data === null || data === undefined) return data;
        let current = data;
        
        while (typeof current === 'string' && current.startsWith('{')) {
            try { current = JSON.parse(current); } catch(e) { break; }
        }
        
        if (Array.isArray(current)) return current.map(item => deepFlatten(item, lang));
        
        if (typeof current === 'object') {
            if ('ar' in current || 'fr' in current || 'en' in current) {
                // 🌟 MAGIC: Try the requested language FIRST. If missing, fallback to English!
                let val = current[lang] || current.en || current.fr || current.ar || "";
                return deepFlatten(val, lang); 
            }
            let cleanObj = {};
            for (let key in current) cleanObj[key] = deepFlatten(current[key], lang);
            return cleanObj;
        }
        return current;
    };

    const originalJson = res.json;
    res.json = function (data) {
        try {
            let safeData = JSON.parse(JSON.stringify(data.toObject ? data.toObject() : data));
            // 3. Pass the requested language to the scanner!
            const cleanData = deepFlatten(safeData, reqLang);
            return originalJson.call(this, cleanData);
        } catch (error) {
            return originalJson.call(this, data);
        }
    };
    next();
});
// -------------------------------------------------

// Mount Routes
app.use('/api/users', userRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/auth", authRoutes); 
app.use("/api/schools", schoolRoutes); 
app.use("/api/students", studentRoutes);
app.use("/api/logs", logRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/stats', statsRoutes);
app.use("/api/reports", reportRoutes);
app.use('/api/secretary-settings', secretarySettingsRoutes);
app.use('/api/academic', academicRoutes); 
app.use('/api/marks', markRoutes); 
app.use('/api/bulletins', bulletinRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/schedule', scheduleRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/parents', parentRoutes);
app.use('/api/attendance', attendanceRoutes); 
app.use('/api/ai-report', aiReportRoutes);
app.use('/api/student', require('./routes/studentDashRoutes'));
app.use('/api/games', require('./routes/gameRoutes'));
app.use('/api/expenses', require('./routes/expenseRoutes'));
app.use('/api/payroll', require('./routes/payrollRoutes'));
app.use('/api/staff-attendance', require('./routes/staffAttendanceRoutes'));
app.use('/api/reports', require('./routes/reportFinancialRoutes'));
app.use('/api/wallet', require('./routes/walletRoutes'));
app.use('/api/store', require('./routes/storeRoutes'));
app.use('/api/security', require('./routes/securityRoutes'));
app.use('/api/templates', require('./routes/templateRoutes'));
app.use('/api/auth/saas-settings', saasSettingsRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/saas-upgrade', saasUpgradeRoutes);

app.get("/", (req, res) => {
  res.send("API is running...");
});

// Error Handling
app.use(notFound);
app.use(errorHandler);

// 🌟 FIXED LISTEN: We only start the server once, right here at the very bottom!
const PORT = process.env.PORT || 5000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT} over Wi-Fi!`);
});