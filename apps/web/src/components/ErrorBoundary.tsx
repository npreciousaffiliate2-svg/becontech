import React from 'react';
import { Button, Card } from '@campusone/ui';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    // Keep console diagnostic for production debugging without crashing the entire UI
    console.error('[OneCampusOS ErrorBoundary]', error);
    const msg = String(error?.message || '');
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Loading chunk') ||
      msg.includes('MIME type')
    ) {
      window.location.reload();
    }
  }

  render() {
    if (this.state.hasError) {
      const isChunkRefresh =
        this.state.message.includes('Failed to fetch dynamically imported module') ||
        this.state.message.includes('Importing a module script failed') ||
        this.state.message.includes('Loading chunk');
      if (isChunkRefresh) {
        return (
          <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
            <div className="text-center space-y-2">
              <div className="w-8 h-8 mx-auto rounded-[4px] bg-slate-200 animate-pulse" />
              <p className="text-xs font-semibold text-slate-600">Updating to the latest version...</p>
            </div>
          </div>
        );
      }
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
          <Card className="max-w-md w-full p-6 border border-slate-200 rounded-[4px] shadow-sm text-center space-y-4">
            <div className="w-11 h-11 mx-auto rounded-[4px] bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle size={22} />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Something went wrong</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                {this.state.message}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => this.setState({ hasError: false, message: '' })}
              >
                Try Again
              </Button>
              <Button
                size="sm"
                variant="primary"
                className="bg-[#0F7640] hover:bg-[#093322]"
                leftIcon={<RefreshCw size={13} />}
                onClick={() => window.location.reload()}
              >
                Reload
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
