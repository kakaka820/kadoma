//WebSocketとの接続をフロント側で切っちゃう問題を解決するため

//onlinesrc/context/SocketContext.tsx



import React, { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { clearActiveRoom } from '../utils/activeRoom';


interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  showNotice: (message: string, durationMs?: number) => void;
}


const SocketContext = createContext<SocketContextType>({
  socket: null,
  isConnected: false,
  showNotice: () => {},
});

interface SocketProviderProps {
  children: ReactNode;
}




// 接続先（.env の REACT_APP_API_URL があればそれを使う）
const SERVER_URL = process.env.REACT_APP_API_URL || 'https://kadoma.onrender.com';

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 画面上部に通知を出す（alert の代わり）。durationMs が 0 なら自動で消さない
  const showNotice = useCallback((message: string, durationMs = 5000) => {
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = durationMs > 0
      ? setTimeout(() => setNotice(null), durationMs)
      : null;
  }, []);

  useEffect(() => {
    console.log('[SocketContext] 接続開始');
    const newSocket = io(SERVER_URL, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts:10,
      reconnectionDelay:3500,
      reconnectionDelayMax: 10000,
      timeout:120000,
    });
    
    newSocket.on('connect', () => {
      console.log('[SocketContext] 接続成功:', newSocket.id);
      setIsConnected(true);
      setNotice(null);
      setSocket(newSocket);
    });
   


    newSocket.on('disconnect', (reason) => {
      console.log('[SocketContext] 切断:', reason);
      setIsConnected(false);
      // 自分から切った場合（クリーンアップ）以外は知らせる
      if (reason !== 'io client disconnect') {
        showNotice('接続が切れました。再接続を試みています…');
      }
    });

    // ※ socket.io-client v4 では reconnect 系は socket ではなく socket.io（Manager）に付ける
    newSocket.io.on('reconnect', (attemptNumber) => {
      console.log('[SocketContext] 再接続成功:', attemptNumber);

      const savedRoomId = localStorage.getItem('kadoma_active_room');
      const roomStatus = localStorage.getItem('kadoma_active_room_status');
      const userId = localStorage.getItem('kadoma_user_id');

      if (savedRoomId && userId) {
        console.log('[SocketContext] Auto-rejoin after reconnect:', savedRoomId, roomStatus);
        // 1秒待ってから復帰（サーバー側の準備を待つ）
        setTimeout(() => {
          // 待機室かゲーム中かで送るイベントを分ける（useRejoinGame と同じ判定）
          const event = roomStatus === 'waiting' ? 'rejoin_waiting_room' : 'rejoin_game';
          newSocket.emit(event, { roomId: savedRoomId, userId });
        }, 1000);
      } else {
        console.log('[SocketContext] No saved room or userId, skipping auto-rejoin');
      }
    });

    newSocket.io.on('reconnect_attempt', (attemptNumber) => {
      console.log('[SocketContext] 再接続試行中:', attemptNumber);
    });

    newSocket.io.on('reconnect_failed', () => {
      console.error('[SocketContext] 再接続失敗');
      // 自動では消さない（タップで閉じる）
      showNotice('サーバーに接続できません。ページを再読み込みしてください', 0);
    });

    //エラーハンドリング
    newSocket.on('connect_error', (error) => {
      console.error('[SocketContext] 接続エラー:', error);
      setIsConnected(false);
      showNotice('サーバーに接続しています…（時間がかかる場合があります）');
    });

    // サーバーからのエラー通知（不正なカード選択など）
    newSocket.on('error', (data: { message?: string }) => {
      console.error('[SocketContext] サーバーエラー:', data);
      showNotice(data?.message || 'エラーが発生しました');
    });

    // 復帰失敗（画面を戻す処理は OnlineGame 側で行う）
    newSocket.on('rejoin_failed', (data) => {
      console.log('[SocketContext] 復帰失敗:', data?.message);
      clearActiveRoom();
      showNotice(`復帰できませんでした: ${data?.message ?? ''}`);
    });



     // アプリ終了時のみ切断
    return () => {
      console.log('[SocketContext] クリーンアップ');
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      newSocket.close();
    };
  }, [showNotice]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, showNotice }}>
      {children}
      {notice && (
        <div
          role="alert"
          onClick={() => setNotice(null)}
          style={{
            position: 'fixed',
            top: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            maxWidth: '90vw',
            padding: '10px 16px',
            borderRadius: 8,
            background: 'rgba(30, 30, 30, 0.95)',
            color: '#fff',
            fontSize: 14,
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
            cursor: 'pointer',
          }}
        >
          {notice}
        </div>
      )}
    </SocketContext.Provider>
  );
}
export const useSocket = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return context;
};
