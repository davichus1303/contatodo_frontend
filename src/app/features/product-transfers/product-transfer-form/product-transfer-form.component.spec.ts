import { EnvironmentProviders, Provider } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ProductTransferFormComponent } from './product-transfer-form.component';
import { AuthService } from '@core/auth/auth.service';
import { BranchesService } from '@core/application/branches/branches.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { ProductsService } from '@core/application/products/products.service';
import { ProductTransfersService } from '@core/application/product-transfers/product-transfers.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { Branch } from '@core/domain/models/branch.model';
import { Company } from '@core/domain/models/company.model';
import { Product } from '@core/domain/models/product.model';
import { ProductTransfer, ProductTransferItem } from '@core/domain/models/product-transfer.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { ConfirmationDialogData } from '@shared/interfaces/confirmation-dialog.interfaces';
import { ConfirmationDialogComponent } from '@shared/components/confirmation-dialog/confirmation-dialog.component';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';
import { STORAGE_PORT_STUB_PROVIDER } from '@shared/testing/ports.stub';

type TestBedProvider = Provider | EnvironmentProviders;

interface SetupOptions {
  isRoot?: boolean;
  selectedCompanyOid?: string | null;
  sessionBranchOid?: string | null;
  transferId?: string | null;
  branches?: Branch[];
  transfer?: ProductTransfer;
}

/**
 * Coverage for the shared create/edit transfer form.
 *
 * The form is the boundary where the company and branch scopes, product search,
 * warning dialog and backend payload shape meet. These specs use application
 * service stubs so the assertions stay on that boundary instead of HTTP plumbing.
 */
describe('ProductTransferFormComponent', () => {
  let component: ProductTransferFormComponent;
  let fixture: ComponentFixture<ProductTransferFormComponent>;
  let getBranchesSpy: jasmine.Spy;
  let getUnitsSpy: jasmine.Spy;
  let getActiveCompaniesSpy: jasmine.Spy;
  let getProductByBarcodeSpy: jasmine.Spy;
  let getProductsByNameSpy: jasmine.Spy;
  let getProductByCodeSpy: jasmine.Spy;
  let createTransferSpy: jasmine.Spy;
  let updateTransferSpy: jasmine.Spy;
  let getTransferByIdSpy: jasmine.Spy;
  let dialogOpenSpy: jasmine.Spy;
  let routerNavigateSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;
  let successSpy: jasmine.Spy;

  const companies: Company[] = [
    { id: 'company-1', name: 'Compañía Uno', isActive: true, isDeleted: false },
    { id: 'company-2', name: 'Compañía Dos', isActive: true, isDeleted: false }
  ];

  // The backend branch read already excludes deleted rows.
  const branches: Branch[] = [
    { id: 'b1', name: 'Norte', isActive: true, isDelete: false },
    { id: 'b2', name: 'Centro', isActive: true, isDelete: false }
  ];

  const units: UnitOfMeasure[] = [
    {
      id: 'uom-kg',
      name: 'Kilogramo',
      abrev: 'kg',
      isActive: true,
      isDeleted: false,
      isDivisible: true,
      isPack: false,
      isDefault: false
    }
  ];

  const product: Product = {
    id: 'p1',
    name: 'Arroz',
    description: '',
    unitOfMeasures: ['uom-kg'],
    unitOfMeasureDetails: [{ oid: 'uom-kg', name: 'Kilogramo', isPack: false }],
    stock: 20,
    code: 'A001',
    barcode: 'A001',
    realCost: 10,
    unitRealCost: 10,
    unitPublicCost: 15,
    isActive: true
  };

  const otherProducts: Product[] = [
    { ...product, id: 'p2', name: 'Azúcar', code: 'A002', barcode: 'A002' },
    { ...product, id: 'p3', name: 'Aceite', code: 'A003', barcode: 'A003' },
    { ...product, id: 'p4', name: 'Fideos', code: 'A004', barcode: 'A004' }
  ];

  const translations: Record<string, string> = {
    'PRODUCT_TRANSFERS.NO_BRANCHES': 'La compañia no tiene sucursales',
    'PRODUCT_TRANSFERS.CREATED': 'Transferencia creada correctamente',
    'PRODUCT_TRANSFERS.UPDATED': 'Transferencia actualizada correctamente'
  };

  /**
   * Builds a stored transfer line with the snapshots a saved transfer carries.
   *
   * @param overrides Line fields to change.
   * @returns Transfer line accepted by the domain model.
   */
  function storedLine(overrides: Partial<ProductTransferItem> = {}): ProductTransferItem {
    return {
      productOid: 'p1',
      productName: 'Arroz',
      quantity: 2,
      unitOfMeasureOid: 'uom-kg',
      unitName: 'Kilogramo',
      originBranchOid: 'b1',
      originBranchName: 'Norte',
      destinationBranchOid: 'b2',
      destinationBranchName: 'Centro',
      ...overrides
    };
  }

  /**
   * Builds a stored transfer response.
   *
   * @param lines Lines of the transfer.
   * @returns Transfer accepted by the domain model.
   */
  function storedTransfer(lines: readonly ProductTransferItem[] = [storedLine()]): ProductTransfer {
    return { id: 't1', products: lines, isDeleted: false, createdDate: '2026-12-01T10:00:00.000Z' };
  }

  /**
   * Creates the catalog spies with the default branches, units and companies.
   *
   * @param options Branch catalog overrides.
   */
  function createCatalogSpies(options: SetupOptions): void {
    getBranchesSpy = jasmine.createSpy('getBranches').and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: options.branches ?? branches
      } as ApiResponse<Branch[]>)
    );
    getUnitsSpy = jasmine.createSpy('getActiveUnits').and.returnValue(of(units));
    getActiveCompaniesSpy = jasmine.createSpy('getActiveCompanies').and.returnValue(
      of({ status: 200, message: 'OK', data: companies } as ApiResponse<Company[]>)
    );
  }

  /**
   * Creates product search spies with empty results by default.
   *
   * <p>The product-code spy remains available to prove the form never falls
   * back to it when barcode and name searches are empty.</p>
   */
  function createProductSpies(): void {
    getProductByBarcodeSpy = jasmine
      .createSpy('getProductByBarcode')
      .and.returnValue(of({ status: 200, message: 'OK', data: null } as ApiResponse<Product | null>));
    getProductsByNameSpy = jasmine.createSpy('getProductsByName').and.returnValue(
      of({ status: 200, message: 'OK', data: [] } as ApiResponse<Product[]>)
    );
    getProductByCodeSpy = jasmine.createSpy('getProductByCode').and.returnValue(
      of({ status: 200, message: 'OK', data: null } as ApiResponse<Product | null>)
    );
  }

  /**
   * Creates transfer service spies backed by a stored transfer.
   *
   * @param options Stored transfer overrides.
   */
  function createTransferSpies(options: SetupOptions): void {
    getTransferByIdSpy = jasmine.createSpy('getTransferById').and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: options.transfer ?? storedTransfer()
      } as ApiResponse<ProductTransfer>)
    );
    createTransferSpy = jasmine.createSpy('createTransfer').and.returnValue(
      of({ status: 200, message: 'OK', data: storedTransfer() } as ApiResponse<ProductTransfer>)
    );
    updateTransferSpy = jasmine.createSpy('updateTransfer').and.returnValue(
      of({ status: 200, message: 'OK', data: storedTransfer() } as ApiResponse<ProductTransfer>)
    );
  }

  /**
   * Creates the dialog, router and notification spies.
   */
  function createUiSpies(): void {
    dialogOpenSpy = jasmine.createSpy('open').and.returnValue({ afterClosed: () => of(true) });
    routerNavigateSpy = jasmine.createSpy('navigate');
    errorSpy = jasmine.createSpy('error');
    successSpy = jasmine.createSpy('success');
  }

  /**
   * Provides the session, permission and route values chosen for a spec.
   *
   * @param options Session and route overrides.
   * @returns Providers describing the active user context.
   */
  function sessionProviders(options: SetupOptions): TestBedProvider[] {
    const transferId = options.transferId ?? null;
    return [
      { provide: AuthService, useValue: { getBranchOid: () => options.sessionBranchOid ?? null } },
      {
        provide: PermissionService,
        useValue: {
          isRoot: () => options.isRoot ?? false,
          hasAccessByLink: () => of(true)
        }
      },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: {
              get: (key: string) => (key === 'id' ? transferId : null)
            }
          }
        }
      }
    ];
  }

  /**
   * Provides the catalog services backed by the catalog spies.
   *
   * @returns Catalog service providers.
   */
  function catalogProviders(): TestBedProvider[] {
    return [
      { provide: BranchesService, useValue: { getBranches: getBranchesSpy } },
      { provide: CompaniesService, useValue: { getActiveCompanies: getActiveCompaniesSpy } },
      { provide: UnitOfMeasureCatalogService, useValue: { getActiveUnits: getUnitsSpy } }
    ];
  }

  /**
   * Provides product search and transfer services backed by their spies.
   *
   * @returns Product and transfer service providers.
   */
  function transferFlowProviders(): TestBedProvider[] {
    return [
      {
        provide: ProductsService,
        useValue: {
          getProductByBarcode: getProductByBarcodeSpy,
          getProductsByName: getProductsByNameSpy,
          getProductByCode: getProductByCodeSpy
        }
      },
      {
        provide: ProductTransfersService,
        useValue: {
          createTransfer: createTransferSpy,
          updateTransfer: updateTransferSpy,
          getTransferById: getTransferByIdSpy
        }
      }
    ];
  }

  /**
   * Provides notifications, navigation, dialogs and testing infrastructure.
   *
   * @returns UI providers required by the standalone component.
   */
  function uiProviders(): TestBedProvider[] {
    return [
      { provide: NotificationService, useValue: { success: successSpy, error: errorSpy } },
      { provide: I18nService, useValue: { translate: (key: string) => translations[key] ?? key } },
      { provide: Router, useValue: { navigate: routerNavigateSpy } },
      { provide: MatDialog, useValue: { open: dialogOpenSpy } },
      STORAGE_PORT_STUB_PROVIDER,
      provideAnimationsAsync()
    ];
  }

  /**
   * Registers the component and every stubbed provider in the testing module.
   *
   * @param options Session and route overrides.
   */
  function configureTestBed(options: SetupOptions): void {
    TestBed.configureTestingModule({
      imports: [ProductTransferFormComponent],
      providers: [
        ...sessionProviders(options),
        ...catalogProviders(),
        ...transferFlowProviders(),
        ...uiProviders()
      ]
    });
  }

  /**
   * Applies the selected company and renders the form.
   *
   * @param options Company selection override.
   */
  function renderComponent(options: SetupOptions): void {
    TestBed.inject(CompanySelectionService).select(options.selectedCompanyOid ?? null);
    fixture = TestBed.createComponent(ProductTransferFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /**
   * Configures the component with stubbed application services.
   *
   * @param options Session, route and catalog overrides.
   */
  function setup(options: SetupOptions = {}): void {
    createCatalogSpies(options);
    createProductSpies();
    createTransferSpies(options);
    createUiSpies();
    configureTestBed(options);
    renderComponent(options);
  }

  afterEach(() => {
    TestBed.inject(CompanySelectionService).select(null);
  });

  it('should inherit the selected company and load its branches', () => {
    setup({ selectedCompanyOid: 'company-1' });

    expect(component.companyOid()).toBe('company-1');
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);
    expect(getBranchesSpy.calls.mostRecent().args[0]).toBe('company-1');
    expect(component.branches().map((branch) => branch.id)).toEqual(['b1', 'b2']);
    expect(component.destinationBranches().map((branch) => branch.id)).toEqual(['b1', 'b2']);
  });

  it('should defer scoped reads until a root session picks a company', () => {
    setup({ isRoot: true });

    expect(component.canSelectCompany).toBeTrue();
    expect(getActiveCompaniesSpy).toHaveBeenCalled();
    expect(getBranchesSpy).not.toHaveBeenCalled();
    expect(getUnitsSpy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('PRODUCT_TRANSFERS.SELECT_COMPANY_PROMPT');
  });

  it('should reload branches only when the selected company actually changes', fakeAsync(() => {
    setup({ isRoot: true, selectedCompanyOid: 'company-1' });

    component.onCompanySelected('company-1');
    expect(getBranchesSpy).toHaveBeenCalledTimes(1);

    component.onCompanySelected('company-2');
    tick(0);

    expect(getBranchesSpy).toHaveBeenCalledTimes(2);
    expect(getBranchesSpy.calls.mostRecent().args[0]).toBe('company-2');
    expect(TestBed.inject(CompanySelectionService).companyOid()).toBe('company-2');
  }));

  it('should show the exact no-branches error and keep product entry locked', () => {
    setup({ branches: [] });

    expect(component.hasNoBranches()).toBeTrue();
    expect(errorSpy).toHaveBeenCalledWith('La compañia no tiene sucursales');
    expect(component.searchControl.controls.search.disabled).toBeTrue();
    expect(component.quantityControl.disabled).toBeTrue();
  });

  it('should resolve the session origin branch even when it is inactive', () => {
    setup({
      sessionBranchOid: 'b1',
      branches: [
        { id: 'b1', name: 'Norte', isActive: false, isDelete: false },
        { id: 'b2', name: 'Centro', isActive: true, isDelete: false }
      ]
    });

    expect(component.originBranchOid()).toBe('b1');
    expect(component.isOriginLocked()).toBeTrue();
    expect(component.originBranchName()).toBe('Norte');
  });

  it('should add an exact barcode match immediately with the default quantity', fakeAsync(() => {
    setup({ sessionBranchOid: 'b1' });
    component.onDestinationSelected('b2');
    getProductByBarcodeSpy.and.returnValue(
      of({ status: 200, message: 'OK', data: product } as ApiResponse<Product>)
    );

    component.searchControl.controls.search.setValue('A001');
    tick(PRODUCT_TRANSFERS_CONSTANTS.SEARCH.DEBOUNCE_MS);

    expect(getProductByBarcodeSpy).toHaveBeenCalledWith('A001', undefined);
    expect(getProductsByNameSpy).not.toHaveBeenCalled();
    expect(getProductByCodeSpy).not.toHaveBeenCalled();
    expect(component.lines().length).toBe(1);
    expect(component.lines()[0].quantity).toBe(1);
    expect(component.quantityControl.value).toBe(1);
    expect(component.searchControl.controls.search.value).toBe('');
  }));

  it('should offer at most three name matches without a product-code fallback', fakeAsync(() => {
    setup({ sessionBranchOid: 'b1' });
    component.onDestinationSelected('b2');
    getProductsByNameSpy.and.returnValue(
      of({ status: 200, message: 'OK', data: otherProducts } as ApiResponse<Product[]>)
    );

    component.searchControl.controls.search.setValue('A');
    tick(PRODUCT_TRANSFERS_CONSTANTS.SEARCH.DEBOUNCE_MS);

    expect(getProductByBarcodeSpy).toHaveBeenCalledWith('A', undefined);
    expect(getProductsByNameSpy).toHaveBeenCalledWith('A', undefined, 3);
    expect(getProductByCodeSpy).not.toHaveBeenCalled();
    expect(component.searchResults().length).toBe(3);

    component.selectSearchResult(otherProducts[0]);
    expect(component.lines().length).toBe(1);
    expect(component.lines()[0].product.name).toBe('Azúcar');
    expect(component.searchResults().length).toBe(0);
    expect(component.searchControl.controls.search.value).toBe('');
  }));

  it('should show the origin branch stock instead of the product code in suggestions', fakeAsync(() => {
    setup({ sessionBranchOid: 'b1' });
    component.onDestinationSelected('b2');
    const suggested: Product = {
      ...product,
      branches: [{ branchOid: 'b1', branchName: 'Norte', quantity: 7 }]
    };
    getProductsByNameSpy.and.returnValue(
      of({ status: 200, message: 'OK', data: [suggested] } as ApiResponse<Product[]>)
    );

    component.searchControl.controls.search.setValue('A');
    tick(PRODUCT_TRANSFERS_CONSTANTS.SEARCH.DEBOUNCE_MS);
    fixture.detectChanges();
    flush();

    const result: HTMLButtonElement = fixture.nativeElement.querySelector('.search-results button');
    expect(result.textContent).toContain('7');
    expect(result.textContent).not.toContain(product.code);
    expect(component.originBranchStock(suggested)).toBe(7);
  }));

  it('should merge repeated products so the backend never sees duplicate lines', fakeAsync(() => {
    setup({ sessionBranchOid: 'b1' });
    component.onDestinationSelected('b2');
    getProductByBarcodeSpy.and.returnValue(
      of({ status: 200, message: 'OK', data: product } as ApiResponse<Product>)
    );

    component.quantityControl.setValue(2);
    component.searchControl.controls.search.setValue('A001');
    tick(PRODUCT_TRANSFERS_CONSTANTS.SEARCH.DEBOUNCE_MS);

    component.quantityControl.setValue(3);
    component.searchControl.controls.search.setValue('A001');
    tick(PRODUCT_TRANSFERS_CONSTANTS.SEARCH.DEBOUNCE_MS);

    expect(component.lines().length).toBe(1);
    expect(component.lines()[0].quantity).toBe(5);
  }));

  it('should open the warning dialog and post the exact backend create payload', () => {
    setup({ sessionBranchOid: 'b1' });
    component.onDestinationSelected('b2');
    component.addProduct(product);
    component.onQuantityChange(0, 3);

    component.onTransfer();

    const data = dialogOpenSpy.calls.mostRecent().args[1].data as ConfirmationDialogData;
    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(ConfirmationDialogComponent);
    expect(data.titleKey).toBe('PRODUCT_TRANSFERS.CONFIRM.TITLE');
    expect(data.messageKey).toBe('PRODUCT_TRANSFERS.CONFIRM.MESSAGE');
    expect(data.messageParams).toEqual({ branch: 'Centro' });
    expect(createTransferSpy).toHaveBeenCalledWith({
      products: [
        {
          productOid: 'p1',
          productName: 'Arroz',
          quantity: 3,
          unitOfMeasureOid: 'uom-kg',
          unitName: 'Kilogramo',
          originBranchOid: 'b1',
          originBranchName: 'Norte',
          destinationBranchOid: 'b2',
          destinationBranchName: 'Centro'
        }
      ]
    });
    expect(successSpy).toHaveBeenCalledWith('Transferencia creada correctamente');
    expect(routerNavigateSpy).not.toHaveBeenCalled();
    expect(component.lines().length).toBe(0);
    expect(component.quantityControl.value).toBe(1);
    expect(component.searchControl.controls.search.value).toBe('');
    expect(component.searchResults().length).toBe(0);
  });

  it('should navigate back only after the cancel dialog is confirmed', () => {
    setup({ sessionBranchOid: 'b1' });
    routerNavigateSpy.calls.reset();

    dialogOpenSpy.and.returnValue({ afterClosed: () => of(false) });
    component.onCancel();
    expect(routerNavigateSpy).not.toHaveBeenCalled();

    dialogOpenSpy.and.returnValue({ afterClosed: () => of(true) });
    component.onCancel();
    expect(routerNavigateSpy).toHaveBeenCalledWith(['/product-transfer']);
  });

  it('should prefill the edit form and submit the replacement lines with the company scope', () => {
    const stored = storedTransfer([
      storedLine({ quantity: 4 }),
      storedLine({ productOid: 'p2', productName: 'Azúcar', quantity: 1 })
    ]);
    setup({ transferId: 't1', selectedCompanyOid: 'company-1', transfer: stored });

    expect(component.isEdit).toBeTrue();
    expect(getTransferByIdSpy).toHaveBeenCalledWith('t1', 'company-1');
    expect(component.lines().length).toBe(2);
    expect(component.lines()[0].quantity).toBe(4);
    expect(component.originBranchName()).toBe('Norte');
    expect(component.destinationBranchName()).toBe('Centro');

    component.removeLine(1);
    component.onTransfer();

    const data = dialogOpenSpy.calls.mostRecent().args[1].data as ConfirmationDialogData;
    expect(data.messageParams).toEqual({ branch: 'Centro' });
    expect(updateTransferSpy).toHaveBeenCalledWith(
      't1',
      {
        products: [
          {
            productOid: 'p1',
            productName: 'Arroz',
            quantity: 4,
            unitOfMeasureOid: 'uom-kg',
            unitName: 'Kilogramo',
            originBranchOid: 'b1',
            originBranchName: 'Norte',
            destinationBranchOid: 'b2',
            destinationBranchName: 'Centro'
          }
        ]
      },
      'company-1'
    );
    expect(createTransferSpy).not.toHaveBeenCalled();
    expect(successSpy).toHaveBeenCalledWith('Transferencia actualizada correctamente');
    expect(routerNavigateSpy).toHaveBeenCalledWith(['/product-transfer']);
  });
});
