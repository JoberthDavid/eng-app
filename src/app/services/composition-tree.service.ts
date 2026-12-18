import { Injectable } from '@angular/core';

import {
  CompositionCatalogItem
} from '../models/budget.model';

import {
  CompositionTreeNode
} from '../models/composition-tree.model';

import {
  CompositionReferenceLineResponse
} from '../core/integrations/composition/composition.models';
import { formatMoney } from '../core/format/format';

/**
 * Trecho do caminho de cada filho: o código, e o código seguido de ~2,
 * ~3... quando o mesmo código se repete entre irmãos (duas linhas de tempo
 * fixo com a mesma composição, por exemplo).
 */
export function childSegments(
  children: readonly CompositionTreeNode[]
): string[] {
  const seen = new Map<string, number>();

  return children.map(child => {
    const code = child.composition.code;
    const count = (seen.get(code) ?? 0) + 1;
    seen.set(code, count);
    return count === 1 ? code : `${code}~${count}`;
  });
}

/** Filho do nó pelo trecho do caminho; null se não houver. */
export function childBySegment(
  node: CompositionTreeNode,
  segment: string
): CompositionTreeNode | null {
  const index = childSegments(node.children).indexOf(segment);
  return index >= 0 ? node.children[index] : null;
}

@Injectable({
  providedIn: 'root'
})
export class CompositionTreeService {

  /**
   * Nó pelo caminho de códigos a partir da raiz ([] é a raiz). O caminho
   * distingue a mesma composição auxiliar usada em dois ramos, e as
   * repetidas entre irmãos (childSegments).
   */
  findByPath(
    root: CompositionTreeNode,
    path: readonly string[]
  ): CompositionTreeNode | null {
    let node: CompositionTreeNode | undefined = root;

    for (const segment of path) {
      const child = childBySegment(node, segment);

      if (!child) {
        return null;
      }

      node = child;
    }

    return node;
  }

  private formatUnitCost(
    value: number
  ): string {
    return formatMoney(value);
  }

  buildTreeFromReferences(
    rootComposition: CompositionCatalogItem,
    references: Array<{
      group: string;
      code: string;
      description: string;
      unit: string;
      quantity: string;
      child_unit_cost: string;
      line_cost: string;
    }>
  ): CompositionTreeNode {

    const children: CompositionTreeNode[] =
      references.map(reference => {

        const childComposition: CompositionCatalogItem = {
          code: reference.code,
          description: reference.description,
          referenceDate: rootComposition.referenceDate,
          referenceBaseDate: rootComposition.referenceBaseDate,
          factor: 1,
          unitCost: this.formatUnitCost(
            Number(reference.child_unit_cost)
          ),
          totalCost: this.formatUnitCost(
            Number(reference.line_cost)
          ),
          auxiliaryCompositions: [],
          fixedTimeCompositions: [],
          inputs: []
        };

        return {
          composition: childComposition,
          reference: {
            code: reference.code,
            description: reference.description,
            unit: reference.unit,
            quantity: Number(reference.quantity)
          },
          referenceType:
            reference.group === 'AX'
              ? 'AUXILIARY'
              : 'FIXED_TIME',
          level: 1,
          children: []
        };
      });

    return {
      composition: rootComposition,
      reference: null,
      referenceType: 'ROOT',
      level: 0,
      children
    };
  }

  /** Nova árvore com os filhos do nó do caminho trocados (imutável). */
  replaceChildrenAt(
    root: CompositionTreeNode,
    path: readonly string[],
    references: CompositionReferenceLineResponse[]
  ): CompositionTreeNode {
    const update = (
      node: CompositionTreeNode,
      depth: number
    ): CompositionTreeNode => {
      if (depth === path.length) {
        return {
          ...node,
          children: this.buildTreeFromReferences(
            node.composition,
            references
          ).children.map(child => ({ ...child, level: node.level + 1 }))
        };
      }

      const segments = childSegments(node.children);

      return {
        ...node,
        children: node.children.map((child, index) =>
          segments[index] === path[depth]
            ? update(child, depth + 1)
            : child
        )
      };
    };

    return update(root, 0);
  }

}
