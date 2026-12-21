/**
 * Contratos de leitura da API Budget Engine.
 *
 * Os tipos numéricos das coordenadas aceitam string ou number
 * para acomodar a serialização de campos Decimal do Django REST Framework.
 */

export interface OccurrenceSupplier {
  id: number;
  legal_name: string;
  trade_name: string | null;
  cnpj: string | null;
  phone: string | null;
  email: string | null;
  legal_representative: string | null;
  representative_email: string | null;
  representative_phone: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface OccurrenceMaterial {
  id: number;
  code: string;
  description: string;
  unit: string;
  active: boolean;
}

export interface OccurrenceNature {
  id: number;
  code: string;
  name: string;
  group_code?: string;
}

export interface SupplierLocation {
  id: number;
  supplier: number;
  name: string;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  municipality: string;
  state: string;
  postal_code: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  source: string;
  external_reference: string | null;
  active: boolean;
  nature_ids?: number[];
  material_ids?: number[];
  materials: OccurrenceMaterial[];
  natures: OccurrenceNature[];
  created_at: string;
  updated_at: string;
}

/**
 * Filtros aceitos pela operação list-locations.
 */
export interface OccurrenceLocationFilters {
  supplier_id?: number;
  state?: string;
  municipality?: string;
  material_id?: number;
  nature_id?: number;
  material_status?: 'all' | 'active' | 'inactive';
}

/** Corpo de criar-fornecedor e atualizar-fornecedor (UC15). */
export interface OccurrenceSupplierInput {
  legal_name: string;
  trade_name?: string;
  cnpj?: string | null;
  phone?: string;
  email?: string;
  legal_representative?: string;
  representative_email?: string;
  representative_phone?: string;
}

/**
 * Corpo de criar-local e atualizar-local (UC15). Os materiais vão pelo
 * código SICRO: o budget-engine busca a descrição e a unidade no
 * pricebook-engine.
 */
export interface SupplierLocationInput {
  supplier: number;
  name: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  municipality: string;
  state: string;
  postal_code?: string;
  latitude: string | null;
  longitude: string | null;
  nature_ids: number[];
  material_codes: string[];
}
