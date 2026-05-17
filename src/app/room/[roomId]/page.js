'use client';

import { useState, useEffect, useCallback, use } from 'react';
import { useRouter } from 'next/navigation';
import { getSocket } from '@/lib/socketClient';

export default function RoomPage({ params }) {
  const { roomId } = use(params);
  const router = useRouter();
  
  // State
  const [room, setRoom] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [playerName, setPlayerName] = useState('');
  const [isHost, setIsHost] = useState(false);
  const [myWord, setMyWord] = useState(null);
  const [showWord, setShowWord] = useState(false);
  const [selectedVote, setSelectedVote] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  
  // Join state
  const [joinName, setJoinName] = useState('');
  const [needsJoin, setNeedsJoin] = useState(true);
  
  // UI state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);
  const [gameResult, setGameResult] = useState(null);

  // Initialize socket connection
  useEffect(() => {
    const socket = getSocket();

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    if (socket.connected) setConnected(true);

    // Check if player already has session
    const savedPlayerId = sessionStorage.getItem('playerId');
    const savedName = sessionStorage.getItem('playerName');
    const savedIsHost = sessionStorage.getItem('isHost') === 'true';

    if (savedPlayerId && savedName) {
      // Try to reconnect
      socket.emit('reconnect-room', { roomId, playerId: savedPlayerId }, (response) => {
        if (!response.error) {
          setPlayerId(savedPlayerId);
          setPlayerName(savedName);
          setIsHost(savedIsHost);
          setRoom(response.room);
          setNeedsJoin(false);
        }
        setLoading(false);
      });

      // Also check room exists
      socket.emit('check-room', { roomId }, (response) => {
        if (!response.exists) {
          setError('Xona topilmadi yoki muddati tugagan');
          setLoading(false);
        } else if (!savedPlayerId) {
          setLoading(false);
        }
      });
    } else {
      // Check if room exists
      socket.emit('check-room', { roomId }, (response) => {
        if (!response.exists) {
          setError('Xona topilmadi yoki muddati tugagan');
        } else {
          setRoom(response.room);
        }
        setLoading(false);
      });
    }

    // Socket event listeners
    socket.on('room-updated', (updatedRoom) => {
      setRoom(updatedRoom);
    });

    socket.on('your-word', ({ word, playerId: pid }) => {
      const savedPid = sessionStorage.getItem('playerId');
      if (pid === savedPid) {
        setMyWord(word);
        setShowWord(false);
      }
    });

    socket.on('game-started', () => {
      setShowWord(false);
      setGameResult(null); // Clear game results from the previous round
    });

    socket.on('voting-started', () => {
      setSelectedVote(null);
      setHasVoted(false);
    });

    socket.on('game-finished', (result) => {
      setGameResult(result);
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('room-updated');
      socket.off('your-word');
      socket.off('game-started');
      socket.off('voting-started');
      socket.off('game-finished');
    };
  }, [roomId]);

  // Join room handler
  const handleJoin = useCallback(() => {
    if (!joinName.trim()) {
      setError('Iltimos, ismingizni kiriting');
      return;
    }

    if (joinName.trim().length < 2) {
      setError('Ism kamida 2 ta harf bo\'lishi kerak');
      return;
    }

    setError('');
    setLoading(true);

    const socket = getSocket();
    socket.emit('join-room', { roomId, playerName: joinName.trim() }, (response) => {
      setLoading(false);
      
      if (response.error) {
        setError(response.error);
        return;
      }

      sessionStorage.setItem('playerId', response.playerId);
      sessionStorage.setItem('playerName', joinName.trim());
      sessionStorage.setItem('isHost', 'false');

      setPlayerId(response.playerId);
      setPlayerName(joinName.trim());
      setIsHost(false);
      setRoom(response.room);
      setNeedsJoin(false);
    });
  }, [joinName, roomId]);

  // Start game handler
  const handleStartGame = useCallback(() => {
    const socket = getSocket();
    const pid = sessionStorage.getItem('playerId');
    
    socket.emit('start-game', { roomId, playerId: pid }, (response) => {
      if (response.error) {
        setError(response.error);
      }
    });
  }, [roomId]);

  // Start voting handler
  const handleStartVoting = useCallback(() => {
    const socket = getSocket();
    const pid = sessionStorage.getItem('playerId');
    
    socket.emit('start-voting', { roomId, playerId: pid }, (response) => {
      if (response.error) {
        setError(response.error);
      }
    });
  }, [roomId]);

  // Cast vote handler
  const handleVote = useCallback((targetId) => {
    if (hasVoted) return;

    setSelectedVote(targetId);
    setLoading(true);

    const socket = getSocket();
    const pid = sessionStorage.getItem('playerId');
    
    socket.emit('cast-vote', { roomId, voterId: pid, targetId }, (response) => {
      setLoading(false);
      
      if (response.error) {
        setError(response.error);
        setSelectedVote(null);
        return;
      }

      setHasVoted(true);
    });
  }, [roomId, hasVoted]);

  // Copy link
  const handleCopyLink = useCallback(() => {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      // Fallback
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, []);

  // Get current player ID
  const currentPlayerId = playerId || sessionStorage.getItem('playerId');

  // ============ RENDER: LOADING ============
  if (loading && needsJoin && !room) {
    return (
      <div className="container">
        <div className="loading">
          <div className="spinner"></div>
          <span style={{ color: 'var(--text-secondary)' }}>Yuklanmoqda...</span>
        </div>
      </div>
    );
  }

  // ============ RENDER: ROOM NOT FOUND ============
  if (error && !room) {
    return (
      <div className="container">
        <div className="slide-up">
          <div className="logo">
            <span className="logo-icon">🎭</span>
            <h1>IMPOSTER</h1>
          </div>
          <div className="card" style={{ textAlign: 'center' }}>
            <div className="alert alert-error">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
            <button className="btn btn-primary btn-block" onClick={() => router.push('/')}>
              🏠 Bosh sahifaga qaytish
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============ RENDER: JOIN FORM ============
  if (needsJoin) {
    return (
      <div className="container">
        <div className="slide-up">
          <div className="logo">
            <span className="logo-icon">🎭</span>
            <h1>IMPOSTER</h1>
            <p>Xonaga qo&apos;shilish</p>
          </div>

          <div className="card">
            <div className="section-title">👤 O&apos;yinga qo&apos;shilish</div>

            {room && (
              <div className="status-bar">
                <span style={{ fontSize: 16 }}>👥</span>
                <span className="status-text">
                  {room.players.length} ta ishtirokchi kutmoqda
                </span>
              </div>
            )}

            {error && (
              <div className="alert alert-error fade-in">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="join-name">Ismingiz</label>
              <input
                id="join-name"
                type="text"
                className="input"
                placeholder="Ismingizni kiriting..."
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                maxLength={20}
                autoComplete="off"
                autoFocus
              />
            </div>

            <button
              id="join-room-btn"
              className="btn btn-success btn-block btn-lg"
              onClick={handleJoin}
              disabled={loading || !connected}
            >
              {loading ? (
                <>
                  <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span>
                  <span>Qo&apos;shilmoqda...</span>
                </>
              ) : (
                <>
                  <span>🎮</span>
                  <span>O&apos;yinga qo&apos;shilish</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============ RENDER: GAME ROOM ============
  const status = room?.status || 'waiting';
  const players = room?.players || [];
  const canStart = isHost && status === 'waiting' && players.length >= 3;
  const canStartVoting = isHost && status === 'playing';

  const statusLabels = {
    waiting: "⏳ Ishtirokchilar kutilmoqda...",
    playing: "🎮 O'yin davom etmoqda",
    voting: "🗳️ Ovoz berish davom etmoqda",
    finished: "🏁 O'yin tugadi",
  };

  return (
    <div className="container">
      <div className="slide-up" style={{ width: '100%', maxWidth: 520 }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <span style={{ fontSize: 36 }}>🎭</span>
          <h2 style={{ 
            fontFamily: "'Outfit', sans-serif",
            fontSize: 24, 
            fontWeight: 700,
            background: 'var(--accent-gradient)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginTop: 4,
          }}>
            IMPOSTER
          </h2>
        </div>

        {/* Connection status */}
        {!connected && (
          <div className="alert alert-error fade-in">
            <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }}></span>
            <span>Qayta ulanmoqda...</span>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="alert alert-error fade-in">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {/* Status bar */}
        <div className="status-bar">
          <span className={`status-dot ${status}`}></span>
          <span className="status-text">{statusLabels[status]}</span>
          <span style={{ marginLeft: 'auto', fontSize: 13, color: 'var(--text-muted)' }}>
            👥 {players.length}
          </span>
        </div>

        {/* Main card */}
        <div className="card card-wide">
          
          {/* ===== WAITING STATE ===== */}
          {status === 'waiting' && (
            <>
              <div className="section-title">📋 Linkni ulashing</div>
              <div className="copy-link-container">
                <input
                  className="copy-link-input"
                  value={typeof window !== 'undefined' ? window.location.href : ''}
                  readOnly
                  id="room-link"
                />
                <button
                  className={`copy-btn ${copied ? 'copied' : ''}`}
                  onClick={handleCopyLink}
                  id="copy-link-btn"
                >
                  {copied ? '✅' : '📋'}
                </button>
              </div>
              
              {copied && (
                <div className="alert alert-success fade-in" style={{ marginBottom: 0 }}>
                  <span>✅</span>
                  <span>Link nusxalandi!</span>
                </div>
              )}

              <div className="divider"></div>

              <div className="section-title">👥 Ishtirokchilar ({players.length})</div>
              <div className="players-grid">
                {players.map((player, index) => (
                  <div
                    key={player.id}
                    className={`player-item fade-in ${player.isHost ? 'is-host' : ''} ${player.id === currentPlayerId ? 'is-you' : ''}`}
                  >
                    <div className={`player-avatar avatar-${index % 10}`}>
                      {player.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="player-name">{player.name}</span>
                    {player.isHost && <span className="player-badge badge-host">👑 Host</span>}
                    {player.id === currentPlayerId && <span className="player-badge badge-you">Siz</span>}
                  </div>
                ))}
              </div>

              {players.length < 3 && (
                <div className="alert alert-info" style={{ marginTop: 8 }}>
                  <span>ℹ️</span>
                  <span>Yana kamida {3 - players.length} ta ishtirokchi kerak</span>
                </div>
              )}

              {isHost && (
                <button
                  id="start-game-btn"
                  className="btn btn-primary btn-block btn-lg"
                  onClick={handleStartGame}
                  disabled={!canStart}
                  style={{ marginTop: 16 }}
                >
                  🎮 O&apos;yinni boshlash
                </button>
              )}

              {!isHost && (
                <div className="alert alert-info" style={{ marginTop: 8 }}>
                  <span>⏳</span>
                  <span>Host o&apos;yinni boshlashini kuting...</span>
                </div>
              )}
            </>
          )}

          {/* ===== PLAYING STATE ===== */}
          {status === 'playing' && (
            <>
              {/* Word display */}
              <div className="word-container">
                <div className="word-label">Sizning so&apos;zingiz</div>
                {showWord ? (
                  <>
                    <div className={`word-text ${myWord === '🕵️ IMPOSTER' ? 'imposter' : ''}`}>
                      {myWord || '...'}
                    </div>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setShowWord(false)}
                      style={{ marginTop: 16 }}
                    >
                      🙈 Yashirish
                    </button>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 48, marginBottom: 8 }}>🔒</div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => setShowWord(true)}
                      id="show-word-btn"
                    >
                      👁️ So&apos;zni ko&apos;rish
                    </button>
                  </>
                )}
                <p className="word-warning">
                  ⚠️ Boshqalarga ko&apos;rsatmang!
                </p>
              </div>

              <div className="divider"></div>

              <div className="section-title">👥 Ishtirokchilar ({players.length})</div>
              <div className="players-grid">
                {players.map((player, index) => (
                  <div
                    key={player.id}
                    className={`player-item ${player.id === currentPlayerId ? 'is-you' : ''}`}
                  >
                    <div className={`player-avatar avatar-${index % 10}`}>
                      {player.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="player-name">{player.name}</span>
                    {player.id === currentPlayerId && <span className="player-badge badge-you">Siz</span>}
                  </div>
                ))}
              </div>

              <div className="divider"></div>

              <div className="alert alert-info">
                <span>💬</span>
                <span>Endi navbatma-navbat so&apos;z haqida gapiring. So&apos;zni aytmang!</span>
              </div>

              {canStartVoting && (
                <button
                  id="start-voting-btn"
                  className="btn btn-warning btn-block btn-lg"
                  onClick={handleStartVoting}
                  style={{ marginTop: 8 }}
                >
                  🗳️ Ovoz berishni boshlash
                </button>
              )}

              {!isHost && (
                <div className="alert alert-info" style={{ marginTop: 8, marginBottom: 0 }}>
                  <span>⏳</span>
                  <span>Host ovoz berishni boshlashini kuting...</span>
                </div>
              )}
            </>
          )}

          {/* ===== VOTING STATE ===== */}
          {status === 'voting' && (
            <>
              <div className="section-title">🗳️ Imposter kimligini tanlang</div>

              {hasVoted && (
                <div className="alert alert-success fade-in">
                  <span>✅</span>
                  <span>Ovozingiz qabul qilindi!</span>
                </div>
              )}

              {/* Vote progress */}
              <div className="vote-progress">
                <div className="vote-progress-bar">
                  <div 
                    className="vote-progress-fill"
                    style={{ width: `${(room.votedCount / room.totalPlayers) * 100}%` }}
                  ></div>
                </div>
                <div className="vote-progress-text">
                  {room.votedCount} / {room.totalPlayers} ovoz berildi
                </div>
              </div>

              <div className="players-grid">
                {players.map((player, index) => {
                  const isMe = player.id === currentPlayerId;
                  return (
                    <div
                      key={player.id}
                      className={`player-item ${isMe ? 'is-you' : ''} ${selectedVote === player.id ? 'is-host' : ''} ${player.votedFor ? 'voted' : ''}`}
                    >
                      <div className={`player-avatar avatar-${index % 10}`}>
                        {player.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="player-name">
                        {player.name}
                        {isMe && <span style={{ color: 'var(--text-muted)', fontSize: 12, marginLeft: 6 }}>(Siz)</span>}
                      </span>
                      {player.votedFor && (
                        <span style={{ fontSize: 12, color: 'var(--success)' }}>✅</span>
                      )}
                      {!isMe && !hasVoted && (
                        <button
                          className={`vote-btn ${selectedVote === player.id ? 'selected' : ''}`}
                          onClick={() => handleVote(player.id)}
                          disabled={hasVoted || loading}
                        >
                          Ovoz berish
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {!hasVoted && (
                <div className="alert alert-info" style={{ marginTop: 8, marginBottom: 0 }}>
                  <span>👆</span>
                  <span>Imposter deb o&apos;ylagan ishtirokchiga ovoz bering</span>
                </div>
              )}
            </>
          )}

          {/* ===== FINISHED STATE ===== */}
          {status === 'finished' && (
            <>
              <div className="results-container">
                {gameResult?.imposterCaught ? (
                  <>
                    <div className="result-icon">🎉</div>
                    <div className="result-title success">Imposter topildi!</div>
                    <div className="result-subtitle">O&apos;yinchilar g&apos;alaba qozondi!</div>
                  </>
                ) : (
                  <>
                    <div className="result-icon">😈</div>
                    <div className="result-title failure">Imposter qutuldi!</div>
                    <div className="result-subtitle">Imposter g&apos;alaba qozondi!</div>
                  </>
                )}

                {room.word && (
                  <div className="result-word">
                    <span>📝</span>
                    <span>So&apos;z: <strong>{room.word}</strong></span>
                  </div>
                )}
              </div>

              <div className="divider"></div>

              <div className="section-title">📊 Natijalar</div>
              <div className="players-grid">
                {players
                  .sort((a, b) => b.votesReceived - a.votesReceived)
                  .map((player, index) => {
                    const isImposter = player.id === room.imposterId;
                    const isEliminated = player.isEliminated;
                    const isMe = player.id === currentPlayerId;
                    return (
                      <div
                        key={player.id}
                        className={`player-item fade-in ${isEliminated ? 'eliminated' : ''} ${isMe ? 'is-you' : ''}`}
                        style={{ animationDelay: `${index * 0.1}s` }}
                      >
                        <div className={`player-avatar avatar-${players.findIndex(p => p.id === player.id) % 10}`}>
                          {isImposter ? '🕵️' : player.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="player-name">
                          {player.name}
                          {isMe && <span style={{ color: 'var(--text-muted)', fontSize: 12, marginLeft: 4 }}>(Siz)</span>}
                        </span>
                        
                        {isImposter && <span className="player-badge badge-imposter">🕵️ Imposter</span>}
                        {!isImposter && <span className="player-badge badge-player">✅ O&apos;yinchi</span>}
                        {isEliminated && <span className="player-badge badge-eliminated">❌ Chiqarildi</span>}
                        
                        <span className="votes-count">{player.votesReceived} ovoz</span>
                      </div>
                    );
                  })}
              </div>

              <div className="divider"></div>

              {isHost ? (
                <button
                  id="restart-game-btn"
                  className="btn btn-success btn-block btn-lg"
                  onClick={handleStartGame}
                  style={{ marginTop: 8 }}
                >
                  🔁 Yangi raund boshlash
                </button>
              ) : (
                <div className="alert alert-info" style={{ marginTop: 8, marginBottom: 8, textAlign: 'center' }}>
                  <span>⏳</span>
                  <span>Host yangi raund boshlashini kuting...</span>
                </div>
              )}

              <button
                className="btn btn-outline btn-block"
                onClick={() => router.push('/')}
                style={{ marginTop: 8 }}
              >
                🏠 Bosh sahifaga qaytish
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
