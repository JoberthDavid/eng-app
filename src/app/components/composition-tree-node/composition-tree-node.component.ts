import {
  Component,
  EventEmitter,
  Input,
  Output,
  ChangeDetectionStrategy,
} from '@angular/core';

import { CompositionTreeNode } from '../../models/composition-tree.model';

@Component({
  selector: 'app-composition-tree-node',
  imports: [],
  templateUrl: './composition-tree-node.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './composition-tree-node.component.scss',
})
export class CompositionTreeNodeComponent {
  @Input({ required: true })
  node!: CompositionTreeNode;

  @Input()
  selectedCode: string | null = null;

  @Output()
  nodeSelected = new EventEmitter<CompositionTreeNode>();

  selectNode(): void {
    this.nodeSelected.emit(this.node);
  }
}
