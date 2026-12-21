import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { BdiPageComponent } from './bdi-page.component';
import { BdiService } from '../../../services/bdi.service';
import { AuthService } from '../../../core/auth/auth.service';

describe('BdiPageComponent', () => {
  let component: BdiPageComponent;
  let fixture: ComponentFixture<BdiPageComponent>;

  const BDI = {
    id: 3,
    name: 'BDI padrão',
    slug: 'bdi-padrao',
    method: { id: 1, method: 'SICRO' },
    observation: '',
    quotas: []
  };

  const bdiServiceMock = {
    createBdi: jasmine.createSpy('createBdi'),
    updateBdi: jasmine.createSpy('updateBdi'),
    createBdiMethod: jasmine.createSpy('createBdiMethod'),
    getBdis: jasmine.createSpy('getBdis').and.returnValue(of([])),
    getBdi: jasmine.createSpy('getBdi'),
    getBdiMethods: jasmine.createSpy('getBdiMethods').and.returnValue(of([])),
    calculateBdi: jasmine.createSpy('calculateBdi'),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BdiPageComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { allows: () => true } },
        {
          provide: BdiService,
          useValue: bdiServiceMock,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BdiPageComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });


  it('gera o identificador com o valor do BDI e o método', () => {

    component.novoBdi();

    component.onMethodChange({ id: 1, method: 'SICRO' });

    expect(component.selectedBdi?.slug).toBe('bdi-0-00-sicro');

    component.bdiOverCd = 34.7;
    component.onMethodChange({ id: 2, method: 'Método Rodoviário' });

    expect(component.selectedBdi?.slug).toBe('bdi-34-70-metodo-rodoviario');

    // O identificador também é o nome enviado ao backend.
    expect(component.selectedBdi?.name).toBe('bdi-34-70-metodo-rodoviario');

  });


  it('deixa o identificador vazio enquanto não houver método', () => {

    component.novoBdi();
    component.calculate();

    expect(component.selectedBdi?.slug).toBe('');

  });


  it('não altera o identificador de um BDI em consulta', () => {

    component.selectedBdi = structuredClone(BDI);
    component.calculate();

    expect(component.selectedBdi.slug).toBe('bdi-padrao');

  });


  describe('cálculo pelo budget-engine', () => {

    const ROWS = [
      { id: 1, group: 'A', description: 'ADMINISTRAÇÃO CENTRAL', variable: 'AC', base: 'CD' as const, parameter: 3, pvPercent: 0, cdPercent: 0 },
      { id: 2, group: 'D', description: 'LUCRO', variable: 'L', base: 'CD' as const, parameter: 8, pvPercent: 0, cdPercent: 0 }
    ];

    const RESULT = {
      pv_over_cd: '1.110000',
      bdi_over_cd: '11.0000',
      bdi_over_pv: '9.9099',
      quotas: [
        { id: 1, group: 'A', description: 'ADMINISTRAÇÃO CENTRAL', parameter: '3', pv_percent: '2.7027', cd_percent: '3.0000' },
        { id: 2, group: 'D', description: 'LUCRO', parameter: '8', pv_percent: '7.2072', cd_percent: '8.0000' }
      ],
      groups: [],
      total_pv_percent: '9.9099',
      total_cd_percent: '11.0000'
    };

    beforeEach(() => {
      bdiServiceMock.calculateBdi.calls.reset();
      component.selectedBdi = structuredClone(BDI);
      component.rows = structuredClone(ROWS);
    });

    it('envia as parcelas e mostra o resultado do backend', fakeAsync(() => {
      bdiServiceMock.calculateBdi.and.returnValue(of(RESULT));

      component.calculate();
      component.calculate();
      tick(250);

      // Digitações seguidas viram um só pedido.
      expect(bdiServiceMock.calculateBdi).toHaveBeenCalledTimes(1);
      expect(bdiServiceMock.calculateBdi).toHaveBeenCalledWith([
        { id: 1, group: 'A', description: 'ADMINISTRAÇÃO CENTRAL', percentage: '3' },
        { id: 2, group: 'D', description: 'LUCRO', percentage: '8' }
      ]);
      expect(component.bdiOverCd).toBe(11);
      expect(component.pvOverCd).toBe(1.11);
      expect(component.rows[1].pvPercent).toBeCloseTo(7.2072, 4);
      expect(
        component.rows.reduce((total, row) => total + row.cdPercent, 0),
      ).toBeCloseTo(11, 4);
    }));

    it('mostra o erro do cálculo', fakeAsync(() => {
      bdiServiceMock.calculateBdi.and.returnValue(
        throwError(() => ({ status: 400, error: { detail: 'As parcelas do BDI somam 100 % ou mais.' } }))
      );

      component.calculate();
      tick(250);
      fixture.detectChanges();

      expect(component.calculationError).toContain('100 %');
    }));

    it('não chama o backend sem parcelas', fakeAsync(() => {
      component.rows = [];

      component.calculate();
      tick(250);

      expect(bdiServiceMock.calculateBdi).not.toHaveBeenCalled();
      expect(component.bdiOverCd).toBe(0);
    }));
  });


  describe('cadastro de método', () => {

    beforeEach(() => {
      component.novoBdi();
      component.bdiMethods = [{ id: 1, method: 'SICRO' }];
    });

    it('cadastra o método e o seleciona no combobox', () => {
      bdiServiceMock.createBdiMethod.and.returnValue(
        of({ id: 9, method: 'SINAPI' })
      );

      component.startNewMethod();
      component.newMethodName = '  SINAPI ';
      component.saveNewMethod();

      expect(bdiServiceMock.createBdiMethod).toHaveBeenCalledWith('SINAPI');
      expect(component.bdiMethods.map(m => m.id)).toEqual([1, 9]);
      expect(component.selectedBdi?.method).toEqual({ id: 9, method: 'SINAPI' });
      expect(component.selectedBdi?.slug).toBe('bdi-0-00-sinapi');
      expect(component.isAddingMethod).toBeFalse();
    });

    it('reaproveita método já existente sem chamar a API', () => {
      bdiServiceMock.createBdiMethod.calls.reset();

      component.startNewMethod();
      component.newMethodName = 'sicro';
      component.saveNewMethod();

      expect(bdiServiceMock.createBdiMethod).not.toHaveBeenCalled();
      expect(component.selectedBdi?.method.id).toBe(1);
    });

    it('mostra o erro da API ao cadastrar o método', () => {
      bdiServiceMock.createBdiMethod.and.returnValue(
        throwError(() => ({
          error: {
            message: 'A requisição contém dados inválidos.',
            details: { method: ['Já existe um método de BDI com este nome.'] }
          }
        }))
      );

      component.startNewMethod();
      component.newMethodName = 'SINAPI';
      component.saveNewMethod();

      expect(component.methodError).toContain('Já existe um método');
      expect(component.isAddingMethod).toBeTrue();
    });

  });


  describe('vindo de um orçamento', () => {

    let router: Router;

    beforeEach(() => {
      router = TestBed.inject(Router);
      spyOn(router, 'navigate').and.resolveTo(true);
      component.returnBudgetId = '10';
    });

    it('volta ao orçamento com o BDI criado para vinculá-lo', () => {
      bdiServiceMock.createBdi.and.returnValue(of({ ...BDI, id: 7 }));

      component.novoBdi();
      component.onMethodChange({ id: 1, method: 'SICRO' });
      component.saveNewBdi();

      expect(bdiServiceMock.createBdi).toHaveBeenCalledWith(
        jasmine.objectContaining({
          name: 'bdi-0-00-sicro',
          slug: 'bdi-0-00-sicro',
          method_id: 1
        })
      );

      expect(router.navigate).toHaveBeenCalledWith(
        ['/orcamentos', '10', 'bdi'],
        { queryParams: { bdi: 7 } }
      );
    });

    it('volta ao orçamento após salvar alterações', () => {
      bdiServiceMock.updateBdi.and.returnValue(of(BDI));

      component.selectedBdi = structuredClone(BDI);
      component.updateBdi();

      expect(router.navigate).toHaveBeenCalledWith(['/orcamentos', '10', 'bdi'], {});
    });

    it('volta ao orçamento ao cancelar', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/orcamentos', '10', 'bdi'], {});
    });

  });

});
