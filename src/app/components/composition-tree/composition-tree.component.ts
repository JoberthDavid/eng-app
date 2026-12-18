import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { CompositionTreeNode } from '../../models/composition-tree.model';

import { CompositionTreeNodeComponent } from '../composition-tree-node/composition-tree-node.component';

/**
 * Estrutura da composição: a principal e as auxiliares e de tempo fixo,
 * em qualquer nível. Cada nó é identificado pelo caminho de códigos
 * desde a raiz ('' é a raiz; '0307731.4011209' um neto).
 */
@Component({
  selector: 'app-composition-tree',
  imports: [CompositionTreeNodeComponent],
  templateUrl: './composition-tree.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './composition-tree.component.scss',
})
export class CompositionTreeComponent {
  readonly root = input<CompositionTreeNode | null>(null);

  readonly selectedPath = input('');

  readonly pathSelected = output<string>();
}
