import React from "react";
import { AlertTriangle, RotateCw } from "lucide-react";

interface Props {
  children: React.ReactNode;
  label?: string;
  fallback?: React.ReactNode;
  onReset?: () => void;
}
interface State {
  error: Error | null;
}

const RING_KEY = "trilok.errorRing";
const RING_MAX = 20;

function recordError(label: string, error: Error) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(RING_KEY);
    const arr: Array<{ at: number; label: string; msg: string; stack?: string }> = raw ? JSON.parse(raw) : [];
    arr.unshift({ at: Date.now(), label, msg: error.message, stack: error.stack });
    window.localStorage.setItem(RING_KEY, JSON.stringify(arr.slice(0, RING_MAX)));
  } catch {
    /* ignore */
  }
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[ErrorBoundary:${this.props.label ?? "root"}]`, error, info);
    recordError(this.props.label ?? "root", error);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback;
    return (
      <div className="m-2 p-4 rounded-lg border border-red-500/40 bg-red-500/5 text-sm text-red-200">
        <div className="flex items-center gap-2 font-semibold mb-1">
          <AlertTriangle className="h-4 w-4" />
          {this.props.label ? `${this.props.label} unavailable` : "Something went wrong"}
        </div>
        <div className="text-xs text-red-300/80 mb-3 font-mono break-words">
          {this.state.error.message}
        </div>
        <button
          onClick={this.reset}
          className="inline-flex items-center gap-1.5 px-3 h-8 rounded bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold transition"
        >
          <RotateCw className="h-3 w-3" />
          Retry
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
