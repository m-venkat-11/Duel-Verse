import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onResetToHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected runtime glitch in arena renderer.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[DuelVerse ErrorBoundary]', error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onResetToHome) {
      this.props.onResetToHome();
    } else if (typeof window !== 'undefined') {
      window.location.href = window.location.pathname;
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full max-w-md mx-auto my-8 p-6 rounded-3xl bg-slate-950 border-2 border-rose-500/50 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center mx-auto mb-4 text-rose-400">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black font-['Outfit'] text-white mb-2">
            Arena Interrupted
          </h2>
          <p className="text-xs font-mono text-slate-400 mb-5 break-words">
            {this.state.errorMessage}
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="flex-1 py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black font-['Outfit'] text-sm flex items-center justify-center gap-2 transition active:scale-95"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={this.handleGoHome}
              className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold font-['Outfit'] text-sm flex items-center justify-center gap-2 border border-white/10 transition active:scale-95"
            >
              <Home className="w-4 h-4" />
              <span>Arcade Home</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
