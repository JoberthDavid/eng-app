export interface Material {
  /** Id do preço no pricebook (um por código, UF e data-base). */
  id?: number;
  code: string;
  description: string;
  unit: string;
  inputGroup: 'MA';
  uf: string;
  /** Data-base, AAAA-MM-DD. */
  referenceDate: string;
  /** Preço unitário, decimal com ponto (como vem do pricebook). */
  referenceValue: string;
}