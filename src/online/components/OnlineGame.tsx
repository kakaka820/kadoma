// src/online/components/OnlineGame.tsx
//UIの分岐処理のみ！

import { useState, useEffect } from 'react'; 
import { useSocket } from '../contexts/SocketContext';
import { useAuth } from '../contexts/AuthContext'; 
import { useOnlineGameState } from '../hooks/useOnlineGameState';
import { useRoundJudge } from '../hooks/useRoundJudge';
import { useTurnFlow } from '../hooks/useTurnFlow';
import { useCardPlay } from '../hooks/useCardPlay';
import { useWarnings } from '../hooks/useWarnings';
import { useDisconnectNotification } from '../hooks/useDisconnectNotification';
import { useRejoinGame } from '../hooks/useRejoinGame';
import { ConnectionStatus } from './ui/ConnectionStatus';
import { WaitingRoom } from './ui/WaitingRoom';
import { GameBoard } from './game/GameBoard';
import { HomeScreen } from '../screens/HomeScreen';
import { RoomSelection } from '../screens/RoomSelection';
import { ResultScreen } from '../screens/ResultScreen';
import { StatsScreen } from '../screens/StatsScreen';
import { QuestScreen } from '../screens/QuestScreen';
import { CustomRoomScreen } from '../screens/CustomRoomScreen';
import { GiftCodeScreen } from '../screens/GiftCodeScreen'; 
import { FriendScreen } from '../screens/FriendScreen';
import { FriendBattleScreen } from '../screens/FriendBattleScreen';
import { FriendWaitingRoom } from './ui/FriendWaitingRoom';

type ScreenType = 'home' | 'room-selection' | 'waiting' | 'playing' | 'result' | 'stats' | 'quests' |'custom' | 'giftcode' | 'friend' | 'friendbattle';


interface OnlineGameProps {
  onSwitchToLocal?: () => void;
}

