// Confere os critérios de aceite globais sobre o CSV gerado por run-battery.ts.
// Sai com código 1 se algum critério falhar.
//
// Uso (na raiz do repositório):
//   npx vite-node scripts/check-acceptance.ts -- battery/bateria.csv
//
// Rode com 20 sementes para o aceite final:
//   npx vite-node scripts/run-battery.ts -- --seeds 1-20 --years 500
import fs from 'node:fs';
import { CATASTROPHE_PAIR } from './battery-scenarios';

const file = process.argv.find((a) => a.endsWith('.csv')) ?? 'battery/bateria.csv';
const [header, ...lines] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
const cols = header.split(',');
type Row = Record<string, string>;
const rows: Row[] = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
const num = (r: Row, k: string) => Number(r[k]);
const by = <T,>(xs: T[], key: (x: T) => string) =>
  xs.reduce<Record<string, T[]>>((acc, x) => ((acc[key(x)] ??= []).push(x), acc), {});
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const byId = by(rows, (r) => r.id);
const seeds = new Set(rows.map((r) => r.seed)).size;
const results: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => results.push({ name, ok, detail });

// 1. Extinção acontece em algum cenário.
const extinct = rows.filter((r) => r.ended === '1');
check('Pelo menos um cenário se extingue em parte das sementes', extinct.length > 0,
  `${extinct.length} de ${rows.length} execuções terminaram em extinção`);

// 2. Regimes instáveis trocam de 3 a 10 vezes em 500 anos (mediana por cenário).
const UNSTABLE = ['autocracy', 'oligarchy_extractivist', 'anarchy', 'military_dictatorship', 'left_populism', 'right_populism'];
for (const id of UNSTABLE) {
  const g = byId[id];
  if (!g) continue;
  const med = median(g.map((r) => num(r, 'regimeChanges')));
  check(`Regime instável troca de 3 a 10 vezes: ${id}`, med >= 3 && med <= 10, `mediana de ${med} trocas`);
}

// 3. Trocas de regime não se concentram no começo.
const withChange = rows.filter((r) => num(r, 'regimeChanges') > 0);
const late = withChange.filter((r) => num(r, 'lastRegimeChange') > 50).length;
check('Há troca de regime depois do Ano 50', withChange.length > 0 && late / withChange.length >= 0.5,
  `${late} de ${withChange.length} execuções com troca tiveram alguma depois do Ano 50`);

// 4. O PIB do Ano 0 depende da economia e do ambiente.
const gdp0 = Math.min(...Object.values(by(rows, (r) => r.seed)).map((g) => new Set(g.map((r) => r.gdppc0)).size));
check('PIB per capita do Ano 0 varia entre cenários', gdp0 >= 5, `${gdp0} valor(es) distinto(s) entre cenários na mesma semente`);

// 5. Ambiente não termina no piso (10).
const stuck = Object.entries(byId).filter(([, g]) => median(g.map((r) => num(r, 'envEnd'))) <= 10.5);
check('Nenhum cenário termina com o ambiente no piso', stuck.length === 0, `${stuck.map(([id]) => id).join(', ') || 'nenhum'}`);

// 6. Expectativa de vida sem saltos.
const jumpy = Object.entries(byId).filter(([, g]) => median(g.map((r) => num(r, 'e0MaxJump'))) > 10);
check('Expectativa de vida não salta mais de 10 anos de um ano para o outro', jumpy.length === 0,
  `${jumpy.length} cenários com salto mediano acima de 10 anos (${jumpy.map(([id]) => id).join(', ') || 'nenhum'})`);

// 7. Gini de renda plausível. Execuções extintas ficam de fora: sem população, o Gini vale 0 por
// convenção e não diz nada sobre a distribuição (Pacote K, item 1).
const flat = Object.entries(byId).filter(([, g]) => {
  const alive = g.filter((r) => num(r, 'popEnd') > 0);
  return alive.length > 0 && median(alive.map((r) => num(r, 'giniEnd'))) < 0.15;
});
check('Nenhum cenário termina com Gini de renda abaixo de 0,15', flat.length === 0,
  `${flat.map(([id]) => id).join(', ') || 'nenhum'}`);

// 8. Anarquia não converge para autoridade máxima.
const an = byId['anarchy'] ?? [];
const anAuth = an.length ? median(an.map((r) => num(r, 'authorityEnd'))) : NaN;
check('Anarquia não termina com authority acima de +0,8', an.length > 0 && anAuth < 0.8, `mediana de ${anAuth}`);

// 9. Eixo nationalism se move.
const natMed = median(rows.map((r) => num(r, 'nationalismAbsMax')));
check('O eixo nationalism passa de 0,15 na mediana das execuções', natMed > 0.15, `mediana do máximo absoluto: ${natMed}`);

// 10. Catástrofe não melhora a nota. Pacote K, item 4: depois do Ano 45 as duas histórias divergem por caos, então
// o critério compara a mediana das sementes e exige a catástrofe com nota menor ou igual em pelo menos 80% dos pares
// (o aceite de M-20 no documento). Antes era "nunca, semente a semente".
const a = by(byId[CATASTROPHE_PAIR.without] ?? [], (r) => r.seed);
const b = by(byId[CATASTROPHE_PAIR.with] ?? [], (r) => r.seed);
const paired = Object.keys(a).filter((s) => b[s]);
const notBetter = paired.filter((s) => num(b[s][0], 'score') <= num(a[s][0], 'score'));
const medWithout = median(paired.map((s) => num(a[s][0], 'score')));
const medWith = median(paired.map((s) => num(b[s][0], 'score')));
check(
  'A catástrofe composta não melhora a nota (mediana e 80% dos pares)',
  paired.length > 0 && medWith <= medWithout && notBetter.length >= 0.8 * paired.length,
  `mediana com catástrofe ${medWith.toFixed(2)} contra ${medWithout.toFixed(2)} sem; menor ou igual em ${notBetter.length} de ${paired.length} sementes`
);

// 11. O vencedor não é decidido por parâmetro declarado sem custo.
const ranking = Object.entries(byId).map(([id, g]) => ({ id, med: median(g.map((r) => num(r, 'score'))) })).sort((x, y) => y.med - x.med);
check('O primeiro lugar não é o comunismo utópico', ranking[0]?.id !== 'utopian_communism',
  `primeiro: ${ranking[0]?.id} (${ranking[0]?.med.toFixed(2)})`);

console.log(`\nBateria: ${rows.length} execuções, ${Object.keys(byId).length} cenários, ${seeds} sementes\n`);
for (const r of results) console.log(`${r.ok ? 'PASSA ' : 'FALHA '} ${r.name}\n        ${r.detail}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} de ${results.length} critérios passam.`);
process.exit(failed ? 1 : 0);
