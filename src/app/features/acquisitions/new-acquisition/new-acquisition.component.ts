import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { AcquisitionsService } from '@core/application/acquisitions/acquisitions.service';
import { ProductsService } from '@core/application/products/products.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { AcquisitionTypeService } from '@core/application/acquisition-types/acquisition-type.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { toCreateAcquisitionRequest } from '@core/application/acquisitions/create-acquisition.mapper';
import { Product } from '@core/domain/models/product.model';
import { AcquisitionType } from '@core/domain/models/acquisition-type.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { Branch } from '@core/domain/models/branch.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { ACQUISITIONS_CONSTANTS } from '@shared/constants/acquisitions.constants';
import { I18nService } from '@core/i18n/i18n.service';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { AcquisitionFormComponent } from './acquisition-form.component';
import { AcquisitionFormModel } from './acquisition-form.model';

/**
 * Smart container for the "New Acquisition" page.
 *
 * Loads reference data, orchestrates the save flow (confirmation dialog,
 * request mapping, snackbar feedback) and owns navigation. Form internals
 * live in {@link AcquisitionFormComponent}.
 */
@Component({
  selector: 'app-new-acquisition',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    AcquisitionFormComponent
  ],
  templateUrl: './new-acquisition.component.html',
  styleUrls: ['./new-acquisition.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NewAcquisitionComponent {
  private readonly acquisitionsService = inject(AcquisitionsService);
  private readonly productsService = inject(ProductsService);
  private readonly acquisitionTypeService = inject(AcquisitionTypeService);
  private readonly unitOfMeasureCatalog = inject(UnitOfMeasureCatalogService);
  private readonly branchesService = inject(BranchesService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly destroyRef = inject(DestroyRef);
  readonly i18nService = inject(I18nService);

  private readonly form = viewChild.required(AcquisitionFormComponent);

  /** Reference data for the form. */
  readonly acquisitionTypes = signal<AcquisitionType[]>([]);
  /** Name matches returned by the product search for the current term. */
  readonly productOptions = signal<Product[]>([]);
  /** True while a product search request is in flight. */
  readonly isSearchingProducts = signal<boolean>(false);
  readonly units = signal<UnitOfMeasure[]>([]);
  readonly branches = signal<Branch[]>([]);
  /** True while an acquisition is being submitted. */
  readonly isSaving = signal<boolean>(false);

  private readonly productSearchTerms = new Subject<string>();

  /**
   * Company chosen in the acquisitions list, inherited by this form.
   *
   * <p>The form has no company selector: the read and the write must target the
   * company the operator already scoped the list to.</p>
   */
  private readonly companyOid = this.companySelection.companyOid() ?? undefined;

  constructor() {
    this.loadAcquisitionTypes();
    this.loadUnits();
    this.loadBranches();
    this.subscribeToProductSearch();
  }

  /**
   * Loads acquisition types from the API.
   */
  private loadAcquisitionTypes(): void {
    this.acquisitionTypeService.getAcquisitionTypes(this.companyOid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: ApiResponse<AcquisitionType[]>) => {
          this.acquisitionTypes.set(response.data ?? []);
        },
        error: () => {
          this.notifications.error(ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_LOADING_ACQUISITIONS);
        }
      });
  }

  /**
   * Subscribes to the form search box so every term resolves a product.
   *
   * <p>The term is debounced and only the latest request is kept: an exact
   * barcode or code match selects the product directly, otherwise the
   * closest name matches are offered as options, mirroring the sale form.</p>
   */
  private subscribeToProductSearch(): void {
    this.productSearchTerms
      .pipe(
        debounceTime(ACQUISITIONS_CONSTANTS.SEARCH.DEBOUNCE_MS),
        switchMap((term) => this.resolveProductSearch(term)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe();
  }

  /**
   * Receives the raw search term emitted by the acquisition form.
   *
   * @param term Current product search text.
   */
  onProductSearch(term: string): void {
    this.productSearchTerms.next(term.trim());
  }

  /**
   * Resolves a term into an exact product selection or a list of name matches.
   *
   * @param term Search term.
   * @returns Observable that completes once the UI state is updated.
   */
  private resolveProductSearch(term: string): Observable<void> {
    if (!term) {
      this.productOptions.set([]);
      this.isSearchingProducts.set(false);
      return of(void 0);
    }

    this.productOptions.set([]);
    this.isSearchingProducts.set(true);

    return this.findExactProduct(term).pipe(
      switchMap((product) => product
        ? this.selectExactProduct(product)
        : this.loadProductOptions(term))
    );
  }

  /**
   * Looks up an exact barcode match, falling back to the product code.
   *
   * @param term Search term.
   * @returns Observable with the matching product, or null when none exists.
   */
  private findExactProduct(term: string): Observable<Product | null> {
    return this.productsService
      .getProductByBarcode(term, this.companyOid)
      .pipe(
        map((response) => response.data ?? null),
        catchError(() =>
          this.productsService.getProductByCode(term, this.companyOid).pipe(
            map((response) => response.data ?? null),
            catchError(() => of(null))
          )
        )
      );
  }

  /**
   * Selects an exact barcode or code match in the form.
   *
   * @param product Matching product.
   * @returns Observable that completes once the selection is applied.
   */
  private selectExactProduct(product: Product): Observable<void> {
    this.form().selectProduct(product);
    this.productOptions.set([]);
    this.isSearchingProducts.set(false);
    return of(void 0);
  }

  /**
   * Loads the closest name matches for a search term.
   *
   * @param term Search term.
   * @returns Observable that completes once the options are rendered.
   */
  private loadProductOptions(term: string): Observable<void> {
    return this.productsService
      .getProductsByName(term, this.companyOid, ACQUISITIONS_CONSTANTS.SEARCH.MAX_NAME_RESULTS)
      .pipe(
        map((response) => {
          this.productOptions.set(response.data ?? []);
          this.isSearchingProducts.set(false);
          return void 0;
        }),
        catchError(() => {
          this.productOptions.set([]);
          this.isSearchingProducts.set(false);
          this.notifications.error(ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_LOADING_PRODUCTS);
          return of(void 0);
        })
      );
  }

  /**
   * Loads the active units of measure used by the acquisition form.
   *
   * <p>Existing products only offer the units declared in their attributes,
   * brand-new products declare their units here and non-inventory
   * acquisitions pick from the full active catalog.</p>
   */
  private loadUnits(): void {
    this.unitOfMeasureCatalog.getActiveUnits(this.companyOid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (units: UnitOfMeasure[]) => {
          this.units.set(units);
        },
        error: () => {
          this.units.set([]);
          this.notifications.error(ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_LOADING_UNITS);
        }
      });
  }

  /**
   * Loads the non-deleted branches used by the branch assignment table.
   *
   * <p>When the catalog cannot be loaded the form simply hides the section:
   * branch assignments are optional for acquisitions.</p>
   */
  private loadBranches(): void {
    this.branchesService.getBranches(this.companyOid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: ApiResponse<Branch[]>) => {
          this.branches.set(response.data ?? []);
        },
        error: () => {
          this.branches.set([]);
          this.notifications.error(ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_LOADING_BRANCHES);
        }
      });
  }

  /**
   * Opens the confirmation dialog and submits when confirmed.
   *
   * @param model Raw form state emitted by the acquisition form.
   */
  onFormSave(model: AcquisitionFormModel): void {
    const dialogRef = openConfirmationDialog(
      this.dialog,
      {
        titleKey: 'ACQUISITIONS.CONFIRMATION.TITLE',
        messageKey: 'ACQUISITIONS.CONFIRMATION.MESSAGE',
        cancelKey: 'ACQUISITIONS.FORM.CANCEL',
        confirmKey: 'ACQUISITIONS.FORM.SAVE'
      },
      ACQUISITIONS_CONSTANTS.DIALOG.WIDTH
    );

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed: boolean | undefined) => {
        if (confirmed) {
          this.submitAcquisition(model);
        }
      });
  }

  /**
   * Submits the acquisition to the backend.
   *
   * @param model Raw form state emitted by the acquisition form.
   */
  private submitAcquisition(model: AcquisitionFormModel): void {
    if (this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    const request = toCreateAcquisitionRequest(model, this.companyOid);

    this.acquisitionsService.createAcquisition(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isSaving.set(false);
          this.dialog.closeAll();
          this.notifications.success(ACQUISITIONS_CONSTANTS.MESSAGES.ACQUISITION_REGISTERED_SUCCESSFULLY);
          this.form().resetForm();
        },
        error: (error: { error?: { message?: string } }) => {
          this.isSaving.set(false);
          this.notifications.error(extractApiErrorMessage(error, ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_REGISTERING_ACQUISITION));
        }
      });
  }

  /**
   * Navigates back to the acquisitions list.
   */
  goBack(): void {
    this.router.navigate(['/acquisitions']);
  }
}
