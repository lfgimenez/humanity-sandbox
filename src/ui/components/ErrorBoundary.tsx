import { AlertTriangle, RotateCcw } from 'lucide-react';
import React from 'react';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  regionLabel?: string;
  fullScreen?: boolean;
  onReset?: () => void;
}

export interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
  resetKey: number;
}

/**
 * Isolates render/lifecycle failures in UI regions or at the root so a single component crash
 * never blanks the entire application (D-14).
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
      resetKey: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    const message = error instanceof Error && error.message ? error.message : 'Erro inesperado.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.regionLabel ?? 'raiz'}]`, error, info.componentStack);
  }

  handleReset = (): void => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: null,
      resetKey: prev.resetKey + 1,
    }));
    this.props.onReset?.();
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
    }

    const region = this.props.regionLabel ?? 'esta visão';
    const wrapperClass = this.props.fullScreen
      ? 'flex min-h-screen w-full items-center justify-center bg-slate-100 p-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100'
      : 'flex h-full min-h-[180px] w-full items-center justify-center p-4 text-slate-900 dark:text-slate-100';

    return (
      <div role="alert" className={wrapperClass}>
        <div className="max-w-md rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-center shadow-sm">
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/20 text-rose-600 dark:text-rose-300">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-rose-800 dark:text-rose-200">
            Falha ao exibir {region}
          </h2>
          <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
            Ocorreu um erro de renderização nesta região. Você pode recarregar sem perder a
            simulação em andamento.
          </p>
          {this.state.errorMessage && (
            <p className="mt-2 break-words rounded border border-rose-500/30 bg-white/70 px-2 py-1 font-mono text-xs text-rose-700 dark:bg-slate-900/70 dark:text-rose-300">
              {this.state.errorMessage}
            </p>
          )}
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Recarregar visão
          </button>
        </div>
      </div>
    );
  }
}
