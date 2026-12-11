// src/ErrorBoundary.tsx
// 描画中の例外で画面が真っ白になるのを防ぐ
import React from 'react';
import { clearActiveRoom } from './online/utils/activeRoom';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary] 描画エラー:', error, info.componentStack);
  }

  handleReload = () => {
    // 復帰情報が原因で同じエラーを繰り返さないように消してから再読み込み
    clearActiveRoom();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, textAlign: 'center', color: '#fff' }}>
          <p style={{ marginBottom: 16 }}>エラーが発生しました。</p>
          <button
            onClick={this.handleReload}
            style={{ padding: '8px 16px', borderRadius: 6, background: '#3b82f6', color: '#fff' }}
          >
            再読み込み
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
