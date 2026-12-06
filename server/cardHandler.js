// server/cardHandler.js
// カード出す処理、JOKER制限チェック、カード選択の管理担当

const { botAutoPlay } = require('./bot/botPlayer');
const { CARD_REVEAL_DELAY_MS } = require('../shared/config');

/**
 * カード出す処理（同時プレイ版）
 */
function handlePlayCard(io, games, socket, data, handleRoundEndCallback) {
  const { roomId, cardIndex } = data;
  const gameState = games.get(roomId);
  
  if (!gameState) {
    console.error('[Game] Game not found:', roomId);
    return;
  }
  
  const playerIndex = gameState.players.findIndex(p => p.id === socket.id);
  
  if (playerIndex === -1) {
    console.error('[Game] Player not found');
    return;
  }
  
  // すでに選択済みの場合は無視
  if (gameState.playerSelections[playerIndex]) {
    console.error('[Game] Player already selected');
    return;
  }

  // 手札からカードを取り出す
  const hand = gameState.hands[playerIndex];

  // cardIndex が整数で、手札の範囲内かチェック（不正な値だと card が undefined になる）
  if (!Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= hand.length) {
    console.error('[Game] Invalid cardIndex:', cardIndex);
    socket.emit('error', { message: '不正なカードが選択されました' });
    return;
  }

  const card = hand[cardIndex];

  // サーバー側でJOKER制限チェック
  if (card.rank && card.rank.startsWith('JOKER') && gameState.setTurnIndex === 0) {
    console.error('[Game] JOKER cannot be played in first turn of set');
    socket.emit('error', { message: 'JOKERはセットの1ターン目に出せません' });
    return;
  }

  gameState.hands[playerIndex].splice(cardIndex, 1);
  gameState.fieldCards[playerIndex] = card;
  gameState.playerSelections[playerIndex] = true;
  
  console.log(`[Game] Player ${playerIndex} played:`, card);


  

  // 選択状態を送信
  console.log('[cardHandler] Sending turn_update:', {
  currentMultiplier: gameState.currentMultiplier,
  scores: gameState.scores,
  playerSelections: gameState.playerSelections,
  setTurnIndex: gameState.setTurnIndex
});
  io.to(roomId).emit('turn_update', {
    currentMultiplier: gameState.currentMultiplier,
    scores: gameState.scores,
    playerSelections: gameState.playerSelections,
    setTurnIndex: gameState.setTurnIndex
  });
  
  // 全員選択したか確認
  if (gameState.playerSelections.every(Boolean)) {
  //最新の gameState を取得
    const currentGameState = games.get(roomId);
    if (!currentGameState) {
      console.error('[cardHandler] gameState disappeared');
      return;
    }
    console.log('[Game] All players selected, revealing cards');
    //場札と一緒にプレイヤーの手札も送信
    currentGameState.players.forEach((player, idx) => {
      console.log(`[Game] Sending to ${player.id}:`, {
        fieldCards: currentGameState.fieldCards,
        hand: currentGameState.hands[idx]
      });
      
      io.to(player.id).emit('cards_revealed', {
        fieldCards: currentGameState.fieldCards,
        hand: currentGameState.hands[idx]
      });
    });
    setTimeout(() => {
      const finalGameState = games.get(roomId);
      if (!finalGameState) {
        console.error('[cardHandler] gameState disappeared in setTimeout');
        return;
      }
      
      handleRoundEndCallback(io, games, roomId, finalGameState);
    }, CARD_REVEAL_DELAY_MS);
  }
}

module.exports = {
  handlePlayCard
};
