import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { BdiPageComponent } from './bdi-page.component';
import { BdiService } from '../../../services/bdi.service';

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
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BdiPageComponent],
      providers: [
        provideRouter([]),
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
        ['/orcamentos', '10'],
        { queryParams: { bdi: 7 } }
      );
    });

    it('volta ao orçamento após salvar alterações', () => {
      bdiServiceMock.updateBdi.and.returnValue(of(BDI));

      component.selectedBdi = structuredClone(BDI);
      component.updateBdi();

      expect(router.navigate).toHaveBeenCalledWith(['/orcamentos', '10'], {});
    });

    it('volta ao orçamento ao cancelar', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/orcamentos', '10'], {});
    });

  });

});