export function OnlineGame({ onSwitchToLocal }: OnlineGameProps) {
  const { socket, isConnected, showNotice } = useSocket();
  const { user } = useAuth();
  const [isInRoom, setIsInRoom] = useState(false);
  const [screen, setScreen] = useState<ScreenType>('home');
  const [dailyBonusResult, setDailyBonusResult] = useState<any>(null);
  const [isFriendBattle, setIsFriendBattle] = useState(false);


  useEffect(() => {
    if (!socket || !user) return;
    
    const handleGameOver = (data: any) => {
      console.log('[OnlineGame] game_over with dailyBonus:', data.dailyBonusResults);
      
      // 自分のボーナス結果を取得
      if (data.dailyBonusResults && data.dailyBonusResults[user.id]) {
        setDailyBonusResult(data.dailyBonusResults[user.id]);
      }
    };
    
    socket.on('game_over', handleGameOver);
    
    return () => {
      socket.off('game_over', handleGameOver);
    };
  }, [socket, user?.id]);  







   useRejoinGame({ 
    socket, 
    isConnected, 
    userId: user?.id 
  });

  
  // 状態管理フック
  const {
    roomId,
    playerIndex,
    myHand,
    players,
    gameStatus,
    opponentHands,
    gameOverData,
    resetGameState,
  } = useOnlineGameState({ socket });

  const {
    roundResult,
    scores,
    wins,
    isShowdown,
  } = useRoundJudge({ socket });

  const {
    currentMultiplier,
    fieldCards,
    playerSelections,
    setTurnIndex,
    timeRemaining,
    timeLimit,
  } = useTurnFlow({ socket });

  //カードを出す処理でついでにselectedCardIndex を取得
  const { playCard, selectedCardIndex, jokerError } = useCardPlay({
    socket,
    roomId,
    playerIndex,
    myHand,
    playerSelections,
    setTurnIndex,
  });

  const { warnings, removeWarning } =useWarnings({ socket });
  const { notification } = useDisconnectNotification({ socket });

  // 画面遷移ハンドラー
  const handleNavigate = (type: 'local' | 'multi' | 'custom' | 'friend' | 'stats' | 'quests' | 'giftcode' | 'friendbattle') => {
    if (type === 'multi') {
      setScreen('room-selection');
    } else if (type === 'custom') {
      setScreen('custom');
    } else if (type === 'friend') {
      setScreen('friend');
    } else if (type === 'friendbattle') {
    setScreen('friendbattle');
    } else if (type === 'local') {
      if (onSwitchToLocal) {
        onSwitchToLocal();
      }
    }
     else if (type === 'quests') {
    setScreen('quests');
    }
    else if (type === 'stats') { 
      setScreen('stats');
    }
     else if (type === 'giftcode') {
    setScreen('giftcode');
  }
  };



// マルチ対戦の部屋参加成功
  const handleRoomJoined = (isFriend = false) => {
  setIsInRoom(true);
  setIsFriendBattle(isFriend);
  setScreen('waiting');
};

  // ホームへ戻る
  const handleBackToHome = () => {
    setScreen('home');
    setIsInRoom(false);
  };


//rejoin_success を受信したら isInRoom を true に
useEffect(() => {
  if (!socket) return;

  //待機室復帰成功
  const handleRejoinWaitingSuccess = (data: any) => {
    console.log('[OnlineGame] rejoin_waiting_success:', data);
    setIsInRoom(true);
    setScreen('waiting');
    
    // status を更新
    localStorage.setItem('kadoma_active_room_status', 'waiting');
  };

  const handleRejoinSuccess = (data: any) => {
    console.log('[OnlineGame] rejoin_success - setting isInRoom to true');
    console.log('[OnlineGame] rejoin_success data:', data);
    setIsInRoom(true);
    setScreen('playing');
  };

  // 復帰に失敗したらホームへ戻す（ゲーム画面で固まらないように）
  const handleRejoinFailed = () => {
    console.log('[OnlineGame] rejoin_failed - returning home');
    resetGameState();
    setIsInRoom(false);
    setScreen('home');
  };

  socket.on('rejoin_waiting_success', handleRejoinWaitingSuccess);
  socket.on('rejoin_success', handleRejoinSuccess);
  socket.on('rejoin_failed', handleRejoinFailed);

  return () => {
    socket.off('rejoin_waiting_success', handleRejoinWaitingSuccess);
    socket.off('rejoin_success', handleRejoinSuccess);
    socket.off('rejoin_failed', handleRejoinFailed);
  };
}, [socket]);



  //ホームへ戻る（リザルトから）
  const handleReturnHome = () => {
    console.log('[OnlineGame] Returning home, resetting game state');
    resetGameState(); 
    setIsInRoom(false);
    setScreen('home');
  };


  //再戦する
  const handleRematch = () => {
    if (!socket) return;
   const userId = user?.id || localStorage.getItem('kadoma_user_id');
   const playerName = user?.username 
    || localStorage.getItem('kadoma_username') 
    || 'Player';
   console.log('[OnlineGame] handleRematch - gameOverData:', gameOverData);
  console.log('[OnlineGame] handleRematch - roomConfig:', gameOverData?.roomConfig);
  if (gameOverData?.roomConfig) {
    console.log('[OnlineGame] Sending join_multi_room with roomId:', gameOverData.roomConfig.id);
    // マルチ部屋の再戦
    socket.emit('join_multi_room', { 
      roomId: gameOverData.roomConfig.id,
      userId, 
      username: playerName 
    }, (response: any) => {
      console.log('[OnlineGame] join_multi_room response:', response);
      if (response.success) {
        setIsInRoom(true);
        setScreen('waiting');
      } else {
              if (response.shortage) {
          showNotice(
            `チップが不足しています（必要 ${response.required?.toLocaleString()} G` +
            ` / 現在 ${response.current?.toLocaleString()} G` +
            ` / 不足 ${response.shortage?.toLocaleString()} G）`,
            7000
          );
        } else {
          showNotice(response.error || 'マッチング失敗');
        }
        
        // ホーム画面に戻る
        setIsInRoom(false);
        setScreen('home');
      }
    });
  } else {
    // 通常部屋の再戦
    socket.emit('join_room', { playerName, userId });
    setIsInRoom(true);
    setScreen('waiting');
  }
      // gameStatus は自動的に 'waiting' に変わる
};
  

  // UI分岐
  if (!isConnected) {
    return <ConnectionStatus />;
  }

  // フレンド画面
  if (screen === 'friend') {
    return <FriendScreen onBack={handleBackToHome} />;
  }

// フレンド戦画面
if (screen === 'friendbattle') {
  return <FriendBattleScreen onBack={handleBackToHome} onRoomJoined={() => handleRoomJoined(true)} />;
}

  // ギフトコード画面
if (screen === 'giftcode') {
  return <GiftCodeScreen onBack={handleBackToHome} />;
}
  // クエスト画面
if (screen === 'quests') {
  return <QuestScreen onClose={handleBackToHome} />;
}
  // 戦績画面
  if (screen === 'stats') {
    return <StatsScreen onBack={handleBackToHome} />;
  }

    // 部屋選択画面（マルチ）
  if (screen === 'room-selection') {
    return (
      <RoomSelection 
        onBack={handleBackToHome} 
        onRoomJoined={handleRoomJoined}
      />
    );
  }

  // カスタム戦画面
if (screen === 'custom') {
  return (
    <CustomRoomScreen
      onBack={handleBackToHome}
      onRoomJoined={handleRoomJoined}
    />
  );
}
  
  //ルームに入ってない → ホーム画面
  if (!isInRoom) {
    return <HomeScreen onNavigate={handleNavigate} />;
  }

  //ゲーム終了 → 結果画面
  if (gameStatus === 'finished' && gameOverData) {
    return (
      <ResultScreen
        playerIndex={playerIndex}
        finalScores={gameOverData.finalScores}
        winner={gameOverData.winner}
        players={players}
        reason={gameOverData.reason}
        buyIn={gameOverData.roomConfig?.requiredChips}
        onReturnHome={handleReturnHome}
        onRematch={handleRematch}
        dailyBonusResult={dailyBonusResult}
        isFriendBattle={isFriendBattle}
      />
    );
  }

 if (gameStatus === 'playing') {

  return (
    <GameBoard
      isConnected={isConnected}
      playerIndex={playerIndex}
      currentMultiplier={currentMultiplier}
      setTurnIndex={setTurnIndex}
      playerSelections={playerSelections}
      players={players}
      scores={scores}
      wins={wins}
      fieldCards={fieldCards}
      roundResult={roundResult}
      myHand={myHand}
      playCard={playCard}
      isShowdown={isShowdown}
      selectedCardIndex={selectedCardIndex}
      warnings={warnings}
      removeWarning={removeWarning}
      opponentHands={opponentHands}
      timeRemaining={timeRemaining}
      timeLimit={timeLimit}
      disconnectNotification={notification}
      jokerError={jokerError}
    />
  );
}

  // 待機中
  if (gameStatus === 'waiting') {
    // フレンド戦の場合
    if (isFriendBattle) {
      return <FriendWaitingRoom onCancel={handleBackToHome} />;
    }
    // 通常のマルチ戦
    return <WaitingRoom onCancel={handleBackToHome} />;
  }
  
  // デフォルトで待機室
  return <WaitingRoom onCancel={handleBackToHome} />;
}
