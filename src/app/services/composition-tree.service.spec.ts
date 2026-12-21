import { TestBed } from '@angular/core/testing';

import { CompositionTreeService, childSegments } from './composition-tree.service';
import { CompositionCatalogItem } from '../models/budget.model';
import { CompositionReferenceLineResponse } from '../core/integrations/composition/composition.models';

describe('CompositionTreeService', () => {
  let service: CompositionTreeService;

  const root: CompositionCatalogItem = {
    code: '1000',
    description: 'Raiz',
    referenceDate: '2023-07-01',
    referenceBaseDate: '2023-07-01',
    factor: 1,
    unitCost: '',
    totalCost: '',
    auxiliaryCompositions: [],
    fixedTimeCompositions: [],
    inputs: [],
  };

  const reference = (code: string, group = 'AX') =>
    ({
      group,
      code,
      description: 'Composição ' + code,
      unit: 'm³',
      quantity: '1',
      child_unit_cost: '2',
      line_cost: '2',
    }) as CompositionReferenceLineResponse;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CompositionTreeService);
  });

  it('monta a árvore e acha o nó pelo caminho de códigos', () => {
    let tree = service.buildTreeFromReferences(root, [
      reference('2000'),
      reference('3000', 'TF'),
    ]);
    tree = service.replaceChildrenAt(tree, ['2000'], [reference('3000')]);

    expect(tree.children.map((node) => node.referenceType)).toEqual([
      'AUXILIARY',
      'FIXED_TIME',
    ]);
    expect(service.findByPath(tree, [])).toBe(tree);
    const nested = service.findByPath(tree, ['2000', '3000']);
    expect(nested?.level).toBe(2);
    expect(nested?.composition.description).toBe('Composição 3000');
    // A mesma composição em outro ramo é outro nó.
    expect(service.findByPath(tree, ['3000'])?.level).toBe(1);
    expect(service.findByPath(tree, ['9999'])).toBeNull();
  });

  it('troca os filhos sem alterar a árvore anterior', () => {
    const tree = service.buildTreeFromReferences(root, [reference('2000')]);
    const updated = service.replaceChildrenAt(tree, ['2000'], [reference('4000')]);

    expect(tree.children[0].children).toEqual([]);
    expect(updated.children[0].children.length).toBe(1);
  });

  it('distingue a mesma composição repetida entre irmãs (código~2)', () => {
    let tree = service.buildTreeFromReferences(root, [
      reference('5000', 'TF'),
      reference('2000'),
      reference('5000', 'TF'),
    ]);

    expect(childSegments(tree.children)).toEqual(['5000', '2000', '5000~2']);
    expect(service.findByPath(tree, ['5000~2'])).toBe(tree.children[2]);
    expect(service.findByPath(tree, ['5000~3'])).toBeNull();

    // Expandir a segunda não mexe na primeira.
    tree = service.replaceChildrenAt(tree, ['5000~2'], [reference('6000')]);
    expect(tree.children[0].children).toEqual([]);
    expect(service.findByPath(tree, ['5000~2', '6000'])?.level).toBe(2);
  });
});
