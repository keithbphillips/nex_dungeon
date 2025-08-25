import React, { useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { GameProvider } from './contexts/GameContext';
import LoginForm from './components/Auth/LoginForm';
import RegisterForm from './components/Auth/RegisterForm';
import GameInterface from './components/Game/GameInterface';
import './App.css';

const AppContent: React.FC = () => {
  const [showRegister, setShowRegister] = useState(false);
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="app loading">
        <div className="loading-screen">
          <h1>Nex Dungeon</h1>
          <div className="loading-spinner">Loading...</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="app auth">
        <div className="auth-container">
          <div className="auth-header">
            <h1>Nex Dungeon</h1>
            <p>An AI-Generated Adventure Awaits</p>
          </div>
          
          <div className="auth-form-container">
            {showRegister ? (
              <RegisterForm onSwitchToLogin={() => setShowRegister(false)} />
            ) : (
              <LoginForm onSwitchToRegister={() => setShowRegister(true)} />
            )}
          </div>
          
          <div className="auth-footer">
            <p>Experience dungeons, NPCs, and adventures created by AI</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <GameProvider>
      <div className="app game">
        <GameInterface />
      </div>
    </GameProvider>
  );
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
};

export default App;
