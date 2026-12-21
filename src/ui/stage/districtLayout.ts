export interface DotLayout {
  /** Lado da célula de cada ponto, em unidades do viewBox. */
  cell: number;
  /** Raio do ponto. */
  radius: number;
  cols: number;
  rows: number;
  /** Quantos habitantes cada ponto representa. 1 enquanto couber todo mundo. */
  perDot: number;
  /** Quantos pontos aparecem. */
  dots: number;
  /** Colunas e linhas realmente ocupadas, para centralizar a grade na área. */
  usedCols: number;
  usedRows: number;
}

const MIN_CELL = 3;
/** Passo padrão entre pontos, igual em todos os distritos (unidades do viewBox, 16 com raio 5 como no protótipo). */
export const DOT_STEP = 16;

/**
 * Distribui `count` pontos numa área `width` × `height`, em linhas, com passo fixo `DOT_STEP`.
 * O passo só diminui quando o distrito não comporta todos. Quando nem a célula mínima comporta,
 * cada ponto passa a valer `perDot` habitantes.
 */
export function packDots(count: number, width: number, height: number): DotLayout {
  if (count <= 0 || width <= 0 || height <= 0) {
    return { cell: DOT_STEP, radius: 5, cols: 0, rows: 0, perDot: 1, dots: 0, usedCols: 0, usedRows: 0 };
  }
  let cell = DOT_STEP;
  let cols = Math.max(1, Math.floor(width / cell));
  let rows = Math.max(1, Math.floor(height / cell));
  while (cols * rows < count && cell > MIN_CELL) {
    cell -= 1;
    cols = Math.max(1, Math.floor(width / cell));
    rows = Math.max(1, Math.floor(height / cell));
  }
  const capacity = cols * rows;
  const perDot = Math.max(1, Math.ceil(count / capacity));
  const dots = Math.ceil(count / perDot);
  const usedCols = Math.min(cols, dots);
  const usedRows = Math.ceil(dots / cols);
  return { cell, radius: Math.min(5, Math.max(1.2, cell * 0.32)), cols, rows, perDot, dots, usedCols, usedRows };
}

/** Centro do ponto `index` (0 a dots-1) na grade, a partir de `x0`, `y0`. */
export function dotCenter(
  index: number,
  layout: DotLayout,
  x0: number,
  y0: number
): { x: number; y: number } {
  const col = index % layout.cols;
  const row = Math.floor(index / layout.cols);
  return { x: x0 + col * layout.cell + layout.cell / 2, y: y0 + row * layout.cell + layout.cell / 2 };
}

/** Escolhe os habitantes que viram ponto: todos, ou uma amostra regular quando há mais que pontos. */
export function pickDotPeople<T>(sorted: T[], layout: DotLayout): T[] {
  if (layout.perDot <= 1) return sorted;
  const out: T[] = [];
  for (let i = 0; i < sorted.length && out.length < layout.dots; i += layout.perDot) out.push(sorted[i]!);
  return out;
}
