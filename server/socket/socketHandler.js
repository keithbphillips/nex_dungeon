const jwt = require('jsonwebtoken');
const db = require('../db/connection');

const socketHandler = (io) => {
  const authenticateSocket = async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.userId;
      socket.username = decoded.username;
      
      const playerResult = await db.query(
        'SELECT id, current_location_id FROM players WHERE user_id = $1',
        [decoded.userId]
      );
      
      if (playerResult.rows.length > 0) {
        socket.playerId = playerResult.rows[0].id;
        socket.locationId = playerResult.rows[0].current_location_id;
        socket.join(`location_${socket.locationId}`);
      }
      
      next();
    } catch (err) {
      next(new Error('Authentication error'));
    }
  };

  io.use(authenticateSocket);

  io.on('connection', async (socket) => {
    console.log(`Player ${socket.username} connected`);
    
    await db.query(
      'UPDATE players SET is_online = TRUE WHERE user_id = $1',
      [socket.userId]
    );

    // Only notify OTHER players in the location about the new arrival
    socket.to(`location_${socket.locationId}`).emit('playerJoined', {
      username: socket.username,
      playerId: socket.playerId,
      message: `${socket.username} has entered the area`
    });

    socket.on('sendMessage', async (data) => {
      try {
        const { message, type = 'chat' } = data;
        
        if (!message || message.trim().length === 0) return;

        await db.query(
          'INSERT INTO player_interactions (from_player_id, interaction_type, message, location_id) VALUES ($1, $2, $3, $4)',
          [socket.playerId, type, message.trim(), socket.locationId]
        );

        const messageData = {
          id: Date.now(),
          username: socket.username,
          playerId: socket.playerId,
          message: message.trim(),
          type: type,
          timestamp: new Date().toISOString(),
          locationId: socket.locationId
        };

        io.to(`location_${socket.locationId}`).emit('newMessage', messageData);
      } catch (error) {
        console.error('Send message error:', error);
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    socket.on('playerAction', async (data) => {
      try {
        const { action, target, details } = data;
        
        await db.query(
          'INSERT INTO game_events (player_id, event_type, event_data, location_id) VALUES ($1, $2, $3, $4)',
          [socket.playerId, 'action', JSON.stringify({ action, target, details }), socket.locationId]
        );

        const actionData = {
          username: socket.username,
          playerId: socket.playerId,
          action: action,
          target: target,
          details: details,
          timestamp: new Date().toISOString()
        };

        socket.to(`location_${socket.locationId}`).emit('playerAction', actionData);
      } catch (error) {
        console.error('Player action error:', error);
        socket.emit('error', { message: 'Failed to process action' });
      }
    });

    socket.on('movePlayer', async (data) => {
      try {
        const { newLocationId } = data;
        
        // Only broadcast to OTHER players, not the moving player themselves
        if (socket.locationId) {
          socket.leave(`location_${socket.locationId}`);
          socket.to(`location_${socket.locationId}`).emit('playerLeft', {
            username: socket.username,
            playerId: socket.playerId,
            message: `${socket.username} has left the area`
          });
        }

        socket.locationId = newLocationId;
        socket.join(`location_${newLocationId}`);
        
        // Only notify OTHER players in the new location
        socket.to(`location_${newLocationId}`).emit('playerJoined', {
          username: socket.username,
          playerId: socket.playerId,
          message: `${socket.username} has entered the area`
        });

        socket.emit('locationChanged', { locationId: newLocationId });
      } catch (error) {
        console.error('Move player error:', error);
        socket.emit('error', { message: 'Failed to move player' });
      }
    });

    socket.on('requestLocationUpdate', async () => {
      try {
        const playersResult = await db.query(
          'SELECT p.id, p.name, p.level, u.username FROM players p JOIN users u ON p.user_id = u.id WHERE p.current_location_id = $1 AND p.is_online = TRUE AND p.user_id != $2',
          [socket.locationId, socket.userId]
        );

        socket.emit('locationUpdate', {
          otherPlayers: playersResult.rows,
          locationId: socket.locationId
        });
      } catch (error) {
        console.error('Location update error:', error);
        socket.emit('error', { message: 'Failed to get location update' });
      }
    });

    socket.on('disconnect', async () => {
      console.log(`Player ${socket.username} disconnected`);
      
      try {
        await db.query(
          'UPDATE players SET is_online = FALSE WHERE user_id = $1',
          [socket.userId]
        );

        if (socket.locationId) {
          // Only notify OTHER players about the disconnection
          socket.to(`location_${socket.locationId}`).emit('playerLeft', {
            username: socket.username,
            playerId: socket.playerId,
            message: `${socket.username} has disconnected`
          });
        }
      } catch (error) {
        console.error('Disconnect cleanup error:', error);
      }
    });
  });
};

module.exports = socketHandler;