import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { CompositionPageComponent } from './composition-page.component';
import { ProjectService } from '../../../services/project.service';
import { CompositionService } from '../../../core/integrations/composition/composition.service';
import { CompositionTreeService } from '../../../services/composition-tree.service';
import { CompositionNavigationService } from '../../../services/composition-navigation.service';
import { CompositionCatalogService } from '../../../services/composition-catalog.service';
import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { ApiCompositionTransport } from '../../../core/integrations/budget/budget-api.models';
import { CompositionCalculationDetailResponse } from '../../../core/integrations/composition/composition.models';

describe('CompositionPageComponent', () => {
  let component: CompositionPageComponent;
  let fixture: ComponentFixture<CompositionPageComponent>;

  const projectServiceMock = {
    loadBudget: jasmine.createSpy('loadBudget'),
    getBudgetById: jasmine.createSpy('getBudgetById').and.returnValue(null),
    getById: jasmine.createSpy('getById').and.returnValue(null),
    getCompositionByBudget: jasmine.createSpy('getCompositionByBudget').and.returnValue(null)
  };

  const compositionServiceMock = {
    calculateDetail: jasmine.createSpy('calculateDetail').and.returnValue(of(null))
  };

  const compositionTreeServiceMock = {
    buildTreeFromReferences: jasmine.createSpy('buildTreeFromReferences').and.returnValue(null)
  };

  const compositionNavigationServiceMock = {
    selectedNode: () => null,
    setActiveTree: jasmine.createSpy('setActiveTree'),
    clear: jasmine.createSpy('clear')
  };

  const compositionCatalogServiceMock = {
    getCompositionByCode: jasmine
      .createSpy('getCompositionByCode')
      .and.returnValue(of(null))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CompositionPageComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: {
                get: () => null
              }
            }
          }
        },
        {
          provide: ProjectService,
          useValue: projectServiceMock
        },
        {
          provide: CompositionService,
          useValue: compositionServiceMock
        },
        {
          provide: CompositionTreeService,
          useValue: compositionTreeServiceMock
        },
        {
          provide: CompositionNavigationService,
          useValue: compositionNavigationServiceMock
        },
        {
          provide: CompositionCatalogService,
          useValue: compositionCatalogServiceMock
        },
        {
          provide: BudgetApiService,
          useValue: { getCompositionTransport: jasmine.createSpy('getCompositionTransport') }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CompositionPageComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  it('soma o transporte ao custo unitário no modo EMBEDDED', () => {
    const transport: ApiCompositionTransport = {
      mode: 'EMBEDDED',
      service: { id: 7, code: '001', description: 'Tapa buraco' },
      composition_id: '4915757',
      reference_base_date: '2017-01-01',
      lines: [
        {
          item_code: 'M0082', item_description: 'Areia', item_unit: 'm³', via: 'PV',
          factor: '1.5', km: '30.000', transport_code: '5914374', transport_description: 'Transporte PV',
          transport_unit: 'tkm', transport_unit_cost: '1.00', cost: '45.0000', has_route: true
        },
        {
          item_code: 'M0083', item_description: 'Brita', item_unit: 'm³', via: 'PV',
          factor: '0.5', km: '0', transport_code: '5914374', transport_description: 'Transporte PV',
          transport_unit: 'tkm', transport_unit_cost: null, cost: null, has_route: false
        }
      ],
      transport_unit_cost: '45.0000',
      issues: []
    };
    component.calculation = { unit_cost: '255.10' } as CompositionCalculationDetailResponse;
    component.transport = transport;

    expect(component.unitCostWithTransport).toBeCloseTo(300.1, 4);
    expect(component.hasLinesWithoutRoute).toBeTrue();

    component.transport = { ...transport, mode: 'SERVICES' };
    expect(component.unitCostWithTransport).toBeNull();
  });
});
