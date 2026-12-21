import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { ProjectService } from './project.service';
import { integrationUrl } from '../core/api/api-url';
import {
  apiBudgetFixture,
  apiProjectFixture,
} from '../core/integrations/budget/budget-api.fixtures';
import { ApiBudgetDetail } from '../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

describe('ProjectService', () => {
  let service: ProjectService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });

    service = TestBed.inject(ProjectService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carrega o projeto com seus orçamentos e guarda em cache', () => {
    let code = '';

    service.loadProject('1').subscribe((project) => (code = project.code));

    http
      .expectOne(
        (req) =>
          req.url === url('consultar-projeto') &&
          req.params.get('project_id') === '1',
      )
      .flush(apiProjectFixture());

    const budget: Partial<ApiBudgetDetail> = apiBudgetFixture();
    delete budget.services;

    http
      .expectOne(
        (req) =>
          req.url === url('listar-orcamentos') &&
          req.params.get('project_id') === '1',
      )
      .flush([budget]);

    expect(code).toBe('PRJ-001');

    const cachedBudget = service.getBudgetById('10');

    expect(cachedBudget?.sourceFileUf).toBe('GO');
    expect(cachedBudget?.monetaryBaseDate).toBe('2026-07-01');
    expect(cachedBudget?.highway).toBe('BR-060');
    expect(service.getProjectByBudgetId('10')?.code).toBe('PRJ-001');
  });

  it('cria o orçamento no projeto e o inclui no cache', () => {
    service.loadProjects().subscribe();
    http
      .expectOne(url('listar-projetos'))
      .flush([apiProjectFixture({ budget_count: 0 })]);

    service
      .createBudget('1', {
        source_file_uf: 'GO',
        methodology: 'SC',
        type_system: 'ON',
        monetary_base_date: '2026-07-01',
      })
      .subscribe();

    const request = http.expectOne(url('criar-orcamento'));

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(
      jasmine.objectContaining({ project_id: 1, source_file_uf: 'GO' }),
    );

    request.flush(apiBudgetFixture());

    const project = service.getById('1');

    expect(project?.budgets.map((budget) => budget.id)).toEqual(['10']);
    expect(project?.budgetCount).toBe(1);
  });

  it('grava a composição com a quantidade do serviço × fator', () => {
    service.loadBudget('10').subscribe();
    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(apiBudgetFixture());

    const serviceItem = service.getBudgetById('10')!.services[0];

    service
      .addCompositionToService(
        '10',
        serviceItem,
        { code: '4805751', unit: 'ha', referenceDate: '2025-04-01', factor: 0.5 },
        { description: 'Roçada manual', unitCost: '50.72' },
      )
      .subscribe();

    const request = http.expectOne(url('adicionar-composicao'));

    expect(request.request.body).toEqual({
      service_id: 100,
      composition_id: '4805751',
      unit: 'ha',
      reference_base_date: '2025-04-01',
      factor: '0.5',
    });

    request.flush({
      id: 7,
      label: 1,
      composition_id: '4805751',
      reference_base_date: '2025-04-01',
      factor: '0.500000',
      budget_bdi_id: null,
    });

    const composition = service.getCompositionByBudget('10', '4805751');

    expect(composition?.quantity).toBe(100);
    expect(composition?.unitCost).toBe('50.72');
    expect(composition?.description).toBe('Roçada manual');
  });

  it('grupos de serviços (UC12): cria, move o serviço e exclui deixando-o sem grupo', () => {
    service.loadBudget('10').subscribe();
    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(apiBudgetFixture({ service_groups: [{ id: 5, code: '02', description: 'Drenagem', position: 2 }] }));
    const budget = service.getBudgetById('10')!;
    expect(budget.serviceGroups?.map((group) => group.code)).toEqual(['02']);
    expect(budget.services[0].groupId).toBeNull();

    service.createServiceGroup('10', { code: '01', description: 'Roçada', position: 1 }).subscribe();
    const create = http.expectOne(url('criar-grupo-servicos'));
    expect(create.request.body).toEqual({ budget_id: 10, code: '01', description: 'Roçada', position: 1 });
    create.flush({ id: 6, code: '01', description: 'Roçada', position: 1 });
    expect(budget.serviceGroups?.map((group) => group.code)).toEqual(['01', '02']);

    const item = budget.services[0];
    service
      .updateService('10', item, { code: item.code, description: item.description, unit: item.unit, quantity: item.quantity, groupId: '6' })
      .subscribe();
    const update = http.expectOne(url('atualizar-servico'));
    expect(update.request.body.group_id).toBe(6);
    update.flush({ ...apiBudgetFixture().services[0], group_id: 6 });
    expect(item.groupId).toBe('6');

    service.deleteServiceGroup('10', '6').subscribe();
    const remove = http.expectOne((req) => req.url === url('excluir-grupo-servicos'));
    expect(remove.request.params.get('group_id')).toBe('6');
    remove.flush(null);
    expect(budget.serviceGroups?.map((group) => group.code)).toEqual(['02']);
    expect(item.groupId).toBeNull();
  });

  it('serviço sem groupId não envia group_id', () => {
    service.addServiceToBudget('10', { code: 'S9', description: 'X', unit: 'm', quantity: 1 }).subscribe();
    const request = http.expectOne(url('criar-servico'));
    expect('group_id' in request.request.body).toBeFalse();
    request.flush({ ...apiBudgetFixture().services[0], id: 101 });
  });

  it('vincula e desvincula BDI do orçamento e grava o BDI da composição', () => {
    service.loadBudget('10').subscribe();
    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(apiBudgetFixture());

    service.linkBdiToBudget('10', 3).subscribe();

    const link = http.expectOne(url('vincular-bdi-orcamento'));
    expect(link.request.body).toEqual({ budget_id: 10, bdi_id: 3 });
    link.flush({
      id: 5,
      bdi_id: 3,
      bdi_name: 'BDI padrão',
      bdi_slug: 'bdi-padrao',
      composition_count: 0,
      created_at: '2026-12-11T10:00:00Z',
    });

    const budget = service.getBudgetById('10')!;
    expect(budget.bdis.map((item) => item.name)).toEqual(['BDI padrão']);

    service
      .addCompositionToService('10', budget.services[0], {
        code: '4805751',
        unit: 'ha',
        referenceDate: '2025-04-01',
        factor: 1,
        budgetBdiId: '5',
      })
      .subscribe();

    const composition = http.expectOne(url('adicionar-composicao'));
    expect(composition.request.body.budget_bdi_id).toBe(5);
    composition.flush({
      id: 8,
      label: 1,
      composition_id: '4805751',
      reference_base_date: '2025-04-01',
      factor: '1.000000',
      budget_bdi_id: 5,
    });

    expect(budget.bdis[0].compositionCount).toBe(1);
    expect(service.getCompositionByBudget('10', '4805751')?.budgetBdiId).toBe(
      '5',
    );

    service.unlinkBdiFromBudget('10', '5').subscribe();

    const unlink = http.expectOne(
      (req) => req.url === url('desvincular-bdi-orcamento'),
    );
    expect(unlink.request.method).toBe('DELETE');
    expect(unlink.request.params.get('budget_bdi_id')).toBe('5');
    unlink.flush(null, { status: 204, statusText: 'No Content' });

    expect(service.getBudgetById('10')!.bdis).toEqual([]);
  });
});
