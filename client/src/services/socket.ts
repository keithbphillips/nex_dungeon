import { io, Socket } from 'socket.io-client';
import { GameMessage } from '../types';

class SocketService {
  private socket: Socket | null = null;
  private listeners: { [event: string]: Function[] } = {};

  connect(token: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:5000';
      
      this.socket = io(SOCKET_URL, {
        auth: {
          token: token
        }
      });

      this.socket.on('connect', () => {
        console.log('Connected to game server');
        this.emit('connect', {});
        resolve();
      });

      this.socket.on('disconnect', () => {
        console.log('Disconnected from game server');
        this.emit('disconnect', {});
      });

      this.socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        this.emit('connect_error', error);
        reject(error);
      });

      this.socket.on('newMessage', (message: GameMessage) => {
        this.emit('newMessage', message);
      });

      this.socket.on('playerJoined', (data) => {
        this.emit('playerJoined', data);
      });

      this.socket.on('playerLeft', (data) => {
        this.emit('playerLeft', data);
      });

      this.socket.on('playerAction', (data) => {
        this.emit('playerAction', data);
      });

      this.socket.on('locationChanged', (data) => {
        this.emit('locationChanged', data);
      });

      this.socket.on('locationUpdate', (data) => {
        this.emit('locationUpdate', data);
      });

      this.socket.on('error', (error) => {
        this.emit('error', error);
      });
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.listeners = {};
    }
  }

  sendMessage(message: string, type: 'chat' | 'action' = 'chat'): void {
    if (this.socket) {
      this.socket.emit('sendMessage', { message, type });
    }
  }

  sendPlayerAction(action: string, target?: string, details?: any): void {
    if (this.socket) {
      this.socket.emit('playerAction', { action, target, details });
    }
  }

  notifyPlayerMoved(newLocationId: number): void {
    if (this.socket) {
      this.socket.emit('movePlayer', { newLocationId });
    }
  }

  requestLocationUpdate(): void {
    if (this.socket) {
      this.socket.emit('requestLocationUpdate');
    }
  }

  on(event: string, callback: Function): void {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
  }

  off(event: string, callback: Function): void {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }
  }

  private emit(event: string, data: any): void {
    if (this.listeners[event]) {
      this.listeners[event].forEach(callback => callback(data));
    }
  }

  isConnected(): boolean {
    return this.socket?.connected || false;
  }
}

export default new SocketService();