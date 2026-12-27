import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import {
  BudgetReportsPageComponent,
  POLL_MS,
  fileBlob,
  formatSize,
} from './budget-reports-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import {
  ApiBudgetReport,
  ApiBudgetReports,
} from '../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const SECTIONS = [
  { code: 'summary', label: 'Resumo' },
  { code: 'spreadsheet', label: 'Orçamento' },
  { code: 'compositions', label: 'Composições (principais e auxiliares)' },
  { code: 'bdi', label: 'BDI' },
];

function report(overrides: Partial<ApiBudgetReport> = {}): ApiBudgetReport {
  return {
    id: 1,
    budget_id: 10,
    format: 'XLSX',
    sections: ['summary', 'spreadsheet', 'compositions'],
    status: 'DONE',
    status_label: 'Pronto',
    progress: '',
    messages: [],
    filename: 'relatorio.xlsx',
    size: 2048,
    composition_count: 12,
    created_by_user_id: 7,
    created_at: '2026-12-19T10:00:00Z',
    started_at: '2026-12-19T10:00:01Z',
    finished_at: '2026-12-19T10:00:30Z',
    ...overrides,
  };
}

describe('BudgetReportsPageComponent', () => {
  let fixture: ComponentFixture<BudgetReportsPageComponent>;
  let component: BudgetReportsPageComponent;
  let http: HttpTestingController;

  function setUp(reports: ApiBudgetReport[] = []): void {
    TestBed.configureTestingModule({
      imports: [BudgetReportsPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ budgetId: '10' }) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetReportsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const data: ApiBudgetReports = { budget_id: 10, sections: SECTIONS, reports };
    http.expectOne((req) => req.url === url('listar-relatorios-orcamento')).flush(data);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('lista as abas opcionais todas marcadas e os relatórios', () => {
    setUp([report()]);
    const el: HTMLElement = fixture.nativeElement;
    expect(component.optionalSections().map((section) => section.code)).toEqual(['compositions', 'bdi']);
    expect(component.fixedLabels()).toBe('Resumo e Orçamento');
    expect((el.querySelector('[data-testid="section-bdi"]') as HTMLInputElement).checked).toBeTrue();
    const row = el.querySelector('[data-testid="report-1"]')!.textContent!;
    expect(row).toContain('Pronto');
    expect(row).toContain('Composições (principais e auxiliares)');
    expect(row).toContain('2 KB');
  });

  it('"Marcar todas" marca e desmarca as abas; com só algumas, fica indeterminado', () => {
    setUp([report()]);
    const el: HTMLElement = fixture.nativeElement;
    const all = (): HTMLInputElement => el.querySelector('[data-testid="report-select-all"]') as HTMLInputElement;
    expect(all().checked).toBeTrue();

    all().click();
    fixture.detectChanges();
    expect(component.selected().size).toBe(0);
    expect(all().checked).toBeFalse();
    expect(all().indeterminate).toBeFalse();

    component.toggle('bdi');
    fixture.detectChanges();
    expect(all().indeterminate).toBeTrue();

    all().click();
    fixture.detectChanges();
    expect(component.selected().size).toBe(2);
    expect(all().checked).toBeTrue();
    const create = el.querySelector('[data-testid="create-report"]') as HTMLButtonElement;
    expect(create.getAttribute('title')).toBe('Novo relatório');
    expect(create.querySelector('app-icon')).not.toBeNull();
  });

  it('gera com as fixas e as marcadas e acompanha até ficar pronto', fakeAsync(() => {
    setUp();
    component.toggle('bdi');
    component.create();
    const post = http.expectOne(url('criar-relatorio-orcamento'));
    expect(post.request.body).toEqual({ budget_id: 10, sections: ['summary', 'spreadsheet', 'compositions'] });
    post.flush(report({ status: 'RUNNING', status_label: 'Gerando', progress: 'Composições: 3 de 9' }));
    fixture.detectChanges();
    expect(component.running()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Composições: 3 de 9');

    tick(POLL_MS);
    http
      .expectOne((req) => req.url === url('consultar-relatorio') && req.params.get('report_id') === '1')
      .flush(report());
    fixture.detectChanges();
    expect(component.running()).toBeFalse();
    tick(POLL_MS);
    http.expectNone(url('consultar-relatorio'));
  }));

  it('mostra o erro de quem já está gerando', () => {
    setUp();
    component.create();
    http
      .expectOne(url('criar-relatorio-orcamento'))
      .flush({ detail: 'Já há um relatório sendo gerado para este orçamento.' }, { status: 409, statusText: 'Conflict' });
    http.expectOne((req) => req.url === url('listar-relatorios-orcamento')).flush({
      budget_id: 10, sections: SECTIONS, reports: [],
    });
    expect(component.error()).toContain('Já há um relatório');
  });

  it('baixa o arquivo', () => {
    setUp([report()]);
    const save = spyOn(component, 'save');
    component.download(report());
    http
      .expectOne((req) => req.url === url('baixar-relatorio') && req.params.get('report_id') === '1')
      .flush({ filename: 'relatorio.xlsx', content_type: 'application/x', size: 3, content_base64: btoa('abc') });
    expect(save).toHaveBeenCalledWith(jasmine.objectContaining({ filename: 'relatorio.xlsx' }));
  });

  it('exclui depois de confirmar', () => {
    setUp([report()]);
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    component.remove(report());
    http
      .expectOne((req) => req.url === url('excluir-relatorio') && req.params.get('report_id') === '1')
      .flush(null);
    expect(component.reports()).toEqual([]);
  });
});

describe('relatórios: utilitários', () => {
  it('formata o tamanho', () => {
    expect(formatSize(0)).toBe('');
    expect(formatSize(500)).toBe('1 KB');
    expect(formatSize(3 * 1024 * 1024 + 200000)).toBe('3,2 MB');
  });

  it('converte o base64 em Blob', async () => {
    const blob = fileBlob({ filename: 'a', content_type: 'text/plain', size: 3, content_base64: btoa('abc') });
    expect(blob.type).toBe('text/plain');
    expect(await blob.text()).toBe('abc');
  });
});
