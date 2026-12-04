import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-line bg-surface p-6 text-center shadow-card">
          <h1 className="text-base font-semibold">Something went wrong</h1>
          <p className="mt-2 text-[13px] text-ink-2">{this.state.error.message}</p>
          <button className="mt-4 rounded-md border border-line-strong px-3 py-1.5 text-[13px]" onClick={() => window.location.assign('/')}>
            Reload the application
          </button>
        </div>
      </div>
    );
  }
}
