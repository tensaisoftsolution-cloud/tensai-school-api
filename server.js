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
const profileRoutes = require('./routes/profileRoutes');
const transportRoutes = require('./routes/transportRoutes');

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

// 🌟 THE SOCKET MEMORY CACHE
// This remembers the last known location of every bus!
const liveBusLocations = {};

io.on("connection", (socket) => {
    console.log("User connected to socket:", socket.id);

    // 1. THE LATE JOINER FIX: Parent asks for the current map state
    socket.on("request_initial_buses", ({ schoolId }) => {
        if (liveBusLocations[schoolId]) {
            // Send every active bus for this school immediately to the user
            Object.values(liveBusLocations[schoolId]).forEach(busData => {
                socket.emit(`bus_location_${schoolId}`, busData);
            });
        }
    });

    // 2. DRIVER SENDS PING
    socket.on("driver_location_update", (data) => {
        // Save it to the server's memory
        if (!liveBusLocations[data.schoolId]) liveBusLocations[data.schoolId] = {};
        liveBusLocations[data.schoolId][data.routeId] = data;

        // Broadcast to parents
        io.emit(`bus_location_${data.schoolId}`, data);
    });

    // 3. DRIVER ENDS TRIP
    socket.on("driver_trip_ended", (data) => {
        // Delete this specific bus from the server's memory
        if (liveBusLocations[data.schoolId] && data.routeId) {
            delete liveBusLocations[data.schoolId][data.routeId];
        }
        io.emit(`bus_ended_${data.schoolId}`, data);
    });

    socket.on("disconnect", () => {
        console.log("User disconnected:", socket.id);
    });

    // 4. Student is approaching the bus stop - send push notification to parent

socket.on("student_approaching", async (data) => {
    try {
        const { schoolId, studentId, distance, eta } = data;
        
        // 1. Find the student and their parent's email
        const User = require('./models/User'); // Adjust path if needed
        const student = await User.findById(studentId);
        
        if (student && student.parentEmail) {
            // 2. Find the parent to get their FCM Token
            const parent = await User.findOne({ email: student.parentEmail });
            
            if (parent && parent.fcmToken) {
                const messageTitle = "Bus Approaching! 🚌";
                const messageBody = `The bus is approximately ${eta} minutes away from ${student.name}'s stop.`;
                
                // 3. 🌟 SEND THE ACTUAL FIREBASE PUSH NOTIFICATION
                // (Make sure you have firebase-admin initialized in your backend)
                const admin = require('firebase-admin');
                await admin.messaging().send({
                    token: parent.fcmToken,
                    notification: {
                        title: messageTitle,
                        body: messageBody
                    },
                    android: {
                        notification: {
                            channelId: 'chat_notifications_v2', // Matches your Capacitor channel!
                            sound: 'default'
                        }
                    }
                });

                // 4. Save to Database for the in-app bell icon
                const Notification = require('./models/Notification');
                await Notification.create({
                    title: messageTitle,
                    message: messageBody,
                    targetAudience: "specific",
                    targetEmail: parent.email,
                    schoolId: schoolId,
                    type: "alert"
                });
            }
        }
    } catch (error) {
        console.error("Failed to process approaching push notification:", error);
    }
   });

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
app.use('/api/profile', profileRoutes);
app.use('/api/transport', require('./routes/transportRoutes'));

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