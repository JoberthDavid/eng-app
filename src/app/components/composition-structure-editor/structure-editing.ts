import { normalizeDecimal } from '../../core/format/format';
import { ApiStructureGroup } from '../../core/integrations/budget/budget-api.models';

/*
 * Regras da edição de estrutura de composição, usadas pelo editor de
 * estrutura do orçamento e pela composição própria (UC-19).
 */

export const STRUCTURE_GROUP_LABELS: Record<ApiStructureGroup, string> = {
  EQ: 'Equipamento',
  MO: 'Mão de obra',
  MA: 'Material',
  AX: 'Atividade auxiliar',
  TF: 'Tempo fixo',
  LN: 'Transporte (LN)',
  RP: 'Transporte (RP)',
  PV: 'Transporte (PV)',
  FO: 'Transporte (FO)',
};

export const STRUCTURE_GROUPS = Object.keys(STRUCTURE_GROUP_LABELS) as ApiStructureGroup[];

/** Grupos de transporte: o item leva o código do material transportado. */
export const TRANSPORT_GROUPS: readonly ApiStructureGroup[] = ['LN', 'RP', 'PV', 'FO'];

export function isTransportGroup(group: ApiStructureGroup): boolean {
  return TRANSPORT_GROUPS.includes(group);
}

/**
 * Grupo da linha depois de digitar o código: o do padrão do SICRO, mas uma
 * composição (7 dígitos) numa linha de tempo fixo ou de transporte continua
 * nesse grupo (o transporte e o tempo fixo também são composições).
 */
export function groupAfterCode(current: ApiStructureGroup, code: string): ApiStructureGroup {
  const group = sicroGroupOf(code);
  if (group === 'AX' && (current === 'TF' || isTransportGroup(current))) {
    return current;
  }
  return group ?? current;
}

/**
 * Grupo pelo padrão do código do SICRO: composição (7 dígitos) é
 * auxiliar; E0000 equipamento; P0000 mão de obra; M0000 material.
 * Null quando o código não diz o grupo.
 */
export function sicroGroupOf(code: string): ApiStructureGroup | null {
  const value = code.trim().toUpperCase();
  if (/^\d{7}$/.test(value)) {
    return 'AX';
  }
  const prefix: Record<string, ApiStructureGroup> = { E: 'EQ', P: 'MO', M: 'MA' };
  return /^[EPM]\d{4}$/.test(value) ? prefix[value[0]] : null;
}

/** Linha da estrutura em edição. */
export interface DraftItem {
  key: number;
  input_group: ApiStructureGroup;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string;
  /** Transporte: item transportado. */
  proprietary_item: string;
  /** Do SICRO; null quando o item foi incluído no orçamento. */
  sicroQuantity: string | null;
  sicroInputUse: string | null;
  /** Item novo, ainda não gravado: código e grupo editáveis. */
  isNew: boolean;
}

/** Decimal da API para o campo: sem zeros à direita e com vírgula ("2.5000" → "2,5"). */
export function editableDecimal(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const fixed = /e/i.test(value) ? Number(value).toFixed(7) : value;
  const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
  return trimmed.replace('.', ',');
}

export function sameNumber(a: string, b: string): boolean {
  const left = Number(normalizeDecimal(a));
  const right = Number(normalizeDecimal(b));
  return !Number.isNaN(left) && !Number.isNaN(right) && left === right;
}
