import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import {
  OccurrenceNature,
  OccurrenceSupplier,
  OccurrenceSupplierInput,
  SupplierLocation,
} from '../../../../models/occurrence.models';
import { OccurrenceService } from '../../../../services/occurrence.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../../core/api/api-error';
import { refreshView } from '../../../../core/view/refresh-view';
import {
  LocationMaterialChoice,
  OccurrenceLocationFormComponent,
} from '../../occurrences-map/components/occurrence-location-form/occurrence-location-form.component';
import { IconComponent } from '../../../../components/icon/icon.component';

/**
 * UC17: cadastrar fornecedor e local sem sair da cotação.
 *
 * O local usa o mesmo formulário da tela de ocorrências (UC15), com o
 * material da cotação já marcado. O fornecedor pode ser um dos
 * cadastrados ou um novo, gravado aqui com os dados básicos (o restante
 * se completa em Ocorrências e fornecedores).
 */
@Component({
  selector: 'app-quotation-new-location',
  imports: [IconComponent, ReactiveFormsModule, RouterLink, OccurrenceLocationFormComponent],
  templateUrl: './quotation-new-location.component.html',
  styleUrl: './quotation-new-location.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuotationNewLocationComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly service = inject(OccurrenceService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  /** Material escolhido na cotação, se houver. */
  @Input()
  material: LocationMaterialChoice | null = null;

  @Output()
  created = new EventEmitter<SupplierLocation>();

  @Output()
  cancelled = new EventEmitter<void>();

  readonly canCreateSupplier = this.auth.allows('budget-engine/criar-fornecedor');

  suppliers: OccurrenceSupplier[] = [];

  natures: OccurrenceNature[] = [];

  loading = true;

  loadError = '';

  supplierFormOpen = false;

  savingSupplier = false;

  supplierError = '';

  supplierNotice = '';

  /** Fornecedor recém-cadastrado: já vem escolhido no local. */
  chosenSupplierId: number | null = null;

  readonly supplierForm = new FormGroup({
    legal_name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    trade_name: new FormControl('', { nonNullable: true }),
    cnpj: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^[\d./-]{0,18}$/)] }),
    phone: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.email] }),
  });

  get initialMaterials(): LocationMaterialChoice[] {
    return this.material ? [this.material] : [];
  }

  ngOnInit(): void {
    forkJoin({ suppliers: this.service.getSuppliers(), natures: this.service.getNatures() })
      .pipe(refreshView(this.cdr), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ suppliers, natures }) => {
          this.loading = false;
          this.suppliers = suppliers;
          this.natures = natures;
          this.supplierFormOpen = this.canCreateSupplier && !suppliers.some((supplier) => supplier.active);
        },
        error: (error: unknown) => {
          this.loading = false;
          this.loadError = apiErrorMessage(error);
        },
      });
  }

  openSupplierForm(): void {
    this.supplierForm.reset();
    this.supplierError = '';
    this.supplierNotice = '';
    this.supplierFormOpen = true;
  }

  closeSupplierForm(): void {
    this.supplierFormOpen = false;
    this.supplierError = '';
  }

  saveSupplier(): void {
    if (this.supplierForm.invalid || this.savingSupplier) {
      this.supplierForm.markAllAsTouched();
      return;
    }
    const value = this.supplierForm.getRawValue();
    const input: OccurrenceSupplierInput = {
      legal_name: value.legal_name.trim(),
      trade_name: value.trade_name.trim(),
      cnpj: value.cnpj.trim() || null,
      phone: value.phone.trim(),
      email: value.email.trim(),
    };
    this.savingSupplier = true;
    this.supplierError = '';
    this.service
      .createSupplier(input)
      .pipe(refreshView(this.cdr), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (supplier) => {
          this.savingSupplier = false;
          this.supplierFormOpen = false;
          this.suppliers = [...this.suppliers, supplier];
          this.chosenSupplierId = supplier.id;
          this.supplierNotice = `Fornecedor ${supplier.trade_name || supplier.legal_name} cadastrado. Agora informe o local.`;
        },
        error: (error: unknown) => {
          this.savingSupplier = false;
          this.supplierError = apiErrorMessage(error);
        },
      });
  }
}
