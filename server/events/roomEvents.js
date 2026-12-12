// server/events/roomEvents.js
//ルーム参加担当

const { handleJoinRoom } = require('../roomManager');
const { startGame } = require('../gameManager');
const { handleMultiRoomJoin } = require('../utils/multiRoomHandler');
const { 
  handleCreateCustomRoom,
  handleGetCustomRooms,
  handleJoinCustomRoom 
} = require('../utils/customRoomHandler');

// 処理中のユーザー（同じユーザーの参加・キャンセルを同時に走らせない）
const processingUsers = new Set();

/**
 * 参加・キャンセル系ハンドラーの共通ラッパー
 * - 同じユーザーの二重実行を防ぐ
 * - 例外が出ても callback を必ず返す
 */
function withUserLock(handler) {
  return async (data, callback) => {
    const cb = typeof callback === 'function' ? callback : () => {};
    const userId = data?.userId;

    if (!userId || processingUsers.has(userId)) {
      cb({ success: false, error: '処理中です。少し待ってからお試しください' });
      return;
    }

    processingUsers.add(userId);
    try {
      await handler(data, cb);
    } catch (err) {
      console.error('[RoomEvents] handler error:', err);
      cb({ success: false, error: 'サーバーエラーが発生しました' });
    } finally {
      processingUsers.delete(userId);
    }
  };
}



function setupRoomEvents(socket, io, rooms, games) {
  // 通常ルーム参加
    socket.on('join_room', (data) => {
    try {
      handleJoinRoom(
        io, 
        rooms, 
        games, 
        socket, 
        data, 
        (roomId, room) => startGame(io, games, roomId, room, rooms)
      );
    } catch (err) {
      console.error('[RoomEvents] join_room error:', err);
      socket.emit('error', { message: '部屋に参加できませんでした' });
    }
  });
  
  // マルチルーム参加
socket.on('join_multi_room', withUserLock(async (data, callback) => {
    await handleMultiRoomJoin(socket, io, rooms, games, data, callback);
  }));

  
 // カスタム部屋作成
socket.on('create_custom_room', withUserLock(async (data, callback) => {
    await handleCreateCustomRoom(socket, io, rooms, data, callback);
  }));
  
  // カスタム部屋一覧取得
    socket.on('get_custom_rooms', (callback) => {
    if (typeof callback !== 'function') return;
    try {
      handleGetCustomRooms(rooms, callback);
    } catch (err) {
      console.error('[RoomEvents] get_custom_rooms error:', err);
      callback({ success: false, error: 'サーバーエラーが発生しました', rooms: [] });
    }
  });

  
  // カスタム部屋参加
socket.on('join_custom_room', withUserLock(async (data, callback) => {
    await handleJoinCustomRoom(socket, io, rooms, games, data, callback);
  }));


  
  // マッチングキャンセル
socket.on('cancel_matching', withUserLock(async (data, callback) => {
    const { handleCancelMatching } = require('../utils/matchingUtils');
    await handleCancelMatching(socket, io, rooms, data, callback);
  }));
}

module.exports = { setupRoomEvents };
