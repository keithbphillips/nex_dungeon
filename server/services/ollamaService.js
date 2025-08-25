const axios = require('axios');

class OllamaService {
  constructor() {
    this.baseUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    this.model = 'llama3.2';
  }

  async generateContent(prompt, type = 'general') {
    try {
      const response = await axios.post(`${this.baseUrl}/api/generate`, {
        model: this.model,
        prompt: prompt,
        stream: false
      });

      if (response.data && response.data.response) {
        return {
          success: true,
          content: response.data.response.trim(),
          tokens: response.data.eval_count || 0
        };
      }

      return {
        success: false,
        error: 'No response from Ollama'
      };
    } catch (error) {
      console.error('Ollama generation error:', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  async generateLocation(playerLevel = 1, theme = 'dungeon') {
    const prompt = `Generate a detailed dungeon location for a fantasy adventure game. 
    Player level: ${playerLevel}
    Theme: ${theme}
    
    Provide a JSON response with the following structure:
    {
      "name": "Location Name",
      "description": "Detailed description of the location (2-3 sentences)",
      "type": "room/corridor/chamber/stairs",
      "environment": {
        "lighting": "dim/bright/dark",
        "temperature": "cold/warm/hot",
        "sounds": "description of ambient sounds",
        "smell": "description of scents"
      },
      "exits": ["north", "south", "east", "west"],
      "hazards": ["description of any dangers"],
      "treasures": ["description of any valuable items"]
    }
    
    Make it atmospheric and engaging. Only respond with valid JSON.`;

    const result = await this.generateContent(prompt, 'location');
    
    if (result.success) {
      try {
        const locationData = JSON.parse(result.content);
        return {
          success: true,
          location: locationData,
          tokens: result.tokens
        };
      } catch (parseError) {
        return {
          success: false,
          error: 'Failed to parse location JSON'
        };
      }
    }

    return result;
  }

  async generateNPC(locationDescription, playerLevel = 1) {
    const prompt = `Generate an NPC (Non-Player Character) for a fantasy dungeon game.
    Location: ${locationDescription}
    Player Level: ${playerLevel}
    
    Provide a JSON response with the following structure:
    {
      "name": "NPC Name",
      "description": "Physical description of the NPC (2-3 sentences)",
      "personality": "Brief personality traits",
      "occupation": "What they do or their role",
      "dialogue": {
        "greeting": "What they say when first met",
        "idle": ["array of things they might say when talked to"],
        "farewell": "What they say when leaving conversation"
      },
      "stats": {
        "health": 50,
        "level": ${Math.max(1, playerLevel + Math.floor(Math.random() * 3) - 1)},
        "hostile": ${Math.random() < 0.4 ? 'true' : 'false'}
      },
      "inventory": ["items they might have"]
    }
    
    Make the NPC interesting and fitting for the location. If hostile=true, make them a monster, bandit, or dangerous creature appropriate for combat. If hostile=false, make them friendly, neutral, or a potential ally/merchant. Adjust their health based on their level (level * 25 + 25). Only respond with valid JSON.`;

    const result = await this.generateContent(prompt, 'npc');
    
    if (result.success) {
      try {
        const npcData = JSON.parse(result.content);
        return {
          success: true,
          npc: npcData,
          tokens: result.tokens
        };
      } catch (parseError) {
        return {
          success: false,
          error: 'Failed to parse NPC JSON'
        };
      }
    }

    return result;
  }

  async generateObject(locationDescription, objectType = 'random') {
    const prompt = `Generate a game object/item for a fantasy dungeon game.
    Location: ${locationDescription}
    Object Type: ${objectType}
    
    Provide a JSON response with the following structure:
    {
      "name": "Object Name",
      "description": "Detailed description of the object",
      "type": "weapon/armor/consumable/treasure/tool/decorative",
      "properties": {
        "weight": "light/medium/heavy",
        "value": 10,
        "durability": "poor/good/excellent",
        "magical": false,
        "effects": "any special effects or abilities"
      },
      "interactions": ["examine", "take", "use"],
      "flavor_text": "Interesting lore or backstory about the item"
    }
    
    Make it interesting and thematically appropriate. Only respond with valid JSON.`;

    const result = await this.generateContent(prompt, 'object');
    
    if (result.success) {
      try {
        const objectData = JSON.parse(result.content);
        return {
          success: true,
          object: objectData,
          tokens: result.tokens
        };
      } catch (parseError) {
        return {
          success: false,
          error: 'Failed to parse object JSON'
        };
      }
    }

    return result;
  }

  async generateItem(locationDescription, playerLevel = 1, itemType = 'random') {
    const itemTypes = ['weapon', 'armor', 'consumable', 'material', 'tool'];
    const finalType = itemType === 'random' ? itemTypes[Math.floor(Math.random() * itemTypes.length)] : itemType;
    
    const rarities = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    const rarity = rarities[Math.min(Math.floor(Math.random() + playerLevel * 0.1), rarities.length - 1)];
    
    const prompt = `Generate a ${finalType} item for a fantasy RPG game.
    Location: ${locationDescription}
    Player Level: ${playerLevel}
    Item Type: ${finalType}
    Rarity: ${rarity}
    
    Provide a JSON response with the following exact structure:
    {
      "name": "Item Name",
      "description": "Detailed description (2-3 sentences)",
      "type": "${finalType}",
      "category": "specific category like sword/potion/leather_armor",
      "rarity": "${rarity}",
      "stackable": ${finalType === 'consumable' || finalType === 'material'},
      "max_stack": ${finalType === 'consumable' || finalType === 'material' ? 99 : 1},
      "weight": ${Math.floor(Math.random() * 10) + 1},
      "value": ${Math.floor(Math.random() * 100) + 1},
      "properties": {
        ${finalType === 'weapon' ? '"damage": ' + (5 + Math.floor(Math.random() * 10)) + ',' : ''}
        ${finalType === 'armor' ? '"defense": ' + (2 + Math.floor(Math.random() * 8)) + ',' : ''}
        "durability": ${finalType === 'weapon' || finalType === 'armor' ? 100 : 'null'},
        "max_durability": ${finalType === 'weapon' || finalType === 'armor' ? 100 : 'null'}
      },
      "requirements": {
        "level": ${Math.max(1, playerLevel - 2)}
      },
      "effects": []
    }
    
    Make the item thematically appropriate for the location. Only respond with valid JSON.`;

    const result = await this.generateContent(prompt, 'item');
    
    if (result.success) {
      try {
        const itemData = JSON.parse(result.content);
        return {
          success: true,
          item: itemData,
          tokens: result.tokens
        };
      } catch (parseError) {
        console.error('Failed to parse item JSON:', result.content);
        return {
          success: false,
          error: 'Failed to parse item JSON'
        };
      }
    }

    return result;
  }

  async generateDialogue(npcName, npcPersonality, playerMessage, context = {}) {
    const prompt = `You are ${npcName}, an NPC in a fantasy dungeon game.
    Your personality: ${npcPersonality}
    Context: ${JSON.stringify(context)}
    
    The player says: "${playerMessage}"
    
    Respond as ${npcName} would, staying in character. Keep responses concise (1-2 sentences) and engaging. 
    If the player asks about the location, NPCs, or game world, provide helpful information that fits your character.
    
    Only respond with the dialogue text, no additional formatting.`;

    const result = await this.generateContent(prompt, 'dialogue');
    return result;
  }

  async generateContainer(containerType = 'chest', theme = 'dungeon', playerLevel = 1) {
    const prompt = `Generate a ${containerType} for a ${theme} setting for a level ${playerLevel} player.

    Return ONLY a JSON object with this exact structure:
    {
      "name": "container name",
      "description": "detailed description",
      "container_type": "${containerType}",
      "container_capacity": 10,
      "container_weight_limit": 100,
      "weight": 5,
      "value": 20,
      "rarity": "common|uncommon|rare|epic|legendary",
      "items": [
        {
          "name": "item name",
          "description": "item description", 
          "type": "weapon|armor|consumable|material|tool|misc",
          "category": "specific category like 'sword', 'potion', etc",
          "rarity": "common|uncommon|rare|epic|legendary",
          "weight": 1,
          "value": 10,
          "quantity": 1,
          "properties": {
            "damage": 10,
            "defense": 5,
            "durability": 100,
            "max_durability": 100
          }
        }
      ]
    }

    Generate 1-5 appropriate items to place inside the container. Make sure items match the theme and player level.
    For level 1-2 players: basic items, common rarity
    For level 3-5 players: mix of common/uncommon items
    For level 6+ players: include rare items

    Container types:
    - chest: large, heavy, high capacity (15-25 items, 150-300 weight limit)
    - bag: medium, portable (8-15 items, 50-100 weight limit)  
    - backpack: personal storage (10-20 items, 75-150 weight limit)
    - box: small, organized (5-10 items, 25-75 weight limit)
    - barrel: bulk storage (12-20 items, 200-400 weight limit)
    - satchel: compact (6-12 items, 40-80 weight limit)

    Theme examples:
    - dungeon: stone chests, rusty items, magical artifacts
    - forest: wooden containers, herbs, nature items
    - cave: rough containers, gems, mining tools
    - castle: ornate chests, noble items, weapons
    - ruins: ancient containers, mysterious items`;

    const result = await this.generateContent(prompt, 'container');
    return result;
  }

  async checkConnection() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`);
      return {
        success: true,
        models: response.data.models || []
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to connect to Ollama: ${error.message}`
      };
    }
  }
}

module.exports = new OllamaService();