// https://claude.ai/share/b7cd59aa-1d5d-418f-ba85-46cc08d3f76e

const express = require('express');
const { Server } = require("socket.io");
const { createServer } = require("http");


const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: [
            "http://localhost:3000",
            "https://kpgsg530-3000.inc1.devtunnels.ms"
        ], // your Next.js port
        methods: ["GET", "POST"]
    }
});


// const port = 3000;


// server-side
io.on("connection", (socket) => {
    console.log("Socket ID: ", socket.id); // x8WIv7-mJelg7on_ALbx

    // ✅ User joins a specific room
    socket.on("join_room", (roomId) => {
        socket.join(roomId);
        console.log(`Socket ${socket.id} joined room: ${roomId}`);
    });

    // ✅ Listen for incoming messages
    socket.on("send_message", (data) => {
        console.log("Message received:", data);

        // ✅ Broadcast to ALL other connected users
        // socket.broadcast.emit("receive_message", data);

        // OR send to everyone including sender:
        // io.emit("receive_message", data);



        // ✅ This sends to everyone in the room EXCEPT sender
        socket.to(data.room).emit("receive_message", data);
    });

});



app.get('/', (req, res) => {
    res.send('Your web Socket Server is ready!!');
});


httpServer.listen(5000)