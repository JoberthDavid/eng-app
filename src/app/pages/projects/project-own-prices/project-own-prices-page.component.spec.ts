import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ProjectOwnPricesPageComponent } from './project-own-prices-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { ApiOwnItemWithPrice } from '../../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const BRITA: ApiOwnItemWithPrice = {
  id: 1, kind: 'MA', kind_label: 'Material', code: 'PM-0001', description: 'Brita reciclada', unit: 'm³',
  unit_mass: null, active: true, team_id: null, owner_user_id: 7, in_use: true, updated_at: '2026-12-18',
  price: {
    price_date: '2024-05-10', adjustment_index_id: null, value: '110.0000', productive_value: null,
    unproductive_value: null, source: 'Nota fiscal 123', updated_at: '2026-12-18',
  },
};
const ROLLER: ApiOwnItemWithPrice = {
  ...BRITA, id: 2, kind: 'EQ', kind_label: 'Equipamento', code: 'PE-0001', description: 'Rolo', unit: 'h', price: null,
};

describe('ProjectOwnPricesPageComponent', () => {
  let fixture: ComponentFixture<ProjectOwnPricesPageComponent>;
  let component: ProjectOwnPricesPageComponent;
  let http: HttpTestingController;

  const editor = ['budget-engine/listar-precos-itens-proprios', 'budget-engine/gravar-preco-item-proprio'];
  const query = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement | null;

  function setUp(permissions: string[]): void {
    TestBed.configureTestingModule({
      imports: [ProjectOwnPricesPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }) } } },
      ],
    });
    TestBed.inject(AuthService).user.set({ id: '7', email: 'u@example.com', is_active: true, permissions });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectOwnPricesPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne((req) => req.url.includes('listar-indices-reajustamento')).flush({
      results: [{ id: 6, name: 'IGP-DI', base_date: '1994-08-01', discontinued_after: null },
                { id: 7, name: 'INCC', base_date: '1994-08-01', discontinued_after: null }],
    });
    const request = http.expectOne((req) => req.url === url('listar-precos-itens-proprios'));
    expect(request.request.params.get('project_id')).toBe('5');
    request.flush({ project_id: 5, team_id: null, items: [BRITA, ROLLER] });
    fixture.detectChanges();
  }

  afterEach(() => http?.verify());

  it('lista o preço, a data, a série e quem está sem preço', () => {
    setUp(editor);
    const brita = query('[data-testid="own-price-PM-0001"]')!.textContent!;
    expect(brita).toContain('110,00');
    expect(brita).toContain('10/05/2024');
    expect(brita).toContain('IGP-DI (padrão)');
    expect(brita).toContain('Nota fiscal 123');
    expect(query('[data-testid="own-price-PE-0001"]')!.textContent).toContain('Sem preço neste projeto');
    expect(fixture.nativeElement.textContent).toContain('1 com preço');
  });

  it('informa o preço do equipamento (produtivo e improdutivo) com a série escolhida', () => {
    setUp(editor);
    component.edit(ROLLER);
    expect(component.draftValid(ROLLER)).toBeFalse();
    component.draft = { ...component.draft, price_date: '2023-07-01', index: '7', productive: '200,5', unproductive: '60', source: 'Locadora' };
    expect(component.draftValid(ROLLER)).toBeTrue();
    component.save(ROLLER);
    const request = http.expectOne((req) => req.url === url('gravar-preco-item-proprio'));
    expect(request.request.params.get('project_id')).toBe('5');
    expect(request.request.params.get('own_item_id')).toBe('2');
    expect(request.request.body).toEqual({
      price_date: '2023-07-01', adjustment_index_id: 7, source: 'Locadora',
      productive_value: '200.5', unproductive_value: '60',
    });
    request.flush({ ...ROLLER, price: { ...BRITA.price!, value: null, productive_value: '200.5000', unproductive_value: '60.0000' } });
    fixture.detectChanges();
    expect(query('[data-testid="own-price-PE-0001"]')!.textContent).toContain('improdutivo');
    expect(query('[data-testid="own-prices-message"]')!.textContent).toContain('PE-0001');
  });

  it('material manda só o valor', () => {
    setUp(editor);
    component.edit(BRITA);
    expect(component.draft.value).toBe('110');
    component.draft.value = '115,25';
    component.save(BRITA);
    const body = http.expectOne((req) => req.url === url('gravar-preco-item-proprio')).request.body;
    expect(body.value).toBe('115.25');
    expect(body.adjustment_index_id).toBeNull();
    expect('productive_value' in body).toBeFalse();
  });

  it('tira o preço depois de confirmar', fakeAsync(() => {
    setUp(editor);
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    component.removePrice(BRITA);
    tick();
    http.expectOne((req) => req.url === url('excluir-preco-item-proprio')).flush(null);
    expect(component.items()[0].price).toBeNull();
  }));

  it('o Revisor só consulta', () => {
    setUp(['budget-engine/listar-precos-itens-proprios']);
    expect(query('[data-testid="price-edit-PM-0001"]')).toBeNull();
  });
});
