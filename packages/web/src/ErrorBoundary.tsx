import { Component, type ReactNode } from 'react';

/** A board that throws should not blank the whole page. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? <p className="muted">Something went wrong showing this game. Waiting for the next update…</p> : this.props.children;
  }
}
