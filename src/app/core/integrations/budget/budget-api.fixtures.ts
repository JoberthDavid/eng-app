import {
  ApiBudgetDetail,
  ApiProject
} from './budget-api.models';


/*
 * Respostas de exemplo do budget-engine para os testes.
 */

export function apiProjectFixture(
  overrides: Partial<ApiProject> = {}
): ApiProject {
  return {
    id: 1,
    code: 'PRJ-001',
    description: 'Conservação BR-060/GO',
    budget_count: 1,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides
  };
}

export function apiBudgetFixture(
  overrides: Partial<ApiBudgetDetail> = {}
): ApiBudgetDetail {
  return {
    id: 10,
    project_id: 1,
    description: 'Conservação rotineira 2027',
    source_file_uf: 'GO',
    methodology: 'SC',
    type_system: 'ON',
    monetary_base_date: '2026-07-01',
    status: 'DRAFT',
    domains: [
      {
        id: 1,
        highway: 'BR-060',
        initial_km: null,
        final_km: null,
        snv: '060BGO0010'
      }
    ],
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    services: [
      {
        id: 100,
        label: 1,
        code: 'S-01',
        description: 'Roçada manual',
        unit: 'm²',
        quantity: '200.0000',
        compositions: []
      }
    ],
    bdis: [],
    ...overrides
  };
}
