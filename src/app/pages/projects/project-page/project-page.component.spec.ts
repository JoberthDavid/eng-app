import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { ProjectPageComponent } from './project-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import {
  apiBudgetFixture,
  apiProjectFixture,
} from '../../../core/integrations/budget/budget-api.fixtures';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { of } from 'rxjs';

const url = (operation: string) => integrationUrl('budget-engine', operation);

describe('ProjectPageComponent', () => {
  let component: ProjectPageComponent;
  let fixture: ComponentFixture<ProjectPageComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectPageComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();

    http
      .expectOne((req) => req.url === url('consultar-projeto'))
      .flush(apiProjectFixture());
    http.expectOne((req) => req.url === url('listar-orcamentos')).flush([]);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('carrega o projeto', () => {
    expect(component.project()?.code).toBe('PRJ-001');
    expect(fixture.nativeElement.textContent).toContain(
      'Nenhum orçamento cadastrado',
    );
  });

  it('cria o orçamento com UF, data-base e trechos por SNV', () => {
    component.openCreateBudget();
    component.budgetForm.patchValue({
      description: 'Conservação 2027',
      sourceFileUf: 'go',
      monetaryBaseDate: '2026-07-01',
      highway: 'BR-060',
      snv: '060BGO0010, 060BGO0030',
      quantitySource: 'WORK_PLANS',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="budget-quantity-source"]')).not.toBeNull();

    component.createBudget();

    const request = http.expectOne(url('criar-orcamento'));

    expect(request.request.body).toEqual({
      project_id: 1,
      description: 'Conservação 2027',
      source_file_uf: 'GO',
      monetary_base_date: '2026-07-01',
      methodology: 'SC',
      type_system: 'ON',
      domains: [
        {
          highway: 'BR-060',
          initial_km: null,
          final_km: null,
          snv: '060BGO0010',
        },
        {
          highway: 'BR-060',
          initial_km: null,
          final_km: null,
          snv: '060BGO0030',
        },
      ],
      quantity_source: 'WORK_PLANS',
    });

    request.flush(apiBudgetFixture());
    fixture.detectChanges();

    expect(component.showCreateBudgetForm()).toBeFalse();
    expect(component.project()?.budgets.length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Rascunho');
  });

  it('não envia o orçamento sem UF e data-base', () => {
    component.openCreateBudget();
    component.budgetForm.patchValue({ highway: 'BR-060' });

    component.createBudget();

    http.expectNone(url('criar-orcamento'));
  });

  it('edita código e descrição do projeto', () => {
    component.openEditProject();
    component.projectForm.patchValue({ description: 'Nova descrição' });

    component.updateProject();

    const request = http.expectOne(url('atualizar-projeto'));
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      project_id: 1,
      code: 'PRJ-001',
      description: 'Nova descrição',
    });
    request.flush(apiProjectFixture({ description: 'Nova descrição' }));
    fixture.detectChanges();

    expect(component.showEditProjectForm()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Nova descrição');
  });

  it('exclui o projeto sem orçamentos e volta à lista', () => {
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(
      true,
    );

    component.deleteProject();

    const request = http.expectOne((req) => req.url === url('excluir-projeto'));
    expect(request.request.params.get('project_id')).toBe('1');
    request.flush(null);

    expect(navigate).toHaveBeenCalledWith(['/projetos']);
  });

  it('mostra a recusa ao excluir projeto com orçamentos', () => {
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));

    component.deleteProject();
    http
      .expectOne((req) => req.url === url('excluir-projeto'))
      .flush(
        { detail: 'Projeto com orçamentos não pode ser excluído.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(component.projectError()).toContain('orçamentos');
  });

  it('exclui orçamento rascunho da lista', () => {
    component.openCreateBudget();
    component.budgetForm.patchValue({
      sourceFileUf: 'GO',
      monetaryBaseDate: '2026-07-01',
      highway: 'BR-060',
    });
    component.createBudget();
    http.expectOne(url('criar-orcamento')).flush(apiBudgetFixture());
    fixture.detectChanges();
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));

    component.deleteBudget(component.project()!.budgets[0]);
    http.expectOne((req) => req.url === url('excluir-orcamento')).flush(null);
    fixture.detectChanges();

    expect(component.project()?.budgets.length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain(
      'Nenhum orçamento cadastrado',
    );
  });

  it('lista o orçamento com link na descrição, sem Código nem Ação, e ações com ícones', () => {
    component.openCreateBudget();
    component.budgetForm.patchValue({ sourceFileUf: 'GO', monetaryBaseDate: '2026-07-01', highway: 'BR-060' });
    component.createBudget();
    http.expectOne(url('criar-orcamento')).flush(apiBudgetFixture());
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const budget = component.project()!.budgets[0];
    const link = element.querySelector(`[data-testid="open-budget-${budget.id}"]`);
    expect(link?.getAttribute('href')).toBe(`/orcamentos/${budget.id}`);
    expect(link?.textContent?.trim()).toBe(budget.description || `Orçamento ${budget.id}`);

    const headers = Array.from(element.querySelectorAll('th')).map((th) => th.textContent?.trim());
    expect(headers).not.toContain('Código');
    expect(headers).not.toContain('Ação');

    for (const id of ['edit-project', 'delete-project', 'new-budget']) {
      expect(element.querySelector(`[data-testid="${id}"] app-icon`)).not.toBeNull();
    }
  });
});
