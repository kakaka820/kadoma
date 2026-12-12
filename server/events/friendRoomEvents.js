// server/events/friendRoomEvents.js
// フレンド部屋関連のイベント

const {
  handleJoinFriendRoom,
  handleLeaveFriendRoom,
  activeFriendRooms
} = require('../friendRoom');
const { handleDisconnect } = require('../roomManager');

function setupFriendRoomEvents(socket, io, rooms, games) {
  // フレンド部屋参加
    socket.on('join_friend_room', async (data, callback) => {
    const cb = typeof callback === 'function' ? callback : () => {};
    try {
      await handleJoinFriendRoom(io, socket, data || {}, cb, games);
    } catch (err) {
      console.error('[FriendRoom] join error:', err);
      cb({ success: false, error: 'サーバーエラーが発生しました' });
    }
  });

  // フレンド部屋退出
  socket.on('leave_friend_room', (roomId) => {
    try {
      handleLeaveFriendRoom(io, socket, roomId);
    } catch (err) {
      console.error('[FriendRoom] leave error:', err);
    }
  });

  // 切断時の処理（フレンド部屋関連のみ）
    socket.on('disconnect', () => {
    // フレンド部屋から自動退出
    try {
      for (const [roomId, room] of [...activeFriendRooms.entries()]) {
        const player = room.players.find(p => p.socketId === socket.id);
        if (player) {
          handleLeaveFriendRoom(io, socket, roomId);
        }
      }
    } catch (err) {
      console.error('[FriendRoom] disconnect cleanup error:', err);
    }
    
    // 通常の切断処理
    handleDisconnect(io, rooms, games, socket);
  });
}

module.exports = { setupFriendRoomEvents };
