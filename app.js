import e from "express";
import { Server } from "socket.io";
import { createServer } from "node:http";
import jwt from "jsonwebtoken";
import "dotenv/config";
import clientPromise from "./lib/mongodb.js";
import { ObjectId } from "mongodb";

// ⚠️ ASSUMPTION: adjust this import to match your actual mongodb.js connection helper.
// I don't have your db.js/mongodb.js file, so plug in whatever you use to get a `db` handle.

const app = e();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: [
            "http://localhost:3000",
            "https://kpgsg530-3000.inc1.devtunnels.ms"
        ],
        methods: ["GET", "POST"],
        credentials: true // ⚠️ added: required for the cookie to be sent on handshake
    }
});

let db; // will be set once on boot

function parseCookies(cookieHeader) {
    if (!cookieHeader) return {};
    return cookieHeader.split("; ").reduce((acc, pair) => {
        const idx = pair.indexOf("=");
        if (idx === -1) return acc;
        const key = pair.substring(0, idx).trim();
        const value = decodeURIComponent(pair.substring(idx + 1).trim());
        acc[key] = value;
        return acc;
    }, {});
}

// ── JWT auth on handshake ────────────────────────────────
io.use((socket, next) => {
    try {
        const cookies = parseCookies(socket.handshake.headers.cookie);
        const token = cookies.token;

        if (!token) return next(new Error("Unauthorized"));

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        // ⚠️ confirm the payload key — could be `decoded._id` instead of `decoded.userId`
        socket.userId = decoded.userId;
        next();
    } catch (err) {
        next(new Error("Unauthorized"));
    }
});

// ── Connection handling ──────────────────────────────────
io.on("connection", (socket) => {
    // console.log(`Socket ${socket.id} connected as user ${socket.userId}`);

    // 1️⃣ Personal room — always joined, this is the notification mailbox
    socket.join(socket.userId);

    // 2️⃣ Chat room — joined only when a specific chat is opened
    socket.on("join_room", (roomId) => {
        socket.join(roomId);
        // console.log(`Socket ${socket.id} joined room: ${roomId}`);
    });

    // ── Sending a message ──────────────────────────────
    socket.on("send_message", async (data) => {
        // data = { message, sender, receiverId, room, ... }
        // ✅ No DB write here anymore — /api/chats/initiate already saved it via REST.
        // This handler ONLY broadcasts the already-saved message in real time.
        // console.log(data);
        // console.log(data);

        try {
            // data.status = "read"
            // Emit A: to the chat room — only lands if receiver has this chat open
            socket.to(data.room).emit("receive_message", data);
            // console.log("Emitting notification to receiverId:", data.receiverId);
            // Emit B: to the receiver's personal room — always lands
            socket.to(data.receiverId).emit("new_message_notification", {
                room: data.room,
                from: data.sender
            });
        } catch (err) {
            console.error("Failed to broadcast message:", err);
            socket.emit("message_error", { message: "Failed to send message" });
        }
    });


    // ── Marking messages as read ───────────────────────
    socket.on("mark_read", async ({ room, userId, senderId }) => {
        // console.log("mark_read received:", { room, userId }); // ← add this
        try {
            await db.collection("chats").updateMany(
                { conversationId: new ObjectId(room), receiver: new ObjectId(userId), status: "delivered" },
                { $set: { status: "read" } }
            );
            socket.to(room).emit("messages_read", { room, readBy: userId, status: "read" });
            if (senderId) socket.to(senderId).emit("messages_read", { room, readBy: userId }); // reaches sender even if they don't have this room joined
        } catch (err) {
            console.error("Failed to mark messages as read:", err);
        }
    });

    socket.on("disconnect", () => {
        console.log(`Socket ${socket.id} disconnected`);
    });
});

app.get('/', (req, res) => {
    res.send('Your web Socket Server is ready!!');
});

// ── Boot ──────────────────────────────────────────────

async function start() {
    const client = await clientPromise;
    db = client.db("adminChat"); // uses the DB name from your URI; pass a string if you need a specific one, e.g. client.db("adminChats")
    httpServer.listen(5000, () => {
        console.log("Socket server listening on port 5000");
    });
}

start();