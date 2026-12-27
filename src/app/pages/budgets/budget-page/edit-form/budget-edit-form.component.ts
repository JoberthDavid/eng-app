import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  input,
  output,
} from '@angular/core';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { Budget } from '../../../../models/budget.model';
import { ApiBudgetInput } from '../../../../core/integrations/budget/budget-api.models';
import { IconComponent } from '../../../../components/icon/icon.component';

/**
 * Formulário "Editar dados do orçamento". Com o orçamento ativo, só a
 * descrição muda; a base de preços (UF, data-base, metodologia e
 * sistema) fica travada. O pai grava e recalcula com `save`.
 */
@Component({
  selector: 'app-budget-edit-form',
  imports: [IconComponent, ReactiveFormsModule],
  templateUrl: './budget-edit-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetEditFormComponent implements OnInit {
  readonly budget = input.required<Budget>();

  readonly saving = input(false);

  /** Alterações para o budget-engine (editar-orcamento). */
  readonly save = output<ApiBudgetInput>();

  readonly cancelled = output<void>();

  readonly form = new FormGroup({
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)],
    }),
    sourceFileUf: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)],
    }),
    monetaryBaseDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    methodology: new FormControl<'SC' | 'SN'>('SC', { nonNullable: true }),
    typeSystem: new FormControl<'ON' | 'DS' | 'NA'>('ON', {
      nonNullable: true,
    }),
  });

  ngOnInit(): void {
    const budget = this.budget();

    this.form.reset({
      description: budget.description,
      sourceFileUf: budget.sourceFileUf,
      monetaryBaseDate: budget.monetaryBaseDate,
      methodology: budget.methodology,
      typeSystem: budget.typeSystem,
    });

    // Com o orçamento ativo, a base de preços fica travada.
    const priceBase = [
      'sourceFileUf',
      'monetaryBaseDate',
      'methodology',
      'typeSystem',
    ] as const;

    priceBase.forEach((name) => {
      const control = this.form.controls[name];

      if (budget.status === 'DRAFT') {
        control.enable();
      } else {
        control.disable();
      }
    });
  }

  submit(): void {
    const budget = this.budget();

    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();

      return;
    }

    const form = this.form.getRawValue();

    const changes: ApiBudgetInput = {
      description: form.description.trim(),
    };

    if (budget.status === 'DRAFT') {
      changes.source_file_uf = form.sourceFileUf.trim().toUpperCase();
      changes.monetary_base_date = form.monetaryBaseDate;
      changes.methodology = form.methodology;
      changes.type_system = form.typeSystem;
    }

    this.save.emit(changes);
  }
}
