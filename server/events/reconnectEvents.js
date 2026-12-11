//server/events/reconnectEvents.js
//復帰処理担当


const { handleRoundEnd } = require('../gameManager');
const { TURN_TIME_LIMIT } = require('../../shared/config');

function setupReconnectEvents(socket, io, rooms, games) {

    //待機室復帰処理
  socket.on('rejoin_waiting_room', (data) => {
   try {
    const { roomId, userId } = data || {};
    console.log(`[Reconnect] rejoin_waiting_room: ${userId} → ${roomId}`);
    
    const room = rooms.get(roomId);
    
    if (!room) {
      socket.emit('rejoin_failed', { 
        message: 'ルームが見つかりません（既にゲームが開始された可能性があります）' 
      });
      return;
    }
    
    // プレイヤーを検索
    const playerIndex = room.players.findIndex(p => p.userId === userId);
    
    if (playerIndex === -1) {
      socket.emit('rejoin_failed', { 
        message: 'プレイヤー情報が見つかりません' 
      });
      return;
    }
    
    // socket.id を更新（リロード後の新しい socket）
    room.players[playerIndex].id = socket.id;
    socket.join(roomId);
    socket.roomId = roomId;
    
    // 成功通知
    socket.emit('rejoin_waiting_success', {
      roomId,
      players: room.players.map(p => p.name),
      isFull: room.players.length === 3
    });
    
    // 全員に更新通知
    io.to(roomId).emit('room_update', {
      roomId,
      players: room.players,
      isFull: room.players.length === 3
    });
    
       console.log(`[Reconnect] Player ${userId} rejoined waiting room`);
   } catch (err) {
    console.error('[Reconnect] rejoin_waiting_room error:', err);
    socket.emit('rejoin_failed', { message: '復帰に失敗しました' });
   }
  });

  

  // リロード後の復帰処理
    socket.on('rejoin_game', (data) => {
   try {
    const { roomId, userId } = data || {};
    console.log(`[Reconnect] rejoin_game: ${userId} → ${roomId}`);

    if (!userId) {
      socket.emit('rejoin_failed', { message: 'プレイヤー情報が見つかりません' });
      return;
    }
    
    // userId で全ゲームから検索
    let targetRoomId = null;
    let playerIndex = -1;
    let disconnectInfo = null;
    
    for (const [gameRoomId, gameState] of games.entries()) {
      if (!gameState.disconnectedPlayers) continue;
      
      const info = gameState.disconnectedPlayers[userId];
            if (info) {
        targetRoomId = gameRoomId;
        playerIndex = info.playerIndex;
        disconnectInfo = info;
        break;
      }
    }

    // 切断検知より先に再接続した場合（まだ代理Botに切り替わっていない）は、
    // 今そのユーザーが参加中のゲームを探して socket を差し替える
    if (!targetRoomId) {
      for (const [gameRoomId, gameState] of games.entries()) {
        if (gameState.isGameOver) continue;
        const idx = gameState.players.findIndex(p => !p.isBot && p.userId === userId);
        if (idx !== -1) {
          targetRoomId = gameRoomId;
          playerIndex = idx;
          disconnectInfo = {
            playerIndex: idx,
            originalName: gameState.players[idx].name,
            buyIn: gameState.players[idx].buyIn
          };
          break;
        }
      }
    }
    
    if (!targetRoomId || playerIndex === -1) {
      socket.emit('rejoin_failed', { 
        message: 'プレイヤー情報が見つかりません' 
      });
      return;
    }
    
    const gameState = games.get(targetRoomId);
    
    // 代理botを元のプレイヤーに戻す
        const restoredPlayer = {
      id: socket.id,
      name: disconnectInfo.originalName,
      userId: userId,
      isBot: false,
      buyIn: disconnectInfo.buyIn
    };

    gameState.players[playerIndex] = restoredPlayer;
    const room = rooms.get(targetRoomId);
    if (room) room.players[playerIndex] = restoredPlayer; // rooms 側も戻す
    if (gameState.disconnectedPlayers) {
      delete gameState.disconnectedPlayers[userId];
    }
    
    socket.join(targetRoomId);
    socket.roomId = targetRoomId; // 再度切断されたときに検知できるようにする

    // タイマー残り時間を計算
    let timeRemaining = 0;
    let timeLimit = TURN_TIME_LIMIT;
    
    if (gameState.turnTimerEndTime) {
      const now = Date.now();
      const remaining = gameState.turnTimerEndTime - now;
      timeRemaining = Math.max(0, Math.ceil(remaining / 1000));
    }
    
    // 成功を通知
    socket.emit('rejoin_success', {
      roomId: targetRoomId,
      playerIndex,
      gameState: {
        hand: gameState.hands[playerIndex],
        fieldCards: gameState.fieldCards,
        scores: gameState.scores,
        currentMultiplier: gameState.currentMultiplier,
        turnIndex: gameState.turnIndex,
        setTurnIndex: gameState.setTurnIndex,
        playerSelections: gameState.playerSelections,
        players: gameState.players.map(p => p.name),
        opponentHands: gameState.hands.map((hand, idx) => {
          if (idx === playerIndex) return [];
          return hand.map(() => ({ visible: false }));
        }),
        wins: gameState.wins || [0, 0, 0],
        timeRemaining: timeRemaining,
        timeLimit: timeLimit
      }
    });

    // 全員に復帰通知
    io.to(targetRoomId).emit('player_reconnected', {
      playerIndex,
      playerName: disconnectInfo.originalName
    });

    // 全員選択済みなら次のターンに進む
    if (gameState.playerSelections.every(Boolean)) {
      handleRoundEnd(io, games, targetRoomId, gameState, rooms);
    }
   } catch (err) {
    console.error('[Reconnect] rejoin_game error:', err);
    socket.emit('rejoin_failed', { message: '復帰に失敗しました' });
   }
  });
}

module.exports = { setupReconnectEvents };
