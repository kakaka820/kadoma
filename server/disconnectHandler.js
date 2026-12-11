// server/disconnectHandler.js
// 切断・復帰処理の管理

const { createBotPlayer, BOT_STRATEGIES, botAutoPlay } = require('./bot/botPlayer');
const { RECONNECT_WAIT_TIME } = require('../shared/config');
const { refundRoomFee } = require('./utils/currencyHelper');

/**
 * プレイヤー切断時の処理（ゲーム中）
 * @param {Object} io - Socket.IO インスタンス
 * @param {Map} rooms - ルーム管理Map
 * @param {Map} games - ゲーム状態Map
 * @param {Object} socket - 切断したSocket
 */
function handlePlayerDisconnect(io, rooms, games, socket) {
  console.log('[Disconnect] Player disconnected:', socket.id);

  if (!socket.roomId) return;

  const room = rooms.get(socket.roomId);
  const gameState = games.get(socket.roomId);

  if (!room) return;

  const playerIndex = room.players.findIndex(p => p.id === socket.id);
  if (playerIndex === -1) return;

  // ゲーム中の場合
  if (gameState && !gameState.isGameOver) {
    console.log(`[Disconnect] Player ${playerIndex} disconnected during game`);

    const disconnectedPlayer = room.players[playerIndex];
    
    //代理Botに切り替え
    const botReplacement = createBotPlayer(
      `bot_replacement_${socket.id}`,
      playerIndex + 1,
      BOT_STRATEGIES.RANDOM,
      true
    );

    //追加情報
    botReplacement.isReplacement = true; // ← 代替Bot フラグ
    botReplacement.originalPlayerId = socket.id; // ← 元のプレイヤーID
    botReplacement.originalPlayerName = disconnectedPlayer.name; // ← 元の名前
    botReplacement.disconnectedAt = Date.now(); // ← 切断時刻

    room.players[playerIndex] = botReplacement;
    gameState.players[playerIndex] = botReplacement;

    console.log(`[Disconnect] Replaced Player ${playerIndex} with Bot`);

    // 全員に通知
    io.to(socket.roomId).emit('player_disconnected', {
      playerIndex,
      playerName: disconnectedPlayer.name,
      botName: botReplacement.name
    });

    //まだカード選択してなければ即座に選択
    if (!gameState.playerSelections[playerIndex]) {
      console.log(`[Disconnect] Triggering proxy bot for player ${playerIndex}`);
      // handleRoundEnd を取得
      //handleRoundEnd を wrapper 関数でラップ
      const handleRoundEndWrapper = (io, games, roomId, gameState) => {
        const { handleRoundEnd } = require('./round');
        handleRoundEnd(io, games, roomId, gameState, rooms);
      };
      
      botAutoPlay(
        io, 
        games, 
        socket.roomId, 
        playerIndex, 
        handleRoundEndWrapper, 
        true
      );
    }

    // 復帰待機タイマー（ゲーム終了まで）
    gameState.disconnectedPlayers = gameState.disconnectedPlayers || {};
    console.log(`[Disconnect] Saving disconnectInfo:`, {
  playerIndex,
  originalName: disconnectedPlayer.name,
  userId: disconnectedPlayer.userId,
  disconnectedAt: Date.now()
});
        if (disconnectedPlayer.userId) {
      gameState.disconnectedPlayers[disconnectedPlayer.userId] = {
        playerIndex,
        originalName: disconnectedPlayer.name,
        userId: disconnectedPlayer.userId,
        buyIn: disconnectedPlayer.buyIn,
        disconnectedAt: Date.now(),
        socketId: socket.id
      };
    } else {
      console.warn('[Disconnect] userId がないため復帰情報を保存しません');
    }

  } else {
    // ゲーム前の切断
    const leavingPlayer = room.players[playerIndex];
    room.players = room.players.filter(p => p.id !== socket.id);
    console.log(`[Disconnect] Player removed from waiting room (${room.players.length}/3)`);

    // 差し引き済みなら返金する（ゲームが始まっていない場合のみ）
    if (!gameState && leavingPlayer.deducted && leavingPlayer.buyIn) {
      leavingPlayer.deducted = false; // 二重返金の防止
      refundRoomFee(leavingPlayer.userId, socket.roomId, leavingPlayer.buyIn)
        .then((result) => {
          if (!result.success) {
            console.error('[Disconnect] 返金失敗（要手動補填）:', {
              userId: leavingPlayer.userId,
              amount: leavingPlayer.buyIn,
              error: result.error
            });
          }
        })
        .catch((err) => {
          console.error('[Disconnect] 返金で例外（要手動補填）:', {
            userId: leavingPlayer.userId,
            amount: leavingPlayer.buyIn,
            err
          });
        });
    }

    if (room.players.length === 0) {
      if (room.botTimer) {
        clearTimeout(room.botTimer);
        room.botTimer = null;
      }
      rooms.delete(socket.roomId);
      games.delete(socket.roomId);
      console.log(`[Disconnect] Room ${socket.roomId} deleted`);
    } else {
      // 残っている人に最新の参加者を通知
      io.to(socket.roomId).emit('room_update', {
        roomId: socket.roomId,
        players: room.players,
        isFull: false
      });
    }
  }
}



module.exports = {
  handlePlayerDisconnect,
};