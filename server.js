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

// 🌟 HELPER FUNCTION: Sends to both Parent AND Student using the Siren Channel!
    const sendBusPushNotification = async (studentId, schoolId, title, body) => {
        try {
            const User = require('./models/User');
            const Notification = require('./models/Notification');
            const admin = require('firebase-admin');

            const student = await User.findById(studentId);
            if (!student) return;

            const tokensToAlert = [];

            // 1. Get Student's Token
            if (student.fcmToken) tokensToAlert.push({ token: student.fcmToken, email: student.email });

            // 2. Get Parent's Token
            if (student.parentEmail) {
                const parent = await User.findOne({ email: student.parentEmail });
                if (parent && parent.fcmToken) tokensToAlert.push({ token: parent.fcmToken, email: parent.email });
            }

            // 3. Blast the notification to everyone on the EMERGENCY channel!
            for (const target of tokensToAlert) {
                await admin.messaging().send({
                    token: target.token,
                    notification: { title, body },
                    android: {
                        notification: {
                            channelId: 'emergency_alerts', // 🚨 TRIGGERS THE SIREN!
                            sound: 'siren.mp3'
                        }
                    }
                });

                await Notification.create({
                    title, message: body, targetAudience: "specific", targetEmail: target.email, schoolId, type: "alert"
                });
            }
        } catch (error) { console.error("Push Notification Error:", error); }
    };

    // 🚨 1. THE APPROACHING EVENT
    socket.on("student_approaching", async (data) => {
        // 💻 1. Emit to PC Sockets instantly
        io.emit("student_approaching", data); 

        try {
            const User = require('./models/User');
            const Notification = require('./models/Notification');
            const admin = require('firebase-admin'); // 🌟 THE NATIVE PUSH ENGINE IS BACK

            const student = await User.findById(data.studentId);
            if (!student) return;

            const title = data.tripDirection === 'to_school' ? "🚌 Pickup Arriving!" : "🚌 Drop-off Arriving!";
            const body = `${student.name}'s bus is approximately ${data.eta} minutes away!`;

            // 🔔 2. Save to In-App Bell Menu
            await Notification.create({ title, message: body, targetAudience: "specific", targetEmail: student.email, schoolId: data.schoolId, type: "alert" });
            if (student.parentEmail) {
                await Notification.create({ title, message: body, targetAudience: "specific", targetEmail: student.parentEmail, schoolId: data.schoolId, type: "alert" });
            }

            // 📱 3. SEND NATIVE FIREBASE PUSH NOTIFICATION (WITH SIREN)
            const tokensToAlert = [];
            if (student.fcmToken) tokensToAlert.push(student.fcmToken);
            if (student.parentEmail) {
                const parent = await User.findOne({ email: student.parentEmail });
                if (parent && parent.fcmToken) tokensToAlert.push(parent.fcmToken);
            }

            for (const token of tokensToAlert) {
                await admin.messaging().send({
                    token: token,
                    notification: { title, body },
                    android: { 
                        notification: { 
                            channelId: 'emergency_alerts', // 🚨 USES YOUR SIREN CHANNEL!
                            sound: 'siren.mp3' 
                        } 
                    }
                });
            }
        } catch (err) { console.error("Push Notification Error:", err); }
    });

    // ✅ 2. THE DROP-OFF EVENT
    socket.on("student_dropped_off", async (data) => {
        // 💻 1. Emit to PC Sockets instantly
        io.emit("student_dropped_off", data); 

        try {
            const User = require('./models/User');
            const Notification = require('./models/Notification');
            const admin = require('firebase-admin'); // 🌟 THE NATIVE PUSH ENGINE IS BACK

            const student = await User.findById(data.studentId);
            if (!student) return;

            const title = "Drop-off Successful ✅";
            const body = `${student.name} has been safely dropped off.`;

            // 🔔 2. Save to In-App Bell Menu
            await Notification.create({ title, message: body, targetAudience: "specific", targetEmail: student.email, schoolId: data.schoolId, type: "alert" });
            if (student.parentEmail) {
                await Notification.create({ title, message: body, targetAudience: "specific", targetEmail: student.parentEmail, schoolId: data.schoolId, type: "alert" });
            }

            // 📱 3. SEND NATIVE FIREBASE PUSH NOTIFICATION
            const tokensToAlert = [];
            if (student.fcmToken) tokensToAlert.push(student.fcmToken);
            if (student.parentEmail) {
                const parent = await User.findOne({ email: student.parentEmail });
                if (parent && parent.fcmToken) tokensToAlert.push(parent.fcmToken);
            }

            for (const token of tokensToAlert) {
                await admin.messaging().send({
                    token: token,
                    notification: { title, body },
                    android: { 
                        notification: { 
                            channelId: 'chat_notifications_v2', // Standard channel for drop-offs
                            sound: 'default' 
                        } 
                    }
                });
            }
        } catch (err) { console.error("Push Notification Error:", err); }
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