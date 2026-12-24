/**
 * Formatação comum das telas (pt-BR).
 *
 * Regra das casas decimais:
 * - preço de insumo (catálogo do SICRO, cotação, frete por t·km): 4 casas
 *   fixas, como o SICRO publica. Com 2 a 4 casas variáveis, "R$ 7,688"
 *   parecia sete mil reais;
 * - custo de composição, totais e BDI: 2 casas.
 */

const MONEY_2 = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const MONEY_4 = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 4,
  maximumFractionDigits: 4
});

function amountOf(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** Custo, total ou BDI: R$ 1.234,56. Texto não numérico volta como veio. */
export function formatMoney(value: string | number | null | undefined): string {
  const amount = amountOf(value);
  return amount === null ? String(value ?? '—') : MONEY_2.format(amount);
}

/** Preço de insumo: R$ 7,6880 (sempre 4 casas). */
export function formatUnitPrice(value: string | number | null | undefined): string {
  const amount = amountOf(value);
  return amount === null ? String(value ?? '—') : MONEY_4.format(amount);
}

const MONTH_NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/**
 * Data-base e referência: "jan/2017". Aceita AAAA-MM-DD, AAAA-MM,
 * DD/MM/AAAA e MM/AAAA; outro texto volta como veio.
 */
export function formatMonthYear(value: string | null | undefined): string {
  if (!value?.trim()) {
    return '—';
  }

  const text = value.trim();
  const iso = /^(\d{4})-(\d{2})(?:$|-|T)/.exec(text);
  const brazilian = /^\d{2}\/(\d{2})\/(\d{4})$/.exec(text);
  const monthYear = /^(\d{2})\/(\d{4})$/.exec(text);

  const [month, year] = iso
    ? [iso[2], iso[1]]
    : brazilian
      ? [brazilian[1], brazilian[2]]
      : monthYear
        ? [monthYear[1], monthYear[2]]
        : [null, null];

  const name = month ? MONTH_NAMES[Number(month) - 1] : undefined;
  return name && year ? `${name}/${year}` : text;
}

/** AAAA-MM-DD → DD/MM/AAAA. Outro texto volta como veio. */
export function formatDate(value: string | null | undefined): string {
  if (!value?.trim()) {
    return '—';
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

export interface NumberFormatOptions {
  /** Separador de milhar (padrão: sim). Desligue em campos de formulário. */
  grouping?: boolean;
}

const NUMBER_FORMATS = new Map<string, Intl.NumberFormat>();

function numberFormat(min: number, max: number, grouping: boolean): Intl.NumberFormat {
  const key = `${min}:${max}:${grouping}`;
  let format = NUMBER_FORMATS.get(key);
  if (!format) {
    format = new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      useGrouping: grouping,
    });
    NUMBER_FORMATS.set(key, format);
  }
  return format;
}

/**
 * Número em pt-BR com `minDigits` a `maxDigits` casas (padrão: fixas).
 * Vazio ou não numérico: "—".
 *
 * Casas usadas nas telas: quantidade 3, fator do orçamento 10, km 0–3,
 * índice de reajuste 3, fator de conversão e peso do NER 6.
 */
export function formatNumber(
  value: string | number | null | undefined,
  minDigits = 2,
  maxDigits = minDigits,
  options: NumberFormatOptions = {},
): string {
  const amount = amountOf(value);
  return amount === null
    ? '—'
    : numberFormat(minDigits, maxDigits, options.grouping ?? true).format(amount);
}

/** Percentual: 12,34% (2 casas). Vazio ou não numérico: "—". */
export function formatPercent(
  value: string | number | null | undefined,
  digits = 2,
): string {
  const text = formatNumber(value, digits);
  return text === '—' ? text : `${text}%`;
}

/** Número digitado com vírgula decimal para o formato da API (95,5 → 95.5). */
export function normalizeDecimal(value: string | number): string {
  const text = String(value ?? '').trim();
  return text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
}
