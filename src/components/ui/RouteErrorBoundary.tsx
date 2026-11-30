import { Component } from 'react';
import type { ReactNode } from 'react';

export class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error('Page failed to load:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="mx-auto max-w-lg p-8 text-center"><h2 className="text-lg font-semibold text-gray-900">This page could not be loaded</h2><p className="mt-2 text-sm text-gray-500">Check your connection and reload to get the latest version.</p><button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">Reload page</button></div>;
  }
}
