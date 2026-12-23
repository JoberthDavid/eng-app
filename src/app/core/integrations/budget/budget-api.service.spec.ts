import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Observable } from 'rxjs';

import { BudgetApiService } from './budget-api.service';
import { integrationUrl } from '../../api/api-url';

/**
 * Cada método chama uma operação do budget-engine pelo gateway: os ids vão
 * na query em GET e DELETE e no corpo em POST, PUT e PATCH.
 */
interface Case {
  name: string;
  call: (api: BudgetApiService) => Observable<unknown>;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  operation: string;
  params?: Record<string, string>;
  body?: Record<string, unknown>;
}

const CASES: Case[] = [
  { name: 'listReports', call: (a) => a.listReports(10), method: 'GET', operation: 'listar-relatorios-orcamento', params: { budget_id: '10' } },
  { name: 'createReport', call: (a) => a.createReport('10', ['summary']), method: 'POST', operation: 'criar-relatorio-orcamento', body: { budget_id: 10, sections: ['summary'] } },
  { name: 'getReport', call: (a) => a.getReport(4), method: 'GET', operation: 'consultar-relatorio', params: { report_id: '4' } },
  { name: 'downloadReport', call: (a) => a.downloadReport(4), method: 'GET', operation: 'baixar-relatorio', params: { report_id: '4' } },
  { name: 'deleteReport', call: (a) => a.deleteReport(4), method: 'DELETE', operation: 'excluir-relatorio', params: { report_id: '4' } },
  { name: 'listProjects', call: (a) => a.listProjects(), method: 'GET', operation: 'listar-projetos', params: {} },
  { name: 'getProject', call: (a) => a.getProject(3), method: 'GET', operation: 'consultar-projeto', params: { project_id: '3' } },
  { name: 'createProject', call: (a) => a.createProject({ code: 'P-1', name: 'Rodovia' } as never), method: 'POST', operation: 'criar-projeto', body: { code: 'P-1', name: 'Rodovia' } },
  { name: 'updateProject', call: (a) => a.updateProject(3, { name: 'Nova' } as never), method: 'PATCH', operation: 'atualizar-projeto', body: { project_id: 3, name: 'Nova' } },
  { name: 'deleteProject', call: (a) => a.deleteProject(3), method: 'DELETE', operation: 'excluir-projeto', params: { project_id: '3' } },
  { name: 'listBudgets', call: (a) => a.listBudgets(3), method: 'GET', operation: 'listar-orcamentos', params: { project_id: '3' } },
  { name: 'getBudget', call: (a) => a.getBudget(10), method: 'GET', operation: 'consultar-orcamento', params: { budget_id: '10' } },
  { name: 'createBudget', call: (a) => a.createBudget(3, { description: 'Orç.' } as never), method: 'POST', operation: 'criar-orcamento', body: { project_id: 3, description: 'Orç.' } },
  { name: 'updateBudget', call: (a) => a.updateBudget(10, { status: 'ACTIVE' } as never), method: 'PATCH', operation: 'atualizar-orcamento', body: { budget_id: 10, status: 'ACTIVE' } },
  { name: 'deleteBudget', call: (a) => a.deleteBudget(10), method: 'DELETE', operation: 'excluir-orcamento', params: { budget_id: '10' } },
  { name: 'createService', call: (a) => a.createService(10, { code: 'S-1' } as never), method: 'POST', operation: 'criar-servico', body: { budget_id: 10, code: 'S-1' } },
  { name: 'updateService', call: (a) => a.updateService(7, { quantity: '2' } as never), method: 'PATCH', operation: 'atualizar-servico', body: { service_id: 7, quantity: '2' } },
  { name: 'deleteService', call: (a) => a.deleteService(7), method: 'DELETE', operation: 'excluir-servico', params: { service_id: '7' } },
  { name: 'linkBdi', call: (a) => a.linkBdi(10, 2), method: 'POST', operation: 'vincular-bdi-orcamento', body: { budget_id: 10, bdi_id: 2 } },
  { name: 'unlinkBdi', call: (a) => a.unlinkBdi(5), method: 'DELETE', operation: 'desvincular-bdi-orcamento', params: { budget_bdi_id: '5' } },
  { name: 'addComposition', call: (a) => a.addComposition(7, { composition_id: '4011209' } as never), method: 'POST', operation: 'adicionar-composicao', body: { service_id: 7, composition_id: '4011209' } },
  { name: 'updateComposition', call: (a) => a.updateComposition(8, { factor: '2' } as never), method: 'PATCH', operation: 'atualizar-composicao-orcamento', body: { budget_composition_id: 8, factor: '2' } },
  { name: 'removeComposition', call: (a) => a.removeComposition(8), method: 'DELETE', operation: 'remover-composicao', params: { budget_composition_id: '8' } },
  { name: 'linkNer', call: (a) => a.linkNer(10, 4), method: 'PUT', operation: 'vincular-ner-orcamento', body: { budget_id: 10, calculation_id: 4 } },
  { name: 'unlinkNer', call: (a) => a.unlinkNer(10), method: 'DELETE', operation: 'desvincular-ner-orcamento', params: { budget_id: '10' } },
  { name: 'abcCompositions sem limites', call: (a) => a.abcCompositions(10), method: 'GET', operation: 'curva-abc-composicoes', params: { budget_id: '10' } },
  { name: 'abcCompositions com limites', call: (a) => a.abcCompositions(10, { a: 80, b: 95 }), method: 'GET', operation: 'curva-abc-composicoes', params: { budget_id: '10', a_limit: '80', b_limit: '95' } },
  { name: 'abcInputs', call: (a) => a.abcInputs(10), method: 'GET', operation: 'curva-abc-insumos', params: { budget_id: '10' } },
  { name: 'abcInputs refazendo o cache', call: (a) => a.abcInputs(10, true), method: 'GET', operation: 'curva-abc-insumos', params: { budget_id: '10', refresh: 'true' } },
  { name: 'getSchedule', call: (a) => a.getSchedule(10), method: 'GET', operation: 'consultar-cronograma', params: { budget_id: '10' } },
  { name: 'saveSchedule', call: (a) => a.saveSchedule(10, { duration_months: 2 } as never), method: 'PUT', operation: 'atualizar-cronograma', body: { budget_id: 10, duration_months: 2 } },
  { name: 'deleteSchedule', call: (a) => a.deleteSchedule(10), method: 'DELETE', operation: 'excluir-cronograma', params: { budget_id: '10' } },
  { name: 'getTransports', call: (a) => a.getTransports(10), method: 'GET', operation: 'consultar-transportes-orcamento', params: { budget_id: '10' } },
  { name: 'getTransports refazendo', call: (a) => a.getTransports(10, true), method: 'GET', operation: 'consultar-transportes-orcamento', params: { budget_id: '10', refresh: 'true' } },
  { name: 'updateTransportMode', call: (a) => a.updateTransportMode(10, 'B' as never), method: 'PATCH', operation: 'atualizar-modo-transporte', body: { budget_id: 10, mode: 'B' } },
  { name: 'saveTransportRoutes', call: (a) => a.saveTransportRoutes(10, []), method: 'PUT', operation: 'gravar-rotas-transporte', body: { budget_id: 10, routes: [] } },
  { name: 'getMobilization', call: (a) => a.getMobilization(10), method: 'GET', operation: 'consultar-mobilizacao-orcamento', params: { budget_id: '10' } },
  { name: 'getMobilization refazendo', call: (a) => a.getMobilization(10, true), method: 'GET', operation: 'consultar-mobilizacao-orcamento', params: { budget_id: '10', refresh: 'true' } },
  { name: 'saveMobilization', call: (a) => a.saveMobilization(10, { km_pv: '80' }), method: 'PUT', operation: 'gravar-mobilizacao-orcamento', body: { budget_id: 10, km_pv: '80' } },
  { name: 'getFit', call: (a) => a.getFit(10), method: 'GET', operation: 'consultar-fit-orcamento', params: { budget_id: '10' } },
  { name: 'saveFit', call: (a) => a.saveFit(10, { target_year: 2024 }), method: 'PUT', operation: 'gravar-fit-orcamento', body: { budget_id: 10, target_year: 2024 } },
  { name: 'createServiceGroup', call: (a) => a.createServiceGroup(10, { code: '01', description: 'Roçada' }), method: 'POST', operation: 'criar-grupo-servicos', body: { budget_id: 10, code: '01', description: 'Roçada' } },
  { name: 'updateServiceGroup', call: (a) => a.updateServiceGroup(4, { position: 2 }), method: 'PATCH', operation: 'atualizar-grupo-servicos', body: { group_id: 4, position: 2 } },
  { name: 'deleteServiceGroup', call: (a) => a.deleteServiceGroup(4), method: 'DELETE', operation: 'excluir-grupo-servicos', params: { group_id: '4' } },
  { name: 'listWorkPlans', call: (a) => a.listWorkPlans(10), method: 'GET', operation: 'listar-planos-trabalho', params: { budget_id: '10' } },
  { name: 'createWorkPlan', call: (a) => a.createWorkPlan(10, { name: '2026' }), method: 'POST', operation: 'criar-plano-trabalho', body: { budget_id: 10, name: '2026' } },
  { name: 'getWorkPlan', call: (a) => a.getWorkPlan(3), method: 'GET', operation: 'consultar-plano-trabalho', params: { plan_id: '3' } },
  { name: 'updateWorkPlan', call: (a) => a.updateWorkPlan(3, { mode: 'REPEAT', source_plan_id: 2 }), method: 'PATCH', operation: 'atualizar-plano-trabalho', body: { plan_id: 3, mode: 'REPEAT', source_plan_id: 2 } },
  { name: 'deleteWorkPlan', call: (a) => a.deleteWorkPlan(3), method: 'DELETE', operation: 'excluir-plano-trabalho', params: { plan_id: '3' } },
  { name: 'saveWorkPlanMeasurements', call: (a) => a.saveWorkPlanMeasurements(3, [{ service_id: 7, remove: true }]), method: 'PUT', operation: 'gravar-medicoes-plano-trabalho', body: { plan_id: 3, services: [{ service_id: 7, remove: true }] } },
  { name: 'calculateWorkPlan', call: (a) => a.calculateWorkPlan(3), method: 'GET', operation: 'calcular-plano-trabalho', params: { plan_id: '3' } },
  { name: 'getWorkPlanSchedule', call: (a) => a.getWorkPlanSchedule(3), method: 'GET', operation: 'consultar-cronograma-plano-trabalho', params: { plan_id: '3' } },
  { name: 'saveWorkPlanSchedule', call: (a) => a.saveWorkPlanSchedule(3, { duration_months: 2, start_month: '2026-01' }), method: 'PUT', operation: 'gravar-cronograma-plano-trabalho', body: { plan_id: 3, duration_months: 2, start_month: '2026-01' } },
  { name: 'deleteWorkPlanSchedule', call: (a) => a.deleteWorkPlanSchedule(3), method: 'DELETE', operation: 'excluir-cronograma-plano-trabalho', params: { plan_id: '3' } },
  { name: 'listComments', call: (a) => a.listComments('10'), method: 'GET', operation: 'listar-comentarios-orcamento', params: { budget_id: '10' } },
  { name: 'createComment', call: (a) => a.createComment('10', { text: 'Rever' } as never), method: 'POST', operation: 'criar-comentario-orcamento', body: { budget_id: 10, text: 'Rever' } },
  { name: 'resolveComment sem resposta', call: (a) => a.resolveComment('10', 6, 'ACCEPTED' as never), method: 'PATCH', operation: 'responder-comentario-orcamento', body: { budget_id: 10, comment_id: 6, status: 'ACCEPTED' } },
  { name: 'resolveComment com resposta', call: (a) => a.resolveComment(10, 6, 'REJECTED' as never, 'Não procede'), method: 'PATCH', operation: 'responder-comentario-orcamento', body: { budget_id: 10, comment_id: 6, status: 'REJECTED', response: 'Não procede' } },
  { name: 'getCompositionTransport', call: (a) => a.getCompositionTransport(10, '0307731', { serviceId: '7', referenceBaseDate: '2023-07-01' }), method: 'GET', operation: 'detalhar-transporte-composicao', params: { budget_id: '10', composition_id: '0307731', service_id: '7', reference_base_date: '2023-07-01' } },
  { name: 'getCompositionTransport sem opções', call: (a) => a.getCompositionTransport(10, '0307731'), method: 'GET', operation: 'detalhar-transporte-composicao', params: { budget_id: '10', composition_id: '0307731' } },
  { name: 'generateTransportServices', call: (a) => a.generateTransportServices(10), method: 'POST', operation: 'gerar-servicos-transporte', body: { budget_id: 10 } },
  { name: 'getAsphaltMaterials', call: (a) => a.getAsphaltMaterials(10), method: 'GET', operation: 'consultar-materiais-asfalticos', params: { budget_id: '10' } },
  { name: 'updateAsphaltConfig', call: (a) => a.updateAsphaltConfig(10, { icms_mode: 'X' } as never), method: 'PATCH', operation: 'atualizar-materiais-asfalticos', body: { budget_id: 10, icms_mode: 'X' } },
  { name: 'getAnpMaterials', call: (a) => a.getAnpMaterials(10), method: 'GET', operation: 'consultar-materiais-anp-orcamento', params: { budget_id: '10' } },
  { name: 'saveAnpMaterials', call: (a) => a.saveAnpMaterials(10, []), method: 'PUT', operation: 'gravar-materiais-anp-orcamento', body: { budget_id: 10, materials: [] } },
  { name: 'saveAsphaltRoutes', call: (a) => a.saveAsphaltRoutes(10, []), method: 'PUT', operation: 'gravar-rotas-materiais-asfalticos', body: { budget_id: 10, routes: [] } },
  { name: 'createAsphaltCompositions', call: (a) => a.createAsphaltCompositions(10, { material_code: 'M0104', kind: 'ACQUISITION', factor: '1', budget_bdi_id: 4, service_id: 11 }), method: 'POST', operation: 'criar-composicoes-materiais-asfalticos', body: { budget_id: 10, material_code: 'M0104', kind: 'ACQUISITION', factor: '1', budget_bdi_id: 4, service_id: 11 } },
  { name: 'listInputValues', call: (a) => a.listInputValues(10), method: 'GET', operation: 'listar-valores-insumo', params: { budget_id: '10' } },
  { name: 'createInputValue', call: (a) => a.createInputValue('10', { code: 'M0028', group: 'MA', value: '1' }), method: 'POST', operation: 'criar-valor-insumo', body: { budget_id: 10, code: 'M0028', group: 'MA', value: '1' } },
  { name: 'updateInputValue', call: (a) => a.updateInputValue(3, { value: '2' }), method: 'PATCH', operation: 'atualizar-valor-insumo', params: { input_value_id: '3' }, body: { value: '2' } },
  { name: 'deleteInputValue', call: (a) => a.deleteInputValue(3), method: 'DELETE', operation: 'excluir-valor-insumo', params: { input_value_id: '3' } },
  { name: 'listInputSubstitutions', call: (a) => a.listInputSubstitutions(10), method: 'GET', operation: 'listar-substituicoes-insumo', params: { budget_id: '10' } },
  { name: 'createInputSubstitution', call: (a) => a.createInputSubstitution('10', { group: 'MO', sicro_code: 'P9821', description: 'P', value: '3' }), method: 'POST', operation: 'criar-substituicao-insumo', body: { budget_id: 10, group: 'MO', sicro_code: 'P9821', description: 'P', value: '3' } },
  { name: 'updateInputSubstitution', call: (a) => a.updateInputSubstitution(3, { value: '2' }), method: 'PATCH', operation: 'atualizar-substituicao-insumo', params: { substitution_id: '3' }, body: { value: '2' } },
  { name: 'deleteInputSubstitution', call: (a) => a.deleteInputSubstitution(3), method: 'DELETE', operation: 'excluir-substituicao-insumo', params: { substitution_id: '3' } },
  { name: 'adoptQuotation', call: (a) => a.adoptQuotation(10, 9), method: 'POST', operation: 'adotar-cotacao-valor-insumo', body: { budget_id: 10, budget_quotation_id: 9 } },
  { name: 'adoptQuotation com justificativa', call: (a) => a.adoptQuotation('10', 9, 'Menor preço'), method: 'POST', operation: 'adotar-cotacao-valor-insumo', body: { budget_id: 10, budget_quotation_id: 9, justification: 'Menor preço' } },
  { name: 'listCompositionStructures', call: (a) => a.listCompositionStructures(10), method: 'GET', operation: 'listar-estruturas-composicao', params: { budget_id: '10' } },
  { name: 'copyCompositionStructure', call: (a) => a.copyCompositionStructure('10', '0307731', '2023-07-01'), method: 'POST', operation: 'copiar-estrutura-composicao', body: { budget_id: 10, code: '0307731', reference_base_date: '2023-07-01' } },
  { name: 'copyCompositionStructure com justificativa', call: (a) => a.copyCompositionStructure(10, '0307731', '2023-07-01', 'Campo'), method: 'POST', operation: 'copiar-estrutura-composicao', body: { budget_id: 10, code: '0307731', reference_base_date: '2023-07-01', justification: 'Campo' } },
  { name: 'getCompositionStructure', call: (a) => a.getCompositionStructure(4), method: 'GET', operation: 'consultar-estrutura-composicao', params: { structure_id: '4' } },
  { name: 'saveCompositionStructure', call: (a) => a.saveCompositionStructure(4, { production: '2' }), method: 'PUT', operation: 'gravar-estrutura-composicao', params: { structure_id: '4' }, body: { production: '2' } },
  { name: 'deleteCompositionStructure', call: (a) => a.deleteCompositionStructure(4), method: 'DELETE', operation: 'excluir-estrutura-composicao', params: { structure_id: '4' } },
  { name: 'getFinalization', call: (a) => a.getFinalization(10), method: 'GET', operation: 'consultar-finalizacao-orcamento', params: { budget_id: '10' } },
  { name: 'finalizeBudget', call: (a) => a.finalizeBudget('10'), method: 'POST', operation: 'finalizar-orcamento', body: { budget_id: 10 } },
  { name: 'reopenBudget', call: (a) => a.reopenBudget(10), method: 'DELETE', operation: 'reabrir-orcamento', params: { budget_id: '10' } },
  { name: 'listOwnItems', call: (a) => a.listOwnItems({ kind: 'MA', search: 'brita', active: true, teamId: 4, projectId: 5 }), method: 'GET', operation: 'listar-itens-proprios', params: { kind: 'MA', search: 'brita', active: 'true', team_id: '4', project_id: '5' } },
  { name: 'nextOwnItemCode', call: (a) => a.nextOwnItemCode('EQ', 4), method: 'GET', operation: 'sugerir-codigo-item-proprio', params: { kind: 'EQ', team_id: '4' } },
  { name: 'createOwnItem', call: (a) => a.createOwnItem({ kind: 'MA', code: 'PM-0001' } as never), method: 'POST', operation: 'criar-item-proprio', body: { kind: 'MA', code: 'PM-0001' } },
  { name: 'updateOwnItem', call: (a) => a.updateOwnItem(2, { active: false } as never), method: 'PATCH', operation: 'atualizar-item-proprio', params: { own_item_id: '2' }, body: { active: false } },
  { name: 'deleteOwnItem', call: (a) => a.deleteOwnItem(2), method: 'DELETE', operation: 'excluir-item-proprio', params: { own_item_id: '2' } },
  { name: 'getOwnCompositionStructure', call: (a) => a.getOwnCompositionStructure(3), method: 'GET', operation: 'consultar-estrutura-composicao-propria', params: { own_item_id: '3' } },
  { name: 'saveOwnCompositionStructure', call: (a) => a.saveOwnCompositionStructure(3, { production: '10' } as never), method: 'PUT', operation: 'gravar-estrutura-composicao-propria', params: { own_item_id: '3' }, body: { production: '10' } },
  { name: 'listProjectOwnItemPrices', call: (a) => a.listProjectOwnItemPrices(5), method: 'GET', operation: 'listar-precos-itens-proprios', params: { project_id: '5' } },
  { name: 'saveOwnItemPrice', call: (a) => a.saveOwnItemPrice(5, 2, { value: '10.00' } as never), method: 'PUT', operation: 'gravar-preco-item-proprio', params: { project_id: '5', own_item_id: '2' }, body: { value: '10.00' } },
  { name: 'deleteOwnItemPrice', call: (a) => a.deleteOwnItemPrice(5, 2), method: 'DELETE', operation: 'excluir-preco-item-proprio', params: { project_id: '5', own_item_id: '2' } },
  { name: 'getCalculationData', call: (a) => a.getCalculationData(10), method: 'GET', operation: 'consultar-dados-calculo-orcamento', params: { budget_id: '10' } },
  { name: 'calculateBudget', call: (a) => a.calculateBudget({ budget_id: 10 } as never), method: 'POST', operation: 'calcular-orcamento', body: { budget_id: 10 } },
];

describe('BudgetApiService', () => {
  let api: BudgetApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    api = TestBed.inject(BudgetApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  for (const item of CASES) {
    it(`${item.name}: ${item.method} ${item.operation}`, () => {
      let answered = false;
      item.call(api).subscribe(() => (answered = true));

      const request = http.expectOne(
        (req) => req.url === integrationUrl('budget-engine', item.operation),
      );

      expect(request.request.method).toBe(item.method);

      if (item.params) {
        const params = Object.fromEntries(
          request.request.params.keys().map((key) => [key, request.request.params.get(key)]),
        );
        expect(params).toEqual(item.params);
      }

      if (item.body) {
        expect(request.request.body).toEqual(item.body);
      }

      request.flush({});
      expect(answered).toBeTrue();
    });
  }

  it('cobre todos os métodos públicos do serviço', () => {
    const methods = Object.getOwnPropertyNames(BudgetApiService.prototype).filter(
      (name) => name !== 'constructor',
    );
    const covered = new Set(CASES.map((item) => item.name.split(' ')[0]));

    expect(methods.filter((name) => !covered.has(name))).toEqual([]);
  });
});
