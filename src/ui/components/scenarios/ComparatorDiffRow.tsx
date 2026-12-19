import React from 'react';
import { formatSigned } from '../../utils/format';

type DiffKind = 'abs' | 'pp' | 'relative';

/** Diferença com a unidade certa: pontos percentuais para taxas, variação relativa para moeda (D-09). */
function formatDiff(kind: DiffKind, a: number, b: number, digits: number, ppScale: number): string {
  if (kind === 'pp') return `${formatSigned((b - a) * ppScale, 1)} p.p.`;
  if (kind === 'relative') return a === 0 ? '—' : `${formatSigned(((b - a) / Math.abs(a)) * 100, 1)}%`;
  return formatSigned(b - a, digits);
}

export const DiffRow: React.FC<{
  label: string;
  a: number;
  b: number;
  fmt: (v: number) => string;
  invertGood?: boolean;
  kind?: DiffKind;
  /** Casas decimais da diferença absoluta. */
  digits?: number;
  /** 100 quando o valor é uma fração (0 a 1) e a diferença sai em p.p. */
  ppScale?: number;
}> = ({ label, a, b, fmt, invertGood, kind = 'abs', digits = 0, ppScale = 1 }) => {
  const diff = b - a;
  const positiveGood = invertGood ? diff <= 0 : diff >= 0;
  return (
    <tr className="border-b border-border last:border-0">
      <th scope="row" className="py-1.5 text-left font-medium text-ink">
        {label}
      </th>
      <td className="py-1.5 text-right">{fmt(a)}</td>
      <td className="py-1.5 text-right">{fmt(b)}</td>
      <td
        className={`py-1.5 text-right font-semibold ${
          Math.abs(diff) < 0.001 ? 'text-muted' : positiveGood ? 'text-good' : 'text-bad'
        }`}
      >
        {formatDiff(kind, a, b, digits, ppScale)}
      </td>
    </tr>
  );
};
