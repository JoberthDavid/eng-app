import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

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


  it('deve gerar slug automaticamente a partir do nome do BDI', () => {

    component.novoBdi();

    component.onBdiNameChange('BDI 26,7% ON');

    expect(component.selectedBdi?.name).toBe('BDI 26,7% ON');

    expect(component.selectedBdi?.slug).toBe('bdi-26-7-on');

  });


  it('deve remover acentos e caracteres especiais do slug', () => {

    component.novoBdi();

    component.onBdiNameChange('BDI – Obras Rodoviárias');

    expect(component.selectedBdi?.slug)
      .toBe('bdi-obras-rodoviarias');

  });


  it('deve atualizar o slug quando o nome do BDI for alterado', () => {

    component.novoBdi();

    component.onBdiNameChange('BDI Padrão');

    expect(component.selectedBdi?.slug).toBe('bdi-padrao');

    component.onBdiNameChange('BDI Especial');

    expect(component.selectedBdi?.slug).toBe('bdi-especial');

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
      component.onBdiNameChange('BDI novo');
      component.selectedBdi!.method = { id: 1, method: 'SICRO' };
      component.saveNewBdi();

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
