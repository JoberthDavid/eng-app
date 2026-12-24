import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import {
  OccurrenceSupplier,
  OccurrenceSupplierInput,
} from '../../../../../models/occurrence.models';
import { OccurrenceService } from '../../../../../services/occurrence.service';
import { ConfirmDialogService } from '../../../../../core/dialog/confirm-dialog.service';
import { apiErrorMessage } from '../../../../../core/api/api-error';
import { refreshView } from '../../../../../core/view/refresh-view';
import { IconComponent } from '../../../../../components/icon/icon.component';

/**
 * Fornecedores de materiais (UC15): lista, cadastro, edição e
 * desativação. Quem desativa não apaga: as cotações antigas continuam
 * apontando para o fornecedor.
 */
@Component({
  selector: 'app-occurrence-suppliers-panel',
  imports: [IconComponent, ReactiveFormsModule],
  templateUrl: './occurrence-suppliers-panel.component.html',
  styleUrl: './occurrence-suppliers-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OccurrenceSuppliersPanelComponent {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly service = inject(OccurrenceService);
  private readonly dialog = inject(ConfirmDialogService);

  @Input()
  suppliers: OccurrenceSupplier[] = [];

  @Input()
  canCreate = false;

  @Input()
  canEdit = false;

  @Input()
  canDeactivate = false;

  /** Algum fornecedor foi criado, alterado ou desativado. */
  @Output()
  changed = new EventEmitter<OccurrenceSupplier>();

  /** Fornecedor em edição; null com o formulário aberto = novo. */
  editing: OccurrenceSupplier | null = null;

  formOpen = false;

  saving = false;

  error = '';

  notice = '';

  readonly form = new FormGroup({
    legal_name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    trade_name: new FormControl('', { nonNullable: true }),
    cnpj: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^[\d./-]{0,18}$/)] }),
    phone: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
    legal_representative: new FormControl('', { nonNullable: true }),
    representative_email: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
    representative_phone: new FormControl('', { nonNullable: true }),
  });

  get sortedSuppliers(): OccurrenceSupplier[] {
    return [...this.suppliers].sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        displayName(a).localeCompare(displayName(b), 'pt-BR'),
    );
  }

  displayName(supplier: OccurrenceSupplier): string {
    return displayName(supplier);
  }

  openNew(): void {
    this.editing = null;
    this.form.reset();
    this.openForm();
  }

  edit(supplier: OccurrenceSupplier): void {
    this.editing = supplier;
    this.form.reset({
      legal_name: supplier.legal_name,
      trade_name: supplier.trade_name ?? '',
      cnpj: supplier.cnpj ?? '',
      phone: supplier.phone ?? '',
      email: supplier.email ?? '',
      legal_representative: supplier.legal_representative ?? '',
      representative_email: supplier.representative_email ?? '',
      representative_phone: supplier.representative_phone ?? '',
    });
    this.openForm();
  }

  cancel(): void {
    this.formOpen = false;
    this.editing = null;
    this.error = '';
  }

  submit(): void {
    if (this.form.invalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const cnpj = value.cnpj.trim();
    const input: OccurrenceSupplierInput = {
      legal_name: value.legal_name.trim(),
      trade_name: value.trade_name.trim(),
      cnpj: cnpj || null,
      phone: value.phone.trim(),
      email: value.email.trim(),
      legal_representative: value.legal_representative.trim(),
      representative_email: value.representative_email.trim(),
      representative_phone: value.representative_phone.trim(),
    };
    const editing = this.editing;
    const request = editing
      ? this.service.updateSupplier(editing.id, input)
      : this.service.createSupplier(input);

    this.saving = true;
    this.error = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (supplier) => {
        this.saving = false;
        this.formOpen = false;
        this.editing = null;
        this.notice = editing
          ? `Fornecedor ${displayName(supplier)} alterado.`
          : `Fornecedor ${displayName(supplier)} cadastrado.`;
        this.changed.emit(supplier);
      },
      error: (error: unknown) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  deactivate(supplier: OccurrenceSupplier): void {
    this.dialog.confirmThen(
      `Desativar ${displayName(supplier)}? Os locais dele saem das novas cotações; as antigas ficam como estão.`,
      () => {
        this.error = '';
        this.service
          .deactivateSupplier(supplier.id)
          .pipe(refreshView(this.cdr))
          .subscribe({
            next: () => {
              this.notice = `Fornecedor ${displayName(supplier)} desativado.`;
              this.changed.emit({ ...supplier, active: false });
            },
            error: (error: unknown) => {
              this.error = apiErrorMessage(error);
            },
          });
      },
      { confirmLabel: 'Desativar', view: this.cdr },
    );
  }

  private openForm(): void {
    this.formOpen = true;
    this.error = '';
    this.notice = '';
  }
}

function displayName(supplier: OccurrenceSupplier): string {
  return supplier.trade_name || supplier.legal_name;
}
