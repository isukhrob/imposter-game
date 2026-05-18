import { v4 as uuidv4 } from 'uuid';
import { getRandomWord, getWordCategory } from './words.js';

// In-memory game store
const rooms = new Map();

/**
 * Yangi xona yaratish
 * @param {string} hostName - Xona yaratuvchi ismi
 * @param {string} hostSocketId - Xona yaratuvchi socket ID
 * @returns {object} Room data
 */
export function createRoom(hostName, hostSocketId) {
  const roomId = uuidv4();
  const playerId = uuidv4();
  
  const room = {
    id: roomId,
    hostId: playerId,
    hostSocketId: hostSocketId,
    status: 'waiting', // waiting | playing | voting | finished
    word: null,
    imposterId: null,
    players: new Map(),
    votes: new Map(),
    createdAt: Date.now(),
  };
  
  room.players.set(playerId, {
    id: playerId,
    name: hostName,
    socketId: hostSocketId,
    isHost: true,
    role: null, // 'player' | 'imposter'
    word: null,
    votedFor: null,
    votesReceived: 0,
    isEliminated: false,
  });
  
  rooms.set(roomId, room);
  return { roomId, playerId, room: serializeRoom(room) };
}

/**
 * Xonaga qo'shilish
 */
export function joinRoom(roomId, playerName, socketId) {
  const room = rooms.get(roomId);
  
  if (!room) {
    return { error: 'Xona topilmadi' };
  }
  
  if (room.status !== 'waiting' && room.status !== 'finished') {
    return { error: "O'yin allaqachon boshlangan" };
  }
  
  // Check if name already exists
  for (const [, player] of room.players) {
    if (player.name.toLowerCase() === playerName.toLowerCase()) {
      return { error: 'Bu ism band. Boshqa ism tanlang.' };
    }
  }
  
  const playerId = uuidv4();
  
  room.players.set(playerId, {
    id: playerId,
    name: playerName,
    socketId: socketId,
    isHost: false,
    role: null,
    word: null,
    votedFor: null,
    votesReceived: 0,
    isEliminated: false,
  });
  
  return { playerId, room: serializeRoom(room) };
}

/**
 * O'yinni boshlash
 */
export function startGame(roomId, playerId) {
  const room = rooms.get(roomId);
  
  if (!room) return { error: 'Xona topilmadi' };
  if (room.hostId !== playerId) return { error: "Faqat xona egasi o'yinni boshlashi mumkin" };
  if (room.players.size < 3) return { error: "Kamida 3 ta ishtirokchi kerak" };
  if (room.status !== 'waiting' && room.status !== 'finished') return { error: "O'yinni boshlab bo'lmaydi" };
  
  // Barcha o'yinchilarning parametrlarini yangi raund uchun tozalash
  room.votes = new Map();
  for (const [, player] of room.players) {
    player.role = null;
    player.word = null;
    player.votedFor = null;
    player.votesReceived = 0;
    player.isEliminated = false;
  }
  
  // Random so'z tanlash
  const word = getRandomWord();
  const category = getWordCategory(word);
  room.word = word;
  room.status = 'playing';
  
  // Random imposter tanlash
  const playerIds = Array.from(room.players.keys());
  const imposterIndex = Math.floor(Math.random() * playerIds.length);
  const imposterId = playerIds[imposterIndex];
  room.imposterId = imposterId;
  
  // Rolllarni va so'zlarni taqsimlash
  for (const [id, player] of room.players) {
    if (id === imposterId) {
      player.role = 'imposter';
      player.word = `🕵️ IMPOSTER (Mavzu: ${category})`;
    } else {
      player.role = 'player';
      player.word = word;
    }
  }
  
  return { room: serializeRoom(room) };
}

/**
 * Ovoz berishni boshlash
 */
export function startVoting(roomId, playerId) {
  const room = rooms.get(roomId);
  
  if (!room) return { error: 'Xona topilmadi' };
  if (room.hostId !== playerId) return { error: "Faqat xona egasi ovoz berishni boshlashi mumkin" };
  if (room.status !== 'playing') return { error: "O'yin hali boshlanmagan" };
  
  room.status = 'voting';
  room.votes = new Map();
  
  // Reset votes
  for (const [, player] of room.players) {
    player.votedFor = null;
    player.votesReceived = 0;
  }
  
  return { room: serializeRoom(room) };
}

/**
 * Ovoz berish
 */
export function castVote(roomId, voterId, targetId) {
  const room = rooms.get(roomId);
  
  if (!room) return { error: 'Xona topilmadi' };
  if (room.status !== 'voting') return { error: 'Ovoz berish boshlanmagan' };
  
  const voter = room.players.get(voterId);
  const target = room.players.get(targetId);
  
  if (!voter) return { error: "O'yinchi topilmadi" };
  if (!target) return { error: "Maqsad o'yinchi topilmadi" };
  if (voterId === targetId) return { error: "O'zingizga ovoz bera olmaysiz" };
  if (voter.votedFor) return { error: 'Siz allaqachon ovoz bergansiz' };
  
  voter.votedFor = targetId;
  room.votes.set(voterId, targetId);
  
  // Barcha ovoz berganmi tekshirish
  const totalPlayers = room.players.size;
  const totalVotes = room.votes.size;
  
  if (totalVotes >= totalPlayers) {
    return finishGame(room);
  }
  
  return { 
    room: serializeRoom(room), 
    allVoted: totalVotes >= totalPlayers,
    votedCount: totalVotes,
    totalPlayers: totalPlayers,
  };
}

