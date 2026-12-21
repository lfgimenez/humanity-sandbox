/** R14: tabelas dos relatórios em CSV, prontas para planilha em português. */

export interface CsvTable {
  title: string;
  header: string[];
  rows: Array<Array<string | number>>;
}

/** Separador de coluna. Ponto e vírgula, porque a vírgula é o separador decimal em pt-BR. */
export const CSV_SEPARATOR = ';';

function csvCell(value: string | number): string {
  const text = typeof value === 'number' ? String(value).replace('.', ',') : value;
  return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Uma tabela em CSV, com cabeçalho. */
export function tableToCsv(header: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(CSV_SEPARATOR)).join('\n');
}

/** Várias tabelas num arquivo só: cada uma com uma linha de título e uma linha em branco entre elas. */
export function tablesToCsv(tables: readonly CsvTable[]): string {
  return tables
    .filter((t) => t.rows.length > 0)
    .map((t) => `${csvCell(t.title)}\n${tableToCsv(t.header, t.rows)}`)
    .join('\n\n');
}

/** Marca de ordem de bytes: faz o Excel abrir o CSV em UTF-8, com acentos certos. */
export const CSV_BOM = '\uFEFF';
