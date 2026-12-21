import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { of } from 'rxjs';

import { OccurrenceSuppliersPanelComponent } from './occurrence-suppliers-panel.component';
import { ConfirmDialogService } from '../../../../../core/dialog/confirm-dialog.service';
import { integrationUrl } from '../../../../../core/api/api-url';
import { OccurrenceSupplier } from '../../../../../models/occurrence.models';

const SUPPLIER: OccurrenceSupplier = {
  id: 1,
  legal_name: 'Mineração Norte Ltda',
  trade_name: 'Pedreira Norte',
  cnpj: '12.345.678/0001-90',
  phone: '(61) 3333-0000',
  email: null,
  legal_representative: null,
  representative_email: null,
  representative_phone: null,
  active: true,
  created_at: '',
  updated_at: '',
};

describe('OccurrenceSuppliersPanelComponent', () => {
  let fixture: ComponentFixture<OccurrenceSuppliersPanelComponent>;
  let component: OccurrenceSuppliersPanelComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const button = (selector: string): HTMLButtonElement =>
    fixture.nativeElement.querySelector(selector);
  const type = (selector: string, value: string): void => {
    const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  function create(canWrite: boolean): void {
    TestBed.configureTestingModule({
      imports: [OccurrenceSuppliersPanelComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OccurrenceSuppliersPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('suppliers', [
      { ...SUPPLIER, id: 2, legal_name: 'Areal Velho', trade_name: null, active: false },
      SUPPLIER,
    ]);
    fixture.componentRef.setInput('canCreate', canWrite);
    fixture.componentRef.setInput('canEdit', canWrite);
    fixture.componentRef.setInput('canDeactivate', canWrite);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('Revisor só consulta: sem botões de gravação', () => {
    create(false);
    const rows = [...fixture.nativeElement.querySelectorAll('tbody tr')].map(
      (row: HTMLElement) => row.querySelector('strong')?.textContent,
    );
    // Ativos primeiro.
    expect(rows).toEqual(['Pedreira Norte', 'Areal Velho']);
    expect(button('[data-testid="new-supplier"]')).toBeNull();
    expect(button('[data-testid="edit-supplier-1"]')).toBeNull();
  });

  it('cadastra fornecedor', () => {
    create(true);
    const changed = jasmine.createSpy('changed');
    component.changed.subscribe(changed);
    button('[data-testid="new-supplier"]').click();
    fixture.detectChanges();

    type('#supplier-legal-name', 'Areal do Rio Ltda');
    type('#supplier-cnpj', '');
    type('#supplier-email', 'contato@areal.test');
    button('form button[type="submit"]').click();

    const request = http.expectOne(integrationUrl('budget-engine', 'criar-fornecedor'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(
      jasmine.objectContaining({
        legal_name: 'Areal do Rio Ltda',
        cnpj: null,
        email: 'contato@areal.test',
      }),
    );
    request.flush({ ...SUPPLIER, id: 3, legal_name: 'Areal do Rio Ltda', trade_name: null });
    fixture.detectChanges();
    expect(text()).toContain('Fornecedor Areal do Rio Ltda cadastrado.');
    expect(changed).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('não grava e-mail inválido', () => {
    create(true);
    button('[data-testid="new-supplier"]').click();
    fixture.detectChanges();
    type('#supplier-legal-name', 'X');
    type('#supplier-email', 'sem-arroba');
    button('form button[type="submit"]').click();
    fixture.detectChanges();
    expect(text()).toContain('Confira a razão social');
    http.expectNone(integrationUrl('budget-engine', 'criar-fornecedor'));
  });

  it('edita e desativa depois de confirmar', () => {
    create(true);
    button('[data-testid="edit-supplier-1"]').click();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('#supplier-legal-name') as HTMLInputElement).value,
    ).toBe('Mineração Norte Ltda');
    type('#supplier-phone', '(61) 9999-0000');
    button('form button[type="submit"]').click();
    const update = http.expectOne(integrationUrl('budget-engine', 'atualizar-fornecedor'));
    expect(update.request.method).toBe('PATCH');
    expect(update.request.body).toEqual(
      jasmine.objectContaining({ supplier_id: 1, phone: '(61) 9999-0000' }),
    );
    update.flush(SUPPLIER);
    fixture.detectChanges();

    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    button('[data-testid="deactivate-supplier-1"]').click();
    const remove = http.expectOne(
      (r) => r.url === integrationUrl('budget-engine', 'desativar-fornecedor'),
    );
    expect(remove.request.method).toBe('DELETE');
    expect(remove.request.params.get('supplier_id')).toBe('1');
    remove.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(text()).toContain('Fornecedor Pedreira Norte desativado.');
  });
});
