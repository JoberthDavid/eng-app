import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { BudgetBdiPageComponent } from './budget-bdi-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { apiBudgetFixture } from '../../core/integrations/budget/budget-api.fixtures';
import { ApiBudgetBdi } from '../../core/integrations/budget/budget-api.models';
import { AuthService } from '../../core/auth/auth.service';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const LINK: ApiBudgetBdi = {
  id: 5,
  bdi_id: 3,
  bdi_name: 'BDI padrão',
  bdi_slug: 'bdi-padrao',
  composition_count: 0,
  created_at: '2026-12-11T10:00:00Z',
};

const CATALOG = [
  {
    id: 3,
    name: 'BDI padrão',
    slug: 'bdi-padrao',
    method: { id: 1, method: 'SICRO' },
    observation: 'BDI de referência para obras rodoviárias.',
    quotas: [
      { id: 31, group: 'A', description: 'ADMINISTRAÇÃO CENTRAL', percentage: 3, variable: 'AC', base: 'CD' as const },
      { id: 32, group: 'D', description: 'LUCRO', percentage: 8, variable: 'L', base: 'CD' as const }
    ],
    result: {
      pv_over_cd: '1.12',
      bdi_over_cd: '12.00',
      bdi_over_pv: '10.71',
      quotas: [
        { id: 31, group: 'A', description: 'ADMINISTRAÇÃO CENTRAL', parameter: '3', pv_percent: '2.68', cd_percent: '3.00' },
        { id: 32, group: 'D', description: 'LUCRO', parameter: '8', pv_percent: '7.14', cd_percent: '8.00' }
      ],
      groups: [{ group: 'A', pv_percent: '2.68', cd_percent: '3.00' }, { group: 'D', pv_percent: '7.14', cd_percent: '8.00' }],
      total_pv_percent: '9.82',
      total_cd_percent: '11.00'
    }
  },
  { id: 4, name: 'BDI reduzido', slug: 'bdi-reduzido', method: { id: 1, method: 'SICRO' }, observation: '', quotas: [] }
];

describe('BudgetBdiPageComponent', () => {
  let fixture: ComponentFixture<BudgetBdiPageComponent>;
  let component: BudgetBdiPageComponent;
  let http: HttpTestingController;

  async function setUp(
    budget = apiBudgetFixture(),
    queryParams: Record<string, string> = {},
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [BudgetBdiPageComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ budgetId: '10' }),
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetBdiPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(budget);
    http.expectOne(url('listar-bdis')).flush(CATALOG);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('oferece só os BDIs cadastrados que ainda não estão no orçamento', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    expect(component.unlinkedBdis.map((bdi) => bdi.id)).toEqual([4]);
    expect(fixture.nativeElement.textContent).toContain('BDI padrão');
  });

  it('exibe os componentes e o resultado calculado do BDI vinculado', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
    expect(text).toContain('MEMÓRIA DO BDI');
    expect(text).toContain('ADMINISTRAÇÃO CENTRAL');
    expect(text).toContain('LUCRO');
    expect(text).toContain('3,00 %');
    expect(text).toContain('8,00 %');
    expect(text).toContain('12,00 %');
    expect(text).toContain('Fator preço/custo');
    expect(text).toContain('BDI de referência para obras rodoviárias.');
  });

  it('o BDI escolhido para vincular aparece no lugar dos já vinculados; sem "Consultar cadastro"', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));
    fixture.detectChanges();
    const page = (): HTMLElement => fixture.nativeElement;
    expect(page().textContent).not.toContain('Consultar cadastro');
    expect(page().querySelector('[data-testid="selected-bdi"]')).toBeNull();
    expect(page().querySelector('[data-testid^="bdi-memory-"]')).not.toBeNull();

    component.bdiToLink.setValue(4);
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    const selected = page().querySelector('[data-testid="selected-bdi"]') as HTMLElement;
    expect(selected).not.toBeNull();
    expect(selected.textContent).toContain('AINDA NÃO VINCULADO');
    expect(page().querySelector('[data-testid^="bdi-memory-"]')).toBeNull();
    expect((page().querySelector('[data-testid="link-bdi"]') as HTMLButtonElement).disabled).toBeFalse();

    component.bdiToLink.setValue(null);
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(page().querySelector('[data-testid="selected-bdi"]')).toBeNull();
    expect(page().querySelector('[data-testid^="bdi-memory-"]')).not.toBeNull();
  });

  it('vincula um BDI ao orçamento', async () => {
    await setUp();

    expect(fixture.nativeElement.textContent).toContain('Nenhum BDI vinculado');

    component.bdiToLink.setValue(3);
    component.linkBdi();

    const request = http.expectOne(url('vincular-bdi-orcamento'));
    expect(request.request.body).toEqual({ budget_id: 10, bdi_id: 3 });
    request.flush(LINK);
    fixture.detectChanges();

    expect(component.budget?.bdis.map((link) => link.id)).toEqual(['5']);
    expect(component.bdiToLink.value).toBeNull();
    expect(component.unlinkedBdis.map((bdi) => bdi.id)).toEqual([4]);
  });

  it('vincula automaticamente o BDI criado na tela de BDI (?bdi=)', async () => {
    await setUp(apiBudgetFixture(), { bdi: '3' });

    const request = http.expectOne(url('vincular-bdi-orcamento'));
    expect(request.request.body).toEqual({ budget_id: 10, bdi_id: 3 });
    request.flush(LINK);
    fixture.detectChanges();

    expect(component.budget?.bdis.map((link) => link.bdiId)).toEqual([3]);
    expect(component.bdiNotice).toContain('BDI padrão');
  });

  it('não revincula BDI que já está no orçamento ao voltar da tela de BDI', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }), { bdi: '3' });

    http.expectNone(url('vincular-bdi-orcamento'));
    expect(component.bdiNotice).toBeNull();
  });

  it('abre a tela de BDI com o orçamento de origem', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    const hrefs = Array.from(
      fixture.nativeElement.querySelectorAll(
        'a',
      ) as NodeListOf<HTMLAnchorElement>,
    ).map((link) => link.getAttribute('href'));

    expect(hrefs).toContain('/bdi?novo=1&orcamento=10');
    expect(hrefs).toContain('/bdi/3?orcamento=10');
    // A volta ao orçamento fica no breadcrumb do app, não na tela.
    expect(hrefs).not.toContain('/orcamentos/10');
  });

  it('mostra a recusa ao desvincular BDI usado', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    component.unlinkBdi(component.budget!.bdis[0]);

    http
      .expectOne((req) => req.url === url('desvincular-bdi-orcamento'))
      .flush(
        { detail: 'O BDI é usado por composições do orçamento.' },
        { status: 409, statusText: 'Conflict' },
      );

    expect(component.bdiError).toContain('usado por composições');
    expect(component.budget?.bdis.length).toBe(1);
  });

  it('esconde as ações de BDI em orçamento finalizado', async () => {
    await setUp(apiBudgetFixture({ status: 'FINALIZED', bdis: [LINK] }));

    expect(component.isFinalized).toBeTrue();
    expect(fixture.nativeElement.textContent).not.toContain('Vincular BDI');
    expect(fixture.nativeElement.querySelector('[data-testid="link-bdi"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Desvincular');
    expect(fixture.nativeElement.querySelector('[aria-label="Desvincular"]')).toBeNull();
  });

  it('o Revisor só consulta: sem vincular nem desvincular', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    const auth = TestBed.inject(AuthService);
    auth.user.set({
      id: '3',
      email: 'rev@example.com',
      is_active: true,
      is_superuser: false,
      permissions: ['budget-engine/listar-bdis-orcamento'],
    } as never);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(component.canEdit).toBeFalse();
    expect(
      element.querySelector('[data-testid="bdi-read-only"]'),
    ).not.toBeNull();
    expect(element.textContent).not.toContain('Vincular BDI');
    expect(element.querySelector('[data-testid="link-bdi"]')).toBeNull();
    expect(element.textContent).not.toContain('Desvincular');
    expect(element.querySelector('[aria-label="Desvincular"]')).toBeNull();
  });
});
