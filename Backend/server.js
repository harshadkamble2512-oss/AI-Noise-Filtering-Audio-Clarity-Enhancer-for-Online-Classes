
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const meetingRoutes = require("./routes/meetingRoutes");
const Meeting = require("./models/Meeting");
const User = require("./models/User");

const app = express();
const server = http.createServer(app);

// ===============================
// Middleware
// ===============================

app.use(
  cors({
    origin: "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json({ limit: "10kb" }));

// ===============================
// API Routes
// ===============================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "ClassClarity AI API is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/meetings", meetingRoutes);

// ===============================
// Socket.IO Setup
// ===============================

const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// ===============================
// Socket Authentication
// ===============================

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(
  decoded.id || decoded.userId
).select("name role avatar");

if (!user) {
  return next(new Error("User not found"));
}

socket.user = {
  id: user._id.toString(),
  name: user.name,
  role: user.role,
  avatar: user.avatar || "",
};

    if (!socket.user.id) {
      return next(new Error("Invalid token payload"));
    }

    next();
  } catch (error) {
  console.error("Socket Authentication Error:", error);

  next(new Error("Invalid authentication token"));
}
});

// ===============================
// Socket Connections
// ===============================

io.on("connection", (socket) => {
  console.log("User connected:", socket.user.id);

  // =============================
  // Join Meeting Room
  // =============================

  socket.on("join-room", async (meetingCode) => {
    try {
      const code = String(meetingCode)
        .trim()
        .toUpperCase();

      const meeting = await Meeting.findOne({
        meetingCode: code,
        status: "active",
      });

      if (!meeting) {
        socket.emit(
          "room-error",
          "Meeting not found or ended"
        );
        return;
      }

      // Check participant authorization
      const isParticipant = meeting.participants.some(
        (id) => id.toString() === socket.user.id
      );

      if (!isParticipant) {
        socket.emit(
          "room-error",
          "Please join the meeting using the meeting code first."
        );
        return;
      }

      // Join Socket.IO room
      socket.join(code);
      socket.data.meetingCode = code;

      // Get existing users in the room
      const roomSockets = await io.in(code).fetchSockets();

      const existingPeers = roomSockets
        .filter((peerSocket) => peerSocket.id !== socket.id)
        .map((peerSocket) => ({
  socketId: peerSocket.id,
  userId: peerSocket.user.id,
  name: peerSocket.user.name,
  avatar: peerSocket.user.avatar || "",
}));

      // Send existing participants to new user
      socket.emit("existing-peers", existingPeers);

      // Notify other participants
     socket.to(code).emit("peer-joined", {
  socketId: socket.id,
  userId: socket.user.id,
  name: socket.user.name,
  avatar: socket.user.avatar || "",
});

      console.log(
        `${socket.user.id} joined meeting ${code}`
      );
    } catch (error) {
      console.error("Join room error:", error);

      socket.emit("room-error", "Unable to join room");
    }
  });

    socket.on("camera-state", ({ cameraOn }) => {
    const meetingCode = socket.data.meetingCode;

    if (!meetingCode) return;

    socket.to(meetingCode).emit("participant-camera-state", {
      socketId: socket.id,
      cameraOn: Boolean(cameraOn),
    });
  });

  // =============================
// Live Meeting Chat
// =============================

socket.on("send-message", (messageData) => {
  const meetingCode = socket.data.meetingCode;

  if (!meetingCode) return;

  const message = String(messageData?.message || "").trim();

  if (!message) return;

  const chatMessage = {
    id: `${socket.id}-${Date.now()}`,
    userId: socket.user.id,
    name: socket.user.name,
    message,
    time: new Date().toISOString(),
  };

  io.to(meetingCode).emit("receive-message", chatMessage);
});

  // =============================
  // WebRTC Signaling
  // =============================

  socket.on("signal", ({ to, signal } = {}) => {
    if (!to || !signal) return;

    const meetingCode = socket.data.meetingCode;

    if (!meetingCode) return;

    // Find target socket
    const targetSocket = io.sockets.sockets.get(to);

    if (!targetSocket) return;

    // Verify target is in the same room
    if (!targetSocket.rooms.has(meetingCode)) return;

    // Forward signal
    io.to(to).emit("signal", {
      from: socket.id,
      signal,
    });
  });

    // =============================
  // End Meeting (Host Only)
  // =============================

  socket.on("end-meeting", async (meetingCode) => {
    console.log("END-MEETING EVENT RECEIVED:", meetingCode);
    try {
      const code = String(meetingCode)
        .trim()
        .toUpperCase();

      const meeting = await Meeting.findOne({
        meetingCode: code,
        host: socket.user.id,
        status: "active",
      });

      if (!meeting) {
        socket.emit(
          "room-error",
          "Only the host can end this meeting."
        );
        return;
      }

      meeting.status = "ended";
      console.log("HOST ENDED MEETING:", code);
      await meeting.save();

      // Notify every participant, including the host
      socket.to(code).emit("meeting-ended");

      console.log(`Meeting ${code} ended by host.`);
    } catch (error) {
      console.error("End meeting error:", error);

      socket.emit(
        "room-error",
        "Unable to end meeting."
      );
    }
  });

  // =============================
  // Leave Meeting Room
  // =============================

  socket.on("leave-room", () => {
    const meetingCode = socket.data.meetingCode;

    if (!meetingCode) return;

    socket.to(meetingCode).emit("peer-left", {
      socketId: socket.id,
    });

    socket.leave(meetingCode);

    socket.data.meetingCode = null;

    console.log(
      `${socket.user.id} left meeting ${meetingCode}`
    );
  });

  // =============================
  // Disconnect
  // =============================

  socket.on("disconnect", async () => {
  const meetingCode = socket.data.meetingCode;

  if (meetingCode) {
    socket.to(meetingCode).emit("peer-left", {
      socketId: socket.id,
    });
  }

  console.log("User disconnected:", socket.user.id);
});

});

// ===============================
// Start Server
// ===============================

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGODB_URL || !process.env.JWT_SECRET) {
      console.error(
        "MONGODB_URL and JWT_SECRET are required"
      );

      process.exit(1);
    }

    await connectDB();

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log("Socket.IO server is ready");
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
}

startServer();
