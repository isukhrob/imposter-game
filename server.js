import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server } from 'socket.io';
import {
  createRoom,
  joinRoom,
  startGame,
  startVoting,
  castVote,
  reconnectPlayer,
  getRoom,
  getPlayerWord,
  getPlayersSocketData,
  roomExists,
  getCheatData,
} from './src/lib/gameStore.js';

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  io.on('connection', (socket) => {
    console.log(`🔌 Client connected: ${socket.id}`);

    // ============= XONA YARATISH =============
    socket.on('create-room', ({ hostName }, callback) => {
      try {
        if (!hostName || hostName.trim().length === 0) {
          return callback({ error: 'Ism kiritish majburiy' });
        }

        const result = createRoom(hostName.trim(), socket.id);
        socket.join(result.roomId);
        
        console.log(`🏠 Room created: ${result.roomId} by ${hostName}`);
        callback(result);
      } catch (err) {
        console.error('Create room error:', err);
        callback({ error: 'Xona yaratishda xatolik yuz berdi' });
      }
    });

    // ============= XONAGA QO'SHILISH =============
    socket.on('join-room', ({ roomId, playerName }, callback) => {
      try {
        if (!playerName || playerName.trim().length === 0) {
          return callback({ error: 'Ism kiritish majburiy' });
        }

        const result = joinRoom(roomId, playerName.trim(), socket.id);
        
        if (result.error) {
          return callback(result);
        }

        socket.join(roomId);
        
        // Xonadagi barcha ishtirokchilarga xabar berish
        io.to(roomId).emit('room-updated', result.room);
        
        console.log(`👤 ${playerName} joined room: ${roomId}`);
        callback(result);
      } catch (err) {
        console.error('Join room error:', err);
        callback({ error: "Xonaga qo'shilishda xatolik" });
      }
    });

    // ============= O'YINNI BOSHLASH =============
    socket.on('start-game', ({ roomId, playerId }, callback) => {
      try {
        const result = startGame(roomId, playerId);
        
        if (result.error) {
          return callback(result);
        }

        // Har bir o'yinchiga shaxsiy so'zini yuborish
        const playersData = getPlayersSocketData(roomId);
        for (const pd of playersData) {
          const playerSocket = io.sockets.sockets.get(pd.socketId);
          if (playerSocket) {
            playerSocket.emit('your-word', { word: pd.word, playerId: pd.id });
          }
        }

        io.to(roomId).emit('room-updated', result.room);
        io.to(roomId).emit('game-started');
        
        console.log(`🎮 Game started in room: ${roomId}`);
        callback(result);
      } catch (err) {
        console.error('Start game error:', err);
        callback({ error: "O'yinni boshlashda xatolik" });
      }
    });

    // ============= OVOZ BERISHNI BOSHLASH =============
    socket.on('start-voting', ({ roomId, playerId }, callback) => {
      try {
        const result = startVoting(roomId, playerId);
        
        if (result.error) {
          return callback(result);
        }

        io.to(roomId).emit('room-updated', result.room);
        io.to(roomId).emit('voting-started');
        
        console.log(`🗳️ Voting started in room: ${roomId}`);
        callback(result);
      } catch (err) {
        console.error('Start voting error:', err);
        callback({ error: 'Ovoz berishni boshlashda xatolik' });
      }
    });

    // ============= OVOZ BERISH =============
    socket.on('cast-vote', ({ roomId, voterId, targetId }, callback) => {
      try {
        const result = castVote(roomId, voterId, targetId);
        
        if (result.error) {
          return callback(result);
        }

        io.to(roomId).emit('room-updated', result.room);
        
        if (result.allVoted) {
          io.to(roomId).emit('game-finished', {
            eliminatedId: result.eliminatedId,
            imposterCaught: result.imposterCaught,
          });
          console.log(`🏁 Game finished in room: ${roomId}`);
        } else {
          io.to(roomId).emit('vote-cast', {
            votedCount: result.votedCount,
            totalPlayers: result.totalPlayers,
          });
        }
        
        callback(result);
      } catch (err) {
        console.error('Cast vote error:', err);
        callback({ error: 'Ovoz berishda xatolik' });
      }
    });

    // ============= XONAGA QAYTA ULASH =============
    socket.on('reconnect-room', ({ roomId, playerId }, callback) => {
      try {
        const result = reconnectPlayer(roomId, playerId, socket.id);
        
        if (result.error) {
          return callback(result);
        }

        socket.join(roomId);
        
        // Shaxsiy so'zini qayta yuborish
        const word = getPlayerWord(roomId, playerId);
        if (word) {
          socket.emit('your-word', { word, playerId });
        }
        
        callback(result);
      } catch (err) {
        console.error('Reconnect error:', err);
        callback({ error: 'Qayta ulanishda xatolik' });
      }
    });

    // ============= XONA MAVJUDLIGINI TEKSHIRISH =============
    socket.on('check-room', ({ roomId }, callback) => {
      try {
        const exists = roomExists(roomId);
        const room = exists ? getRoom(roomId) : null;
        callback({ exists, room });
      } catch (err) {
        callback({ exists: false, room: null });
      }
    });

    // ============= YASHIRIN CHEAT KODI =============
    socket.on('reveal-cheat', ({ roomId, playerId, code }, callback) => {
      try {
        if (code !== '5594') {
          return callback({ error: 'Noto\'g\'ri kod!' });
        }
        
        const cheatData = getCheatData(roomId);
        if (!cheatData) {
          return callback({ error: 'Xona topilmadi!' });
        }
        
        callback({ success: true, ...cheatData });
      } catch (err) {
        console.error('Cheat error:', err);
        callback({ error: 'Xatolik yuz berdi!' });
      }
    });

    // ============= UZILISH =============
    socket.on('disconnect', () => {
      console.log(`🔌 Client disconnected: ${socket.id}`);
    });
  });

  httpServer.listen(port, () => {
    console.log(`
    ╔══════════════════════════════════════════╗
    ║   🎭 IMPOSTER O'YINI serveri ishga      ║
    ║      tushdi!                             ║
    ║                                          ║
    ║   📍 http://${hostname}:${port}              ║
    ╚══════════════════════════════════════════╝
    `);
  });
});
