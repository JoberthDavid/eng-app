import { formatMoney, formatMonthYear, formatUnitPrice } from './format';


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
    expect(formatMonthYear('2017-01-01')).toBe('01/2017');
    expect(formatMonthYear('2023-07')).toBe('07/2023');
    expect(formatMonthYear('')).toBe('—');
    expect(formatMonthYear('jul/2023')).toBe('jul/2023');
  });
});