/**
 * O'yinni tugatish va natijalarni hisoblash
 */
function finishGame(room) {
  room.status = 'finished';
  
  // Ovozlarni hisoblash
  const voteCount = new Map();
  for (const [, player] of room.players) {
    voteCount.set(player.id, 0);
  }
  
  for (const [, targetId] of room.votes) {
    voteCount.set(targetId, (voteCount.get(targetId) || 0) + 1);
  }
  
  // Eng ko'p ovoz olgan ishtirokchini topish
  let maxVotes = 0;
  let eliminatedId = null;
  
  for (const [playerId, votes] of voteCount) {
    const player = room.players.get(playerId);
    if (player) {
      player.votesReceived = votes;
    }
    if (votes > maxVotes) {
      maxVotes = votes;
      eliminatedId = playerId;
    }
  }
  
  if (eliminatedId) {
    const eliminated = room.players.get(eliminatedId);
    if (eliminated) {
      eliminated.isEliminated = true;
    }
  }
  
  // Imposter topildimi?
  const imposterCaught = eliminatedId === room.imposterId;
  
  return {
    room: serializeRoom(room),
    allVoted: true,
    eliminatedId,
    imposterCaught,
    votedCount: room.votes.size,
    totalPlayers: room.players.size,
  };
}

/**
 * O'yinchini qayta ulash (reconnect)
 */
export function reconnectPlayer(roomId, playerId, newSocketId) {
  const room = rooms.get(roomId);
  if (!room) return { error: 'Xona topilmadi' };
  
  const player = room.players.get(playerId);
  if (!player) return { error: "O'yinchi topilmadi" };
  
  player.socketId = newSocketId;
  
  if (room.hostId === playerId) {
    room.hostSocketId = newSocketId;
  }
  
  return { room: serializeRoom(room) };
}

/**
 * Xonani tozalash (eski xonalar)
 */
export function cleanupRooms() {
  const now = Date.now();
  const maxAge = 2 * 60 * 60 * 1000; // 2 soat
  
  for (const [roomId, room] of rooms) {
    if (now - room.createdAt > maxAge) {
      rooms.delete(roomId);
    }
  }
}

/**
 * Xona mavjudligini tekshirish
 */
export function roomExists(roomId) {
  return rooms.has(roomId);
}

/**
 * Xona ma'lumotlarini olish
 */
export function getRoom(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  return serializeRoom(room);
}

/**
 * Cheat kod orqali yashirin ma'lumotlarni olish
 */
export function getCheatData(roomId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  
  let imposterName = '';
  if (room.imposterId) {
    const imposter = room.players.get(room.imposterId);
    if (imposter) {
      imposterName = imposter.name;
    }
  }
  
  return {
    word: room.word,
    imposterId: room.imposterId,
    imposterName: imposterName,
  };
}

/**
 * O'yinchining shaxsiy so'zini olish
 */
export function getPlayerWord(roomId, playerId) {
  const room = rooms.get(roomId);
  if (!room) return null;
  
  const player = room.players.get(playerId);
  if (!player) return null;
  
  return player.word;
}

/**
 * O'yinchilarning socketId va so'zlarini olish (server uchun)
 */
export function getPlayersSocketData(roomId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  
  const data = [];
  for (const [, player] of room.players) {
    data.push({
      id: player.id,
      socketId: player.socketId,
      word: player.word,
    });
  }
  return data;
}

/**
 * Room objectni serializatsiya qilish (JSON uchun)
 */
function serializeRoom(room) {
  const players = [];
  for (const [, player] of room.players) {
    players.push({
      id: player.id,
      name: player.name,
      isHost: player.isHost,
      role: room.status === 'finished' ? player.role : null, // Faqat tugaganda ko'rsatish
      word: room.status === 'finished' ? player.word : null,
      votedFor: player.votedFor ? true : false, // faqat ovoz bergan/bermaganini ko'rsatish
      votesReceived: room.status === 'finished' ? player.votesReceived : 0,
      isEliminated: player.isEliminated,
    });
  }
  
  return {
    id: room.id,
    hostId: room.hostId,
    status: room.status,
    word: room.status === 'finished' ? room.word : null,
    imposterId: room.status === 'finished' ? room.imposterId : null,
    players,
    votedCount: room.votes.size,
    totalPlayers: room.players.size,
    createdAt: room.createdAt,
  };
}

// Har 30 daqiqada eski xonalarni tozalash
setInterval(cleanupRooms, 30 * 60 * 1000);
