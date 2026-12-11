import App from './App';
import { ErrorBoundary } from './ErrorBoundary';
import './index.css'; // CSSを使ってる場合

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
root.render(
  //<React.StrictMode> これは開発環境でuseEffectとか二回実行しちゃうので、これを一回コメントアウトしてます
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  //</React.StrictMode>　同上
);
