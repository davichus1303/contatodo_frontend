import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { NotificationService } from '@core/application/notifications/notification.service';
import { extractApiErrorMessage } from '@core/application/ports/api-error';
import { Router } from '@angular/router';
import { ProductsService } from '@core/application/products/products.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { Product, ProductBranch } from '@core/domain/models/product.model';
import { Company } from '@core/domain/models/company.model';
import { Branch } from '@core/domain/models/branch.model';
import { ProductFormComponent } from './product-form/product-form.component';
import { PermissionDirective } from '@shared/directives/permission.directive';
import { ProductFormPayload } from '@core/application/dto/product-request.dto';
import { ProductPage, ProductPageQuery } from '@core/application/dto/product-page.dto';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { I18nService } from '@core/i18n/i18n.service';
import { openConfirmationDialog } from '@shared/utils/dialog.utils';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatPaginatorModule,
    ProductFormComponent,
    PermissionDirective
  ],
  providers: [
    {
      provide: MatPaginatorIntl,
      useFactory: (i18n: I18nService) => {
        const intl = new MatPaginatorIntl();
        intl.itemsPerPageLabel = i18n.translate('GENERAL.ITEMS_PER_PAGE');
        intl.firstPageLabel = i18n.translate('GENERAL.FIRST_PAGE');
        intl.previousPageLabel = i18n.translate('GENERAL.PREVIOUS_PAGE');
        intl.nextPageLabel = i18n.translate('GENERAL.NEXT_PAGE');
        intl.lastPageLabel = i18n.translate('GENERAL.LAST_PAGE');
        intl.getRangeLabel = (page: number, pageSize: number, length: number) => {
          if (length === 0 || pageSize === 0) {
            return i18n.translate('GENERAL.PAGE_RANGE_EMPTY');
          }
          const start = page * pageSize;
          const end = Math.min(start + pageSize, length);
          return i18n.translate('GENERAL.PAGE_RANGE')
            .replace('{{start}}', String(start + 1))
            .replace('{{end}}', String(end))
            .replace('{{total}}', String(length));
        };
        return intl;
      },
      deps: [I18nService]
    }
  ],
  templateUrl: './products.component.html',
  styleUrls: ['./products.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductsComponent {
  private readonly productsService = inject(ProductsService);
  private readonly unitOfMeasureCatalog = inject(UnitOfMeasureCatalogService);
  private readonly companiesService = inject(CompaniesService);
  private readonly branchesService = inject(BranchesService);
  private readonly companySelection = inject(CompanySelectionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissionService = inject(PermissionService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  readonly i18nService = inject(I18nService);

  readonly searchControl = new FormControl<string>('');
  readonly products = signal<Product[]>([]);
  readonly totalElements = signal<number>(0);
  readonly unitNames = signal<ReadonlyMap<string, string>>(new Map());
  readonly searchTerm = signal<string>('');
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly sortBy = signal<'name' | 'price' | 'stock'>('name');
  readonly sortDirection = signal<'asc' | 'desc'>('asc');
  readonly pageIndex = signal<number>(0);
  readonly pageSize = signal<number>(GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE);
  readonly pageSizeOptions = GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE_OPTIONS;
  readonly companies = signal<Company[]>([]);
  readonly companyOid = signal<string | null>(null);

  /**
   * Whether the session may choose the owning company.
   *
   * Only a root session sees the selector: it carries no company claim, so the
   * company has to be picked explicitly. Every other session is already scoped
   * to its own company by the backend and must not choose another one.
   */
  readonly canSelectCompany = this.permissionService.isRoot();

  constructor() {
    this.searchControl.valueChanges
      .pipe(
        debounceTime(GENERAL_CONSTANTS.SEARCH.DEBOUNCE_MS),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((value: string | null) => {
        this.searchTerm.set(value?.trim() ?? '');
        this.pageIndex.set(0);
        this.loadProducts();
      });
    this.init();
  }

  private init(): void {
    this.companyOid.set(this.companySelection.companyOid());

    if (this.canSelectCompany) {
      this.loadCompanies();
      if (this.companyOid()) {
        this.loadProducts();
      }
    } else {
      this.loadProducts();
    }
  }

  /**
   * Loads the active, non-deleted companies available to a root session.
   */
  private loadCompanies(): void {
    this.companiesService.getActiveCompanies().subscribe({
      next: (response: ApiResponse<Company[]>) => {
        this.companies.set(response.data ?? []);
      },
      error: () => {
        this.notifications.error(this.i18nService.translate('PRODUCTS.MESSAGES.ERROR_LOADING_COMPANIES'));
      }
    });
  }

  /**
   * Handles a company selection and reloads the product list for that company.
   *
   * @param companyOid Selected company identifier, or an empty value to clear.
   */
  onCompanySelected(companyOid: string | null): void {
    this.companyOid.set(companyOid);
    this.companySelection.select(companyOid);
    this.pageIndex.set(0);
    this.loadProducts();
  }

  /**
   * Loads the requested page of products from the backend.
   *
   * <p>Search term, sort and pagination are all resolved server-side, so every
   * page turn, keystroke batch or sort change issues a new request.</p>
   */
  loadProducts(): void {
    if (this.canSelectCompany && !this.companyOid()) {
      this.products.set([]);
      this.totalElements.set(0);
      return;
    }

    this.isLoading.set(true);
    const term = this.searchTerm().trim();
    const query: ProductPageQuery = {
      companyOid: this.companyOid() ?? undefined,
      name: term || undefined,
      sortBy: this.sortBy(),
      sortDirection: this.sortDirection(),
      page: this.pageIndex(),
      size: this.pageSize()
    };

    this.productsService.getProductsPage(query).subscribe({
      next: (response: ApiResponse<ProductPage>) => {
        const page = response.data;
        this.products.set(page?.content ?? []);
        this.totalElements.set(page?.totalElements ?? 0);
        this.resolveUnitNames(page?.content ?? []);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.notifications.error(this.i18nService.translate('PRODUCTS.MESSAGES.ERROR_LOADING_PRODUCTS'));
        this.isLoading.set(false);
      }
    });
  }

  /**
   * Resolves the unit of measure names displayed on the product cards.
   *
   * <p>Historical units are used so a product keeps its labels after a unit
   * is deactivated. Units removed from the catalog are simply omitted.</p>
   *
   * @param products Products whose units must be resolved.
   */
  private resolveUnitNames(products: readonly Product[]): void {
    const oids = products.flatMap((product) => product.unitOfMeasures);

    this.unitOfMeasureCatalog.resolveNames(oids, this.companyOid() ?? undefined, true).subscribe({
      next: (names) => this.unitNames.set(names),
      error: () => this.unitNames.set(new Map())
    });
  }

  /**
   * Returns the display names of the units accepted by a product.
   *
   * <p>Prefers the resolved details of the payload when present and falls
   * back to the name map built from the catalog.</p>
   *
   * @param product Product whose units must be displayed.
   * @returns Resolved unit names.
   */
  getUnitNames(product: Product): string[] {
    if (product.unitOfMeasureDetails && product.unitOfMeasureDetails.length > 0) {
      return product.unitOfMeasureDetails.map((detail) => detail.name);
    }

    const names = this.unitNames();
    return product.unitOfMeasures
      .map((oid) => names.get(oid))
      .filter((name): name is string => name !== undefined);
  }

  /**
   * Returns the branches where the product has stock.
   *
   * @param product Product whose branch assignments must be displayed.
   * @returns Branches with a quantity greater than zero.
   */
  getProductBranches(product: Product): readonly ProductBranch[] {
    return (product.branches ?? []).filter((branch) => branch.quantity > 0);
  }

  openCreateDialog(): void {
    this.loadBranchesForForm((branches) => {
      const dialogRef = this.dialog.open(ProductFormComponent, {
        width: 'min(90vw, 720px)',
        data: { isEdit: false, companyOid: this.companyOid() ?? undefined, branches }
      });

      dialogRef.componentInstance.formSubmit
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((payload: ProductFormPayload) => {
          this.createProduct(payload);
        });
    });
  }

  openEditDialog(product: Product): void {
    this.loadBranchesForForm((branches) => {
      const dialogRef = this.dialog.open(ProductFormComponent, {
        width: 'min(90vw, 720px)',
        data: { isEdit: true, product, companyOid: this.companyOid() ?? undefined, branches }
      });

      dialogRef.componentInstance.formSubmit
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((payload: ProductFormPayload) => {
          this.confirmUpdate(product, payload);
        });
    });
  }

  /**
   * Loads every non-deleted branch of the resolved company before opening the
   * product form.
   *
   * @param open Callback that receives the loaded branches and opens the dialog.
   */
  private loadBranchesForForm(open: (branches: readonly Branch[]) => void): void {
    const companyOid = this.canSelectCompany ? this.companyOid() ?? undefined : undefined;

    this.branchesService
      .getBranches(companyOid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response: ApiResponse<Branch[]>) => open(response.data ?? []),
        error: () => {
          this.notifications.error(
            this.i18nService.translate('PRODUCTS.MESSAGES.ERROR_LOADING_BRANCHES')
          );
          open([]);
        }
      });
  }

  /**
   * Creates a product with the given payload.
   *
   * @param payload The product form payload.
   */
  private createProduct(payload: ProductFormPayload): void {
    if (this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    this.productsService
      .createProduct({ ...payload, companyOid: this.companyOid() ?? undefined })
      .subscribe({
      next: () => {
        this.isSaving.set(false);
        this.dialog.closeAll();
        this.notifications.success(this.i18nService.translate('PRODUCTS.MESSAGES.CREATED'));
        this.loadProducts();
      },
      error: (error: { error?: { message?: string; errors?: Record<string, string[]> } }) => {
        this.isSaving.set(false);
        this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PRODUCTS.MESSAGES.ERROR_CREATING_PRODUCT')));
      }
    });
  }

  /**
   * Confirms the update of a product with the given payload.
   *
   * @param product The product to update.
   * @param payload The product form payload.
   */
  private confirmUpdate(product: Product, payload: ProductFormPayload): void {
    const confirmation = openConfirmationDialog(
      this.dialog,
      {
        titleKey: 'PRODUCTS.CONFIRMATION.TITLE',
        messageKey: 'PRODUCTS.CONFIRMATION.MESSAGE',
        cancelKey: 'PRODUCTS.CONFIRMATION.CANCEL',
        confirmKey: 'PRODUCTS.CONFIRMATION.CONFIRM'
      },
      '320px'
    );

    confirmation.afterClosed().subscribe((confirmed: boolean | undefined) => {
      if (confirmed) {
        this.updateProduct(product.id, payload);
      }
    });
  }

  /**
   * Updates a product with the given ID and payload.
   *
   * @param id The ID of the product to update.
   * @param payload The product form payload.
   */
  private updateProduct(id: string, payload: ProductFormPayload): void {
    if (this.isSaving()) {
      return;
    }

    this.isSaving.set(true);
    this.productsService.updateProduct(id, payload).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.dialog.closeAll();
        this.notifications.success(this.i18nService.translate('PRODUCTS.MESSAGES.UPDATED'));
        this.loadProducts();
      },
      error: (error: { error?: { message?: string } }) => {
        this.isSaving.set(false);
        this.notifications.error(extractApiErrorMessage(error, this.i18nService.translate('PRODUCTS.MESSAGES.ERROR_UPDATING_PRODUCT')));
      }
    });
  }

  /**
   * Sets the sort by and direction.
   *
   * @param sortBy The sort by.
   */
  setSort(sortBy: 'name' | 'price' | 'stock'): void {
    if (this.sortBy() === sortBy) {
      this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortBy.set(sortBy);
      this.sortDirection.set('asc');
    }
    this.pageIndex.set(0);
    this.loadProducts();
  }

  /**
   * Handles a paginator page change by loading the requested page.
   *
   * @param event Page event emitted by the paginator.
   */
  onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.loadProducts();
  }

  /**
   * Navigates to the sales page.
   */
  goToSales(): void {
    this.router.navigate(['/sales']);
  }
}
