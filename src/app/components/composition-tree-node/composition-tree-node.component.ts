import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input,
  output,
} from '@angular/core';

import { CompositionTreeNode } from '../../models/composition-tree.model';
import { childSegments } from '../../services/composition-tree.service';

/** Caminho do filho: o do pai mais o trecho do filho, separados por ponto. */
export function childPath(parentPath: string, segment: string): string {
  return parentPath ? `${parentPath}.${segment}` : segment;
}

@Component({
  selector: 'app-composition-tree-node',
  // Recursivo: cada nó desenha os filhos com este mesmo componente.
  imports: [forwardRef(() => CompositionTreeNodeComponent)],
  templateUrl: './composition-tree-node.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './composition-tree-node.component.scss',
})
export class CompositionTreeNodeComponent {
  readonly node = input.required<CompositionTreeNode>();

  /** Caminho deste nó ('' na raiz). */
  readonly path = input('');

  readonly selectedPath = input('');

  readonly pathSelected = output<string>();

  readonly selected = computed(() => this.path() === this.selectedPath());

  readonly kind = computed(() => {
    switch (this.node().referenceType) {
      case 'AUXILIARY':
        return 'Auxiliar';
      case 'FIXED_TIME':
        return 'Tempo fixo';
      default:
        return 'Principal';
    }
  });

  /** Trecho do caminho de cada filho (código, ou código~2 se repetido). */
  readonly segments = computed(() => childSegments(this.node().children));

  readonly childPath = childPath;
}
