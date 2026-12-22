import { AlertTriangle, RotateCcw } from 'lucide-react';
import React from 'react';
import { isStaleVersionError } from '../utils/lazyModules';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  regionLabel?: string;
  fullScreen?: boolean;
  /** Mostra a falha por cima da tela, para regiões que são diálogos. */
  overlay?: boolean;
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

  handleReload = (): void => {
    window.location.reload();
  };

  override render(): React.ReactNode {
    if (!this.state.hasError) {
      return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
    }

    const region = this.props.regionLabel ?? 'esta visão';
    const stale = isStaleVersionError(this.state.errorMessage);
    const wrapperClass = this.props.overlay
      ? 'fixed inset-0 z-50 flex items-center justify-center bg-raised/95 p-4 text-ink'
      : this.props.fullScreen
      ? 'flex min-h-screen w-full items-center justify-center bg-raised p-6 text-ink'
      : 'flex h-full min-h-[180px] w-full items-center justify-center p-4 text-ink';

    return (
      <div role="alert" className={wrapperClass}>
        <div className="max-w-md rounded-xl border border-bad/40 bg-bad/10 p-4 text-center shadow-sm">
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-bad/20 text-bad">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-bad">
            {stale ? 'Esta parte do app não carregou' : `Falha ao exibir ${region}`}
          </h2>
          <p className="mt-1 text-[13px] text-ink">
            {stale
              ? 'O app pode ter sido atualizado depois que você abriu esta aba. Atualize a página para usar a versão nova. O cenário e a semente continuam no endereço, mas os anos já simulados recomeçam do Ano 0.'
              : 'Ocorreu um erro de renderização nesta região. Você pode recarregar sem perder a simulação em andamento.'}
          </p>
          {this.state.errorMessage && (
            <p className="mt-2 break-words rounded border border-bad/30 bg-surface/70 px-2 py-1 font-mono text-[13px] text-bad">
              {this.state.errorMessage}
            </p>
          )}
          <button
            type="button"
            onClick={stale ? this.handleReload : this.handleReset}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent transition hover:bg-accent"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {stale ? 'Atualizar página' : 'Recarregar visão'}
          </button>
          {stale && this.props.onReset && (
            <button
              type="button"
              onClick={this.handleReset}
              className="ml-2 mt-3 inline-flex items-center rounded-lg border border-border px-3 py-1.5 text-[13px] font-semibold text-ink"
            >
              Voltar
            </button>
          )}
        </div>
      </div>
    );
  }
}
