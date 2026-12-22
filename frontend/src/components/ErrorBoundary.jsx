import { Component } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";

/**
 * Catches render-time errors in a route subtree.
 *
 * Without this, one bad component unmounts the entire React tree and the user
 * sees a blank page with no explanation (which is exactly what a missing icon
 * import produced). Here the rest of the app — header, nav, footer — keeps
 * working and the error is shown, logged, and recoverable without a reload.
 */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Surface it in the console with the component stack for debugging.
    console.error("Route render error:", error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    // Recover automatically when the user navigates somewhere else.
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="container-x py-20">
          <div className="mx-auto max-w-lg card p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-red-500/15 text-red-400">
              <AlertTriangle size={24} />
            </span>
            <h1 className="mt-4 font-display text-xl font-bold">
              Something went wrong on this page
            </h1>
            <p className="mt-2 text-sm text-neutral-400">
              The rest of the site still works. You can try again, or head back
              to the home page.
            </p>
            <pre className="mt-4 max-h-32 overflow-auto rounded-lg bg-black/30 p-3 text-left text-xs text-red-300">
              {String(this.state.error?.message || this.state.error)}
            </pre>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => this.setState({ error: null })}
                className="btn-primary"
              >
                Try again
              </button>
              <Link to="/" className="btn-ghost">
                Go home
              </Link>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
