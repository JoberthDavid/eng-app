import { servicesInBudgetOrder } from './budget-nav.component';
import { Budget, ServiceItem } from '../../../models/budget.model';

const service = (id: string, groupId: string | null): ServiceItem =>
  ({ id, code: id, description: id, unit: 'un', quantity: 1, groupId, compositions: [] }) as unknown as ServiceItem;

describe('servicesInBudgetOrder', () => {
  it('segue a ordem dos grupos, com os sem grupo por último', () => {
    const budget = {
      services: [
        service('solto', null),
        service('b1', 'B'),
        service('a1', 'A'),
        service('fantasma', 'X'),
        service('b2', 'B'),
        service('a2', 'A'),
      ],
      serviceGroups: [
        { id: 'A', code: '1', description: 'Conservação' },
        { id: 'B', code: '2', description: 'Administração' },
      ],
    } as unknown as Budget;

    expect(servicesInBudgetOrder(budget).map((item) => item.id)).toEqual([
      'a1', 'a2', 'b1', 'b2', 'solto', 'fantasma',
    ]);
  });

  it('sem grupos, mantém a ordem do budget-engine', () => {
    const budget = { services: [service('s2', null), service('s1', null)] } as unknown as Budget;
    expect(servicesInBudgetOrder(budget).map((item) => item.id)).toEqual(['s2', 's1']);
  });
});
