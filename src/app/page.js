'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getSocket } from '@/lib/socketClient';

export default function HomePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    
    socket.on('connect', () => {
      setConnected(true);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    if (socket.connected) {
      setConnected(true);
    }

    return () => {
      socket.off('connect');
      socket.off('disconnect');
    };
  }, []);

  const handleCreateRoom = () => {
    if (!name.trim()) {
      setError('Iltimos, ismingizni kiriting');
      return;
    }

    if (name.trim().length < 2) {
      setError('Ism kamida 2 ta harf bo\'lishi kerak');
      return;
    }

    if (name.trim().length > 20) {
      setError('Ism 20 ta harfdan oshmasin');
      return;
    }

    setError('');
    setLoading(true);

    const socket = getSocket();
    
    socket.emit('create-room', { hostName: name.trim() }, (response) => {
      setLoading(false);
      
      if (response.error) {
        setError(response.error);
        return;
      }

      // Save player info
      sessionStorage.setItem('playerId', response.playerId);
      sessionStorage.setItem('playerName', name.trim());
      sessionStorage.setItem('isHost', 'true');
      
      router.push(`/room/${response.roomId}`);
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleCreateRoom();
    }
  };

  return (
    <div className="container">
      <div className="slide-up">
        <div className="logo">
          <span className="logo-icon">🎭</span>
          <h1>IMPOSTER</h1>
          <p>So&apos;z o&apos;yini — Do&apos;stlar bilan o&apos;ynang!</p>
        </div>

        <div className="card">
          <div className="section-title">🏠 Yangi xona yaratish</div>
          
          {error && (
            <div className="alert alert-error fade-in">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="player-name">Ismingiz</label>
            <input
              id="player-name"
              type="text"
              className="input"
              placeholder="Ismingizni kiriting..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={20}
              autoComplete="off"
              autoFocus
            />
          </div>

          <button
            id="create-room-btn"
            className="btn btn-primary btn-block btn-lg"
            onClick={handleCreateRoom}
            disabled={loading || !connected}
          >
            {loading ? (
              <>
                <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span>
                <span>Yaratilmoqda...</span>
              </>
            ) : (
              <>
                <span>🚀</span>
                <span>Xona yaratish</span>
              </>
            )}
          </button>

          {!connected && (
            <div className="alert alert-info fade-in" style={{ marginTop: 16 }}>
              <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }}></span>
              <span>Serverga ulanmoqda...</span>
            </div>
          )}

          <div className="divider"></div>

          <div style={{ textAlign: 'center' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, lineHeight: 1.6 }}>
              Xona yarating va linkni do&apos;stlaringizga yuboring.<br />
              Kamida <strong style={{ color: 'var(--accent-secondary)' }}>3 ta</strong> ishtirokchi kerak.
            </p>
          </div>
        </div>

        {/* How to play */}
        <div className="card" style={{ marginTop: 20, maxWidth: 460 }}>
          <div className="section-title">📖 Qanday o&apos;ynaladi?</div>
          <div style={{ display: 'grid', gap: 16 }}>
            {[
              { emoji: '1️⃣', text: "Xona yarating va linkni do'stlaringizga yuboring" },
              { emoji: '2️⃣', text: 'Kamida 3 ta ishtirokchi yig\'ilgach, o\'yinni boshlang' },
              { emoji: '3️⃣', text: 'Har kim o\'z so\'zini ko\'radi (imposter "IMPOSTER" so\'zini ko\'radi)' },
              { emoji: '4️⃣', text: 'Navbatma-navbat so\'z haqida gapirasiz' },
              { emoji: '5️⃣', text: 'Ovoz berish orqali imposterni topishga harakat qiling!' },
            ].map((step, i) => (
              <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <span style={{ fontSize: 20, flexShrink: 0 }}>{step.emoji}</span>
                <span style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.5 }}>{step.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
