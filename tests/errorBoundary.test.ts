import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/ui/components/ErrorBoundary';

describe('D-14: ErrorBoundary na raiz e por região', () => {
  it('renderiza fallback com botão "Recarregar visão" e o nome da região quando ocorre erro', () => {
    const derived = ErrorBoundary.getDerivedStateFromError(new Error('Falha no gráfico'));
    expect(derived.hasError).toBe(true);
    expect(derived.errorMessage).toBe('Falha no gráfico');

    const boundary = new ErrorBoundary({
      regionLabel: 'estatísticas',
      children: React.createElement('div', null, 'Conteúdo normal'),
    });
    boundary.state = {
      hasError: true,
      errorMessage: 'Falha no gráfico',
      resetKey: 0,
    };

    const html = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Falha ao exibir estatísticas');
    expect(html).toContain('Falha no gráfico');
    expect(html).toContain('Recarregar visão');
  });

  it('redefine estado de erro e incrementa resetKey ao clicar em "Recarregar visão"', () => {
    const onReset = vi.fn();
    const boundary = new ErrorBoundary({
      regionLabel: 'palco',
      onReset,
      children: React.createElement('span', null, 'Palco ativo'),
    });
    boundary.state = {
      hasError: true,
      errorMessage: 'Canvas crash',
      resetKey: 2,
    };

    // Simulate setState synchronously in node environment
    (boundary as unknown as { setState: (updater: (prev: typeof boundary.state) => typeof boundary.state) => void }).setState = (
      updater
    ) => {
      boundary.state = { ...boundary.state, ...updater(boundary.state) };
    };

    boundary.handleReset();
    expect(boundary.state.hasError).toBe(false);
    expect(boundary.state.errorMessage).toBeNull();
    expect(boundary.state.resetKey).toBe(3);
    expect(onReset).toHaveBeenCalledTimes(1);

    const recoveredHtml = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(recoveredHtml).toContain('Palco ativo');
  });

  it('protege raiz (main.tsx) e regiões palco, painel e estatísticas (App.tsx) sem cores hexadecimais ou toFixed', () => {
    const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');
    // As regiões do palco e do painel moraram em App.tsx e hoje estão em SimulationScreen.tsx (D-16).
    const appSrc =
      fs.readFileSync(path.resolve(process.cwd(), 'src/ui/App.tsx'), 'utf8') +
      fs.readFileSync(path.resolve(process.cwd(), 'src/ui/screens/SimulationScreen.tsx'), 'utf8');
    const ebSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/ErrorBoundary.tsx'),
      'utf8'
    );

    expect(mainSrc).toContain('<ErrorBoundary');
    expect(appSrc).toContain('regionLabel="palco"');
    expect(appSrc).toContain('regionLabel="painel"');
    expect(appSrc).toContain('regionLabel="estatísticas"');
    expect(ebSrc).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(ebSrc).not.toContain('.toFixed(');
  });
});
