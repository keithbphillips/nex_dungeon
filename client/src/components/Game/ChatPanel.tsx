import React, { useState, useRef, useEffect } from 'react';
import { useGame } from '../../contexts/GameContext';

const ChatPanel: React.FC = () => {
  const [message, setMessage] = useState('');
  const [selectedNpc, setSelectedNpc] = useState<number | null>(null);
  const { messages, sendChatMessage, talkToNPC, npcs, isConnected } = useGame();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!message.trim()) return;

    if (selectedNpc) {
      await talkToNPC(selectedNpc, message);
      setSelectedNpc(null);
    } else {
      sendChatMessage(message);
    }
    
    setMessage('');
    inputRef.current?.focus();
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getMessageClass = (type: string) => {
    switch (type) {
      case 'system':
        return 'message system-message';
      case 'action':
        return 'message action-message';
      default:
        return 'message chat-message';
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <h3>Communication</h3>
        <div className="connection-status">
          <span className={`status-indicator ${isConnected ? 'connected' : 'disconnected'}`}>
            {isConnected ? '●' : '○'}
          </span>
          <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
        </div>
      </div>

      {npcs.length > 0 && (
        <div className="npc-selector">
          <label htmlFor="npc-select">Talk to:</label>
          <select 
            id="npc-select"
            value={selectedNpc || ''}
            onChange={(e) => setSelectedNpc(e.target.value ? parseInt(e.target.value) : null)}
          >
            <option value="">Players (Chat)</option>
            {npcs.map((npc) => (
              <option key={npc.id} value={npc.id}>
                {npc.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="messages-container">
        <div className="messages">
          {messages.map((msg, index) => (
            <div key={`${msg.id}-${index}-${msg.timestamp}`} className={getMessageClass(msg.type)}>
              <div className="message-header">
                <span className="username">{msg.username}</span>
                <span className="timestamp">{formatTimestamp(msg.timestamp)}</span>
              </div>
              <div className="message-content">{msg.message}</div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="message-form">
        <div className="input-container">
          <input
            ref={inputRef}
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={selectedNpc 
              ? `Talk to ${npcs.find(npc => npc.id === selectedNpc)?.name}...` 
              : 'Type a message...'
            }
            disabled={!isConnected}
            maxLength={500}
          />
          <button 
            type="submit" 
            disabled={!message.trim() || !isConnected}
            className="send-btn"
          >
            Send
          </button>
        </div>
        
        {selectedNpc && (
          <div className="npc-chat-indicator">
            Speaking with {npcs.find(npc => npc.id === selectedNpc)?.name}
            <button 
              type="button" 
              onClick={() => setSelectedNpc(null)}
              className="cancel-npc-btn"
            >
              Cancel
            </button>
          </div>
        )}
        
        <div className="message-counter">
          {message.length}/500
        </div>
      </form>
    </div>
  );
};

export default ChatPanel;