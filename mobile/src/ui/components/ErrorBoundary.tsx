import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { logger } from '../../logs/logger';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Do not log trades, amounts, personal data, or raw payloads.
    logger.error('Unhandled UI error caught by ErrorBoundary.');
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-shell">
          <div className="fallback-box" role="alert">
            <h1 className="fallback-title">Something went wrong</h1>
            <p className="fallback-text">
              The preview encountered an unexpected error. Refresh the page to reset to sample data.
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
