
import React from 'react';
import ReactDOM from 'react-dom/client';

import App from './App';
import './style.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found. Check index.html.');
}

class AppErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('The application could not render.', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          style={{
            maxWidth: 560,
            margin: '10vh auto',
            padding: 24,
            background: '#fff',
            borderRadius: 12,
            color: '#182230',
            fontFamily: 'sans-serif',
          }}
        >
          <h1>We could not display this page</h1>
          <p>Please reload the app. If the problem continues, contact your administrator.</p>
          <button onClick={() => window.location.reload()}>Reload app</button>
        </main>
      );
    }

    return this.props.children;
  }
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
