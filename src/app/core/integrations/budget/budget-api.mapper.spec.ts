import { ApiBudgetService } from './budget-api.models';
import { toService } from './budget-api.mapper';


describe('toService: composições de transporte importadas (UC10)', () => {
  const composition = (id: number, code: string, factor: string, parent: number | null = null) => ({
    id, label: id, composition_id: code, unit: 't·km', reference_base_date: '2023-07-01', factor,
    budget_bdi_id: null, transport_parent_id: parent
  });

  const service: ApiBudgetService = {
    id: 7, label: 1, code: 'S1', description: 'Concreto', unit: 'm³', quantity: '100',
    compositions: [
      composition(1, 'C1', '1'),
      composition(2, 'C2', '1'),
      composition(3, '5914359', '3', 1),
      composition(4, '5914374', '45', 1),
      composition(5, '5914374', '12', 2)
    ]
  } as ApiBudgetService;

  it('põe cada transporte logo depois da composição principal, com o código dela', () => {
    const items = toService(service).compositions;

    expect(items.map(item => item.id)).toEqual(['1', '3', '4', '2', '5']);
    expect(items[1].transportParentCode).toBe('C1');
    expect(items[4].transportParentCode).toBe('C2');
    // Quantidade = quantidade do serviço × fator = momento (t·km).
    expect(items[2].quantity).toBe(4500);
    expect(items[0].transportParentId).toBeNull();
    expect(items[0].unit).toBe('t·km');
  });
});
