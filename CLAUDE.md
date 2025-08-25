# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Starting the Application
- `npm run dev` - Start both backend and frontend in development mode concurrently
- `npm run server` - Start only the backend server (port 3001)
- `npm run client` - Start only the React frontend (port 3000)
- `npm start` - Start production server
- `npm run build` - Build React frontend for production

### Testing
- `cd client && npm test` - Run React tests with Jest

### Database Setup
- `psql -d nex_dungeon -f server/db/schema.sql` - Load database schema

## Architecture Overview

### Full-Stack Structure
This is a real-time multiplayer AI-generated dungeon game with a React frontend and Node.js backend. The architecture supports persistent multiplayer sessions with AI content generation.

### Backend (Node.js/Express)
- **Main Server**: `server/index.js` - Express app with Socket.io integration, CORS configured for development
- **Database**: PostgreSQL with connection pooling via `server/db/connection.js`
- **Authentication**: JWT-based auth with middleware at `server/middleware/auth.js`
- **API Routes**: 
  - `/api/auth/*` - User registration/login
  - `/api/game/*` - Game mechanics (movement, location/NPC generation, interactions)
- **AI Integration**: `server/services/ollamaService.js` - Interfaces with local Ollama (llama3.2 model)
- **Real-time**: `server/socket/socketHandler.js` - WebSocket events for multiplayer

### Frontend (React + TypeScript)
- **State Management**: React Context API with two main contexts:
  - `AuthContext` - User authentication and player data
  - `GameContext` - Game state, real-time updates, location/NPC data
- **Component Structure**:
  - `components/Auth/*` - Login/registration forms
  - `components/Game/*` - Main game interface with separate panels
- **Services**: 
  - `services/api.ts` - HTTP API client with auth headers
  - `services/socket.ts` - Socket.io client wrapper with event handling

### Database Schema
- **users** - Account authentication  
- **players** - Character stats, inventory (JSONB), current location
- **locations** - World geography with connections (JSONB for directional links)
- **npcs** - AI-generated characters with dialogue state
- **game_objects** - Items and interactive objects
- **game_events** - Action logging and history

### Real-time Communication
WebSocket events handle multiplayer synchronization:
- Player movement triggers location updates for all players in area
- Chat messages broadcast to location-based channels
- NPC interactions and AI generation results shared in real-time

### AI Content Generation
- Ollama integration generates locations, NPCs, and objects based on contextual prompts
- Generated content includes bidirectional location connections
- AI responses stored with generation metadata for performance tracking

## Environment Configuration

### Required Environment Variables
- **Server**: Database connection (DATABASE_URL), JWT secret, Ollama URL, port configuration
- **Client**: API endpoint configuration (REACT_APP_API_URL, REACT_APP_SOCKET_URL)

### Port Configuration
- Backend runs on port 3001 (changed from 5000 due to macOS conflicts)
- Frontend development server on port 3000
- Ollama service expected on port 11434

## Key Implementation Details

### Real-time State Synchronization
The `GameContext` uses `useReducer` with socket event listeners. Critical implementation:
- `loadLocation` function is memoized with `useCallback` to prevent infinite re-renders
- Message IDs use compound keys to avoid React key duplication errors

### Location Generation
AI-generated locations create proper bidirectional connections in the database. The system ensures new areas are accessible and properly linked to existing geography.

### Authentication Flow
JWT tokens stored in localStorage, automatically included in API requests and WebSocket connections. Player data synchronized between auth and game contexts.

### Database Interaction
Uses parameterized queries with pg connection pooling. JSONB fields store complex data (inventory, stats, connections) for flexibility.

## Common Development Tasks

### Adding New Game Actions
1. Add API endpoint in `server/routes/game.js`
2. Add corresponding method in `client/src/contexts/GameContext.tsx`  
3. Update UI components to call the new action
4. Add WebSocket events if real-time updates needed

### Extending AI Generation
Modify prompts in `server/services/ollamaService.js` and add new generation endpoints in game routes. All AI generations are logged in `ai_generations` table.

### Database Schema Changes
Update `server/db/schema.sql` and migrate existing data. Remember to update TypeScript interfaces in `client/src/types/index.ts`.