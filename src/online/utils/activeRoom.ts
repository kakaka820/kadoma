// src/online/utils/activeRoom.ts
// 「今入っている部屋」に関するlocalStorageのキーをまとめて消す
export const clearActiveRoom = () => {
  localStorage.removeItem('kadoma_active_room');
  localStorage.removeItem('kadoma_active_room_status');
  localStorage.removeItem('kadoma_is_friend_battle');
};
