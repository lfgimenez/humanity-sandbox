import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/ui/components/ErrorBoundary';
import { isStaleVersionError, preloadLazyModules } from '../src/ui/utils/lazyModules';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

function fallbackHtml(message: string, props: { onReset?: () => void } = {}): string {
  const boundary = new ErrorBoundary({ regionLabel: 'desafios', children: null, ...props });
  boundary.state = { hasError: true, errorMessage: message, resetKey: 0 };
  return renderToStaticMarkup(boundary.render() as React.ReactElement);
}

describe('S1: aba aberta durante uma publicação', () => {
  it('reconhece a falha de módulo nos três navegadores e não confunde com erro comum', () => {
    for (const m of [
      'Failed to fetch dynamically imported module: https://x/assets/ChallengesModal-BAkiUF1e.js',
      'error loading dynamically imported module: https://x/assets/A.js',
      'Importing a module script failed.',
      "'text/html' is not a valid JavaScript MIME type.",
      'Unable to preload CSS for /assets/A.css',
    ]) {
      expect(isStaleVersionError(m)).toBe(true);
    }
    expect(isStaleVersionError('Falha no gráfico')).toBe(false);
    expect(isStaleVersionError(null)).toBe(false);
  });

  it('oferece atualizar a página, porque recarregar só a visão repete a falha', () => {
    const html = fallbackHtml('Failed to fetch dynamically imported module: /assets/A.js', { onReset: () => {} });
    expect(html).toContain('Atualizar página');
    expect(html).toContain('Voltar');
    expect(html).not.toContain('Recarregar visão');
    expect(html).not.toContain('sem perder');
  });

  it('carrega antes as telas tardias e ignora a que falhar', async () => {
    const ok = vi.fn().mockResolvedValue({});
    const bad = vi.fn().mockRejectedValue(new Error('sem rede'));
    await expect(preloadLazyModules([bad, ok])).resolves.toBeUndefined();
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('todo lazy() da interface usa um carregador que é antecipado', () => {
    for (const file of ['src/ui/layout/ModalHost.tsx', 'src/ui/screens/CompareScreen.tsx']) {
      expect(read(file)).not.toMatch(/\bimport\(/);
    }
    expect(read('src/main.tsx')).toContain('preloadLazyModules(');
  });

  it('os desafios têm barreira própria: a falha não derruba o app', () => {
    expect(read('src/ui/layout/ModalHost.tsx')).toMatch(/<ErrorBoundary[^>]*regionLabel="desafios"/);
  });

  it('a hospedagem não devolve a página inicial no lugar de um arquivo que não existe', () => {
    const { hosting } = JSON.parse(read('firebase.json'));
    expect(hosting.rewrites.map((r: { source: string }) => r.source)).toEqual(['!/assets/**']);
    const noCache = hosting.headers.filter((h: { headers: Array<{ value: string }> }) =>
      h.headers.some((x) => x.value === 'no-cache')
    );
    expect(noCache.map((h: { source: string }) => h.source)).toContain('/');
  });
});
