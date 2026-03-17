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

// 🌟 THE MASTER HELPER FUNCTION: Sends to Student, Parent, AND Driver!
    const sendBusPushNotification = async (studentId, schoolId, driverId, title, body, channelType) => {
        try {
            const User = require('./models/User');
            const Notification = require('./models/Notification');
            const admin = require('firebase-admin');

            const student = await User.findById(studentId);
            if (!student) return;

            const tokensToAlert = [];
            const emailsToNotify = [];

            // 1. Add Student
            if (student.fcmToken) tokensToAlert.push(student.fcmToken);
            if (student.email) emailsToNotify.push(student.email);

            // 2. Add Parents (Pure database logic)
            const parents = await User.find({ role: 'parent', children: studentId });
            for (const parent of parents) {
                if (parent.fcmToken) tokensToAlert.push(parent.fcmToken);
                if (parent.email) emailsToNotify.push(parent.email);
            }

            // 3. Add Driver (We love drivers! 🚌)
            if (driverId) {
                const driver = await User.findById(driverId);
                if (driver) {
                    if (driver.fcmToken) tokensToAlert.push(driver.fcmToken);
                    if (driver.email) emailsToNotify.push(driver.email);
                }
            }

            // Clean arrays to avoid duplicates
            const uniqueEmails = [...new Set(emailsToNotify.filter(Boolean))];
            const uniqueTokens = [...new Set(tokensToAlert.filter(Boolean))];

            // 4. Save to MongoDB (The Bell Icon) for everyone
            for (const email of uniqueEmails) {
                await Notification.create({
                    title, 
                    message: body, 
                    targetAudience: "specific", 
                    targetEmail: email, 
                    schoolId, 
                    type: "alert"
                });
            }

            // 5. 🔥 Native Firebase Multicast (NO REDUNDANCY!)
            if (uniqueTokens.length > 0) {
                const isEmergency = channelType === 'emergency';
                
                const payload = {
                    notification: { title: title, body: body },
                    android: {
                        priority: "high",
                        notification: {
                            channelId: isEmergency ? "emergency_alerts" : "chat_notifications_v2",
                            sound: isEmergency ? "siren.mp3" : "default",
                            icon: "ic_stat_tensai",
                            color: "#FFFFFF",
                            // Only add vibration if it's the emergency siren
                            ...(isEmergency && {
                                defaultVibrateTimings: false,
                                vibrateTimingsMillis: [0, 500, 200, 500]
                            })
                        }
                    },
                    tokens: uniqueTokens
                };

                await admin.messaging().sendEachForMulticast(payload);
                console.log(`🔥 Sent Push to ${uniqueTokens.length} devices! (Channel: ${channelType})`);
            }

        } catch (error) { 
            console.error("Push Notification Error:", error); 
        }
    };

  // 🚨 1. THE APPROACHING EVENT
    socket.on("student_approaching", async (data) => {
        try {
            const User = require('./models/User');
            const Notification = require('./models/Notification');
            const admin = require('firebase-admin');

            const student = await User.findById(data.studentId);
            if (!student) return;

            // 🌟 3 LANGUAGES IMPLEMENTED HERE FOR APPROACHING!
            let title, message;
            if (data.tripDirection === 'to_school') {
                title = "🚌 Pickup Arriving | اقتراب الحافلة | Bus en approche";
                message = `The bus is here, come out! (${data.eta} min) | الحافلة هنا، اخرج الآن! | Le bus est là, sortez!`;
            } else {
                title = "🚌 Drop-off Arriving | اقتراب التنزيل | Dépôt en approche";
                message = `${student.name}'s bus is ${data.eta} mins away! | حافلة ${student.name} على بعد ${data.eta} دقائق | Le bus est à ${data.eta} min!`;
            }

            // 📱 Gather Firebase Tokens Safely
            let tokens = [];
            
            // 1. Add Student
            if (student.fcmToken) tokens.push(student.fcmToken);

            // 2. Add Parent (Case-Insensitive Array Match!)
            if (student.parentEmail) {
                const parents = await User.find({ email: new RegExp('^' + student.parentEmail + '$', 'i') });
                parents.forEach(p => { if (p.fcmToken) tokens.push(p.fcmToken); });
            }

            // 3. Add Driver (Using the ID we are about to add to the dashboard!)
            if (data.driverId) {
                const driver = await User.findById(data.driverId);
                if (driver && driver.fcmToken) tokens.push(driver.fcmToken);
            }

            // Remove duplicates
            tokens = [...new Set(tokens.filter(Boolean))];

            // 🔥 Send Native Push via Multicast
            if (tokens.length > 0) {
                const payload = {
                    notification: { title: title, body: message },
                    android: {
                        priority: "high",
                        notification: {
                            channelId: "emergency_alerts", // 🚨 Siren Channel
                            sound: "siren.mp3",
                            icon: "ic_stat_tensai",
                            color: "#FFFFFF",
                            defaultVibrateTimings: false,
                            vibrateTimingsMillis: [0, 500, 200, 500]
                        }
                    },
                    tokens: tokens
                };
                await admin.messaging().sendEachForMulticast(payload);
            }

            io.emit("student_approaching", data);

        } catch (err) { console.error("Push Error:", err); }
    });

    // ✅ 2. THE DROP-OFF EVENT
    socket.on("student_dropped_off", async (data) => {
        try {
            const User = require('./models/User');
            const Notification = require('./models/Notification');
            const admin = require('firebase-admin');

            const student = await User.findById(data.studentId);
            if (!student) return;

            // 🌟 3 LANGUAGES IMPLEMENTED HERE FOR ARRIVALS!
            let title, message;
            if (data.tripDirection === 'to_school') {
                title = "🏫 School Reached | وصلنا للمدرسة | Arrivé à l'école";
                message = `We hit the school safely! (${student.name}) | وصلنا إلى المدرسة بسلام! | Arrivé à l'école en toute sécurité!`;
            } else {
                title = "✅ Drop-off Successful | تم التنزيل | Dépôt réussi";
                message = `${student.name} has been safely dropped off. | تم تنزيل ${student.name} بسلام. | Déposé en toute sécurité.`;
            }

            let tokens = [];
            if (student.fcmToken) tokens.push(student.fcmToken);

            if (student.parentEmail) {
                const parents = await User.find({ email: new RegExp('^' + student.parentEmail + '$', 'i') });
                parents.forEach(p => { if (p.fcmToken) tokens.push(p.fcmToken); });
            }

            if (data.driverId) {
                const driver = await User.findById(data.driverId);
                if (driver && driver.fcmToken) tokens.push(driver.fcmToken);
            }

            tokens = [...new Set(tokens.filter(Boolean))];

            if (tokens.length > 0) {
                const payload = {
                    notification: { title: title, body: message },
                    android: {
                        priority: "high",
                        notification: {
                            channelId: "chat_notifications_v2", // Standard channel
                            sound: "default",
                            icon: "ic_stat_tensai",
                            color: "#FFFFFF"
                        }
                    },
                    tokens: tokens
                };
                await admin.messaging().sendEachForMulticast(payload);
            }

            io.emit("student_dropped_off", data);

        } catch (err) { console.error("Push Error:", err); }
    });

    // ✅ 3. THE BOARDING EVENT (QR Scan / Manual Board)
    socket.on("student_boarded", async (data) => {
        try {
            const User = require('./models/User');
            const admin = require('firebase-admin');

            const student = await User.findById(data.studentId);
            if (!student) return;

            // 🌟 3 LANGUAGES IMPLEMENTED HERE FOR BOARDING!
            const title = "🚌 Boarding Successful | تم الصعود | Embarquement réussi";
            const message = `${student.name} has safely boarded the bus. | صعد ${student.name} إلى الحافلة بسلام. | ${student.name} est monté(e) dans le bus en toute sécurité.`;

            let tokens = [];
            if (student.fcmToken) tokens.push(student.fcmToken);

            if (student.parentEmail) {
                const parents = await User.find({ email: new RegExp('^' + student.parentEmail + '$', 'i') });
                parents.forEach(p => { if (p.fcmToken) tokens.push(p.fcmToken); });
            }

            if (data.driverId) {
                const driver = await User.findById(data.driverId);
                if (driver && driver.fcmToken) tokens.push(driver.fcmToken);
            }

            tokens = [...new Set(tokens.filter(Boolean))];

            if (tokens.length > 0) {
                const payload = {
                    notification: { title: title, body: message },
                    android: {
                        priority: "high",
                        notification: {
                            channelId: "chat_notifications_v2", // Standard channel
                            sound: "default",
                            icon: "ic_stat_tensai",
                            color: "#FFFFFF"
                        }
                    },
                    tokens: tokens
                };
                await admin.messaging().sendEachForMulticast(payload);
            }

            // Broadcast to Driver & Parents
            io.emit(`student_boarded_${data.schoolId}`, data);

        } catch (err) { console.error("Boarding Push Error:", err); }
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