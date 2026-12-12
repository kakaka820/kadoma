// server/events/authEvents.js
//　認証関連

const { 
  registerUser, 
  loginWithTransferCode, 
  loginWithUserId 
} = require('../auth');

// callback が渡されなかった場合でも落ちないようにする
function safeCallback(callback) {
  return typeof callback === 'function' ? callback : () => {};
}

function setupAuthEvents(socket) {
  // ユーザー登録
  socket.on('register', async (data, callback) => {
    const cb = safeCallback(callback);
    console.log('[Auth] register:', data?.username);
    try {
      const result = await registerUser(data?.username);
      cb(result);
    } catch (error) {
      console.error('[Auth] register error:', error);
      cb({ success: false, error: 'サーバーエラー' });
    }
  });
  
  // 引継ぎコードログイン
  socket.on('login_with_code', async (data, callback) => {
    const cb = safeCallback(callback);
    // 引継ぎコードは認証情報なのでログに出さない
    console.log('[Auth] login_with_code');
    try {
      const result = await loginWithTransferCode(data?.transferCode);
      cb(result);
    } catch (error) {
      console.error('[Auth] login_with_code error:', error);
      cb({ success: false, error: 'サーバーエラー' });
    }
  });
  
  // 自動ログイン
  socket.on('auto_login', async (data, callback) => {
    const cb = safeCallback(callback);
    console.log('[Auth] auto_login:', data?.userId);
    try {
      const result = await loginWithUserId(data?.userId);
      cb(result);
    } catch (error) {
      console.error('[Auth] auto_login error:', error);
      cb({ success: false, error: 'サーバーエラー' });
    }
  });
}

module.exports = { setupAuthEvents };
