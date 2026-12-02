import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected interface error occurred.",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("Fluency Engine UI error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-3xl p-8 text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-yellow-400/15 border border-yellow-400/30 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6 text-yellow-400" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-white">Something tripped up</h1>
              <p className="text-xs text-neutral-400 leading-relaxed">
                {this.state.errorMessage}
              </p>
              <p className="text-[11px] text-neutral-500">
                Your Phrase Bank and study progress are safely stored in your browser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-neutral-950 font-bold text-sm py-3 px-5 rounded-xl transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Fluency Engine
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
