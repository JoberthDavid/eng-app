import { formatDate, formatMoney, formatMonthYear, formatNumber, formatPercent, formatUnitPrice } from './format';


describe('formatação comum', () => {
  const text = (value: string) => value.replace(/\s/g, ' ');

  it('preço de insumo sempre com 4 casas', () => {
    expect(text(formatUnitPrice('7.688'))).toBe('R$ 7,6880');
    expect(text(formatUnitPrice('76825.4425'))).toBe('R$ 76.825,4425');
    expect(text(formatUnitPrice(0.8))).toBe('R$ 0,8000');
  });

  it('custos e totais com 2 casas', () => {
    expect(text(formatMoney('1205.2'))).toBe('R$ 1.205,20');
    expect(text(formatMoney(80.1446))).toBe('R$ 80,14');
  });

  it('texto que não é número volta como veio', () => {
    expect(formatMoney('—')).toBe('—');
    expect(formatUnitPrice(null)).toBe('—');
    expect(formatMoney('')).toBe('');
  });

  it('data-base em MM/AAAA', () => {
    expect(formatMonthYear('2017-01-01')).toBe('jan/2017');
    expect(formatMonthYear('2023-07')).toBe('jul/2023');
    expect(formatMonthYear('01/12/2023')).toBe('dez/2023');
    expect(formatMonthYear('05/2024')).toBe('mai/2024');
    expect(formatDate('2026-12-31')).toBe('31/12/2026');
    expect(formatDate('')).toBe('—');
    expect(formatMonthYear('')).toBe('—');
    expect(formatMonthYear('jul/2023')).toBe('jul/2023');
  });
});

describe('formatNumber e formatPercent', () => {
  it('casas fixas ou faixa, com milhar', () => {
    expect(formatNumber(1234.5)).toBe('1.234,50');
    expect(formatNumber('2.5', 0, 4)).toBe('2,5');
    expect(formatNumber(0.1234567, 6)).toBe('0,123457');
  });

  it('formata quantidades com 3 casas e fatores do orçamento com 10 casas', () => {
    expect(formatNumber('6739.200000000001', 3, 3)).toBe('6.739,200');
    expect(formatNumber('6739', 3, 3)).toBe('6.739,000');
    expect(formatNumber('1', 10, 10)).toBe('1,0000000000');
    expect(formatNumber('1.1234567891', 10, 10)).toBe('1,1234567891');
  });

  it('sem separador de milhar para campos de formulário', () => {
    expect(formatNumber(1234.5, 0, 3, { grouping: false })).toBe('1234,5');
  });

  it('vazio ou não numérico vira travessão', () => {
    expect(formatNumber(null)).toBe('—');
    expect(formatNumber('abc')).toBe('—');
    expect(formatPercent(undefined)).toBe('—');
  });

  it('percentual com duas casas', () => {
    expect(formatPercent(12.3456)).toBe('12,35%');
    expect(formatPercent('7')).toBe('7,00%');
  });
});
