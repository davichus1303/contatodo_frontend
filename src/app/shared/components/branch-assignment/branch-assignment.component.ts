import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ProductBranch } from '@core/domain/models/product.model';
import { Branch } from '@core/domain/models/branch.model';
import { I18nService } from '@core/i18n/i18n.service';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Reusable branch assignment table.
 *
 * <p>Presentational component shared by the product and acquisition forms. The
 * owner supplies the branch catalog through {@link branches} and keeps the
 * assignments through the two-way {@link assignments} model. A branch already
 * present in the table is removed from the selector so it cannot be assigned
 * twice, inactive catalog entries are shown disabled and every quantity must
 * be an integer greater than or equal to {@link minQuantity}.</p>
 *
 * <p>The whole section is hidden when the catalog is empty, so owners only
 * need to render the component unconditionally.</p>
 */
@Component({
  selector: 'app-branch-assignment',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule
  ],
  templateUrl: './branch-assignment.component.html',
  styleUrls: ['./branch-assignment.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BranchAssignmentComponent {
  readonly i18nService = inject(I18nService);

  /** Branch catalog offered by the selector; the owner decides which entries are visible. */
  readonly branches = input<readonly Branch[]>([]);
  /** Branch quantities assigned so far, two-way bound by the owner. */
  readonly assignments = model<readonly ProductBranch[]>([]);
  /** Sum of the assigned branch quantities, emitted every time the table changes. */
  readonly totalQuantity = output<number>();
  /** Minimum allowed quantity per assignment; zero keeps the product catalog behavior. */
  readonly minQuantity = input<number>(GENERAL_CONSTANTS.NUMBERS.ZERO);

  readonly selectedBranchOid = signal<string | null>(null);
  readonly branchQuantity = signal<number | null>(null);

  /**
   * Branches that can still be assigned.
   *
   * <p>A branch already present in the table is removed from the selector so
   * the same branch cannot be assigned twice.</p>
   */
  readonly selectableBranches = computed(() => {
    const assigned = new Set(this.assignments().map(branch => branch.branchOid));
    return this.branches().filter(branch => !assigned.has(branch.id));
  });

  readonly canAddBranch = computed(() => {
    const quantity = this.branchQuantity();
    return (
      this.selectedBranchOid() !== null &&
      quantity !== null &&
      Number.isInteger(quantity) &&
      quantity >= this.minQuantity()
    );
  });

  /**
   * Selects the branch whose quantity is about to be assigned.
   *
   * @param branchOid Selected branch identifier, or null to clear it.
   */
  onBranchSelected(branchOid: string | null): void {
    this.selectedBranchOid.set(branchOid);
    this.branchQuantity.set(null);
  }

  /**
   * Reads the quantity typed for the selected branch.
   *
   * @param event Input event of the quantity field.
   */
  onBranchQuantityInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value.trim();
    this.branchQuantity.set(value === '' ? null : Number(value));
  }

  /**
   * Adds the selected branch with its quantity to the assignment table.
   */
  addBranchAssignment(): void {
    const branchOid = this.selectedBranchOid();
    const quantity = this.branchQuantity();
    if (branchOid === null || quantity === null || !this.canAddBranch()) {
      return;
    }

    const branch = this.branches().find(current => current.id === branchOid);
    if (!branch || this.assignments().some(assignment => assignment.branchOid === branchOid)) {
      return;
    }

    this.assignments.update(assignments => [
      ...assignments,
      { branchOid: branch.id, branchName: branch.name, quantity }
    ]);
    this.onBranchSelected(null);
    this.emitTotalQuantity();
  }

  /**
   * Updates the quantity of a branch already shown in the table.
   *
   * @param branchOid Branch whose quantity changed.
   * @param event Input event of the table quantity field.
   */
  onAssignmentQuantityChanged(branchOid: string, event: Event): void {
    const rawQuantity = (event.target as HTMLInputElement).value.trim();
    const quantity = Number(rawQuantity);
    if (rawQuantity === '' || !Number.isInteger(quantity) || quantity < this.minQuantity()) {
      return;
    }

    this.assignments.update(assignments =>
      assignments.map(assignment =>
        assignment.branchOid === branchOid ? { ...assignment, quantity } : assignment
      )
    );
    this.emitTotalQuantity();
  }

  /**
   * Removes a branch assignment from the table.
   *
   * @param branchOid Branch to remove.
   */
  removeBranchAssignment(branchOid: string): void {
    this.assignments.update(assignments =>
      assignments.filter(assignment => assignment.branchOid !== branchOid)
    );
    this.emitTotalQuantity();
  }

  /**
   * Emits the sum of the quantities currently assigned to branches.
   */
  private emitTotalQuantity(): void {
    this.totalQuantity.emit(
      this.assignments().reduce((sum, assignment) => sum + assignment.quantity, 0)
    );
  }
}
