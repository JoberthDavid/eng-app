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

/** AAAA-MM-DD (ou AAAA-MM) → MM/AAAA. Outro texto volta como veio. */
export function formatMonthYear(value: string | null | undefined): string {
  if (!value?.trim()) {
    return '—';
  }

  const match = /^(\d{4})-(\d{2})/.exec(value.trim());
  return match ? `${match[2]}/${match[1]}` : value;
}
