import { ComponentFixture, fakeAsync, flush, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { By } from '@angular/platform-browser';
import { EventEmitter } from '@angular/core';
import { of } from 'rxjs';
import { MatSelect } from '@angular/material/select';
import { PageEvent } from '@angular/material/paginator';
import { ADAPTER_PROVIDERS } from '@core/adapters/adapters.providers';
import { ProductsComponent } from './products.component';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { ProductFormPayload } from '@core/application/dto/product-request.dto';
import { ProductPage } from '@core/application/dto/product-page.dto';
import { Product } from '@core/domain/models/product.model';
import { Company } from '@core/domain/models/company.model';
import { Branch } from '@core/domain/models/branch.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { PRODUCTS_URL } from '@core/config/api-routes.constants';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Coverage for the root-only company selector on the products page.
 *
 * A root session carries no company claim, so it must pick a company
 * explicitly before any product can be listed: the backend rejects an
 * unscoped read. Every other session is already scoped by its own token and
 * must neither see the selector nor send the parameter.
 */
describe('ProductsComponent', () => {
  let component: ProductsComponent;
  let fixture: ComponentFixture<ProductsComponent>;
  let httpTesting: HttpTestingController;
  let isRoot: boolean;

  const sampleProducts: Product[] = [
    {
      id: '1',
      name: 'Ceviche',
      description: 'Fish dish',
      unitOfMeasures: ['uom-lt'],
      packSize: 12,
      stock: 500,
      code: 'P001',
      barcode: '7501234567890',
      realCost: 8,
      unitRealCost: 8,
      unitPublicCost: 15,
      urlPhoto: '',
      isActive: true,
      branches: [
        { branchOid: 'b1', branchName: 'Bodega', quantity: 450 },
        { branchOid: 'b2', branchName: 'Tienda', quantity: 50 }
      ] },
    {
      id: '2',
      name: 'Arroz con pollo',
      description: 'Rice with chicken',
      unitOfMeasures: ['uom-kg'],
      stock: 0,
      code: 'P002',
      realCost: 6,
      unitRealCost: 6,
      unitPublicCost: 12,
      urlPhoto: '',
      isActive: true,
      branches: [{ branchOid: 'b1', branchName: 'Bodega', quantity: 0 }] }
  ];

  const sampleCompanies: Company[] = [
    { id: 'company-1', name: 'Acme', isActive: true, isDeleted: false },
    { id: 'company-2', name: 'Globex', isActive: true, isDeleted: false }
  ];

  const sampleBranches: Branch[] = [
    { id: 'b1', name: 'Bodega', isDelete: false, isActive: true },
    { id: 'b2', name: 'Tienda', isDelete: false, isActive: true }
  ];

  const permissionMock = {
    isRoot: jasmine.createSpy('isRoot').and.callFake(() => isRoot),
    hasAccessByLink: jasmine.createSpy('hasAccessByLink').and.returnValue(of(true))
  };

  beforeEach(async () => {
    isRoot = false;

    await TestBed.configureTestingModule({
      imports: [ProductsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        { provide: PermissionService, useValue: permissionMock },
        ...ADAPTER_PROVIDERS
      ]
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    TestBed.inject(CompanySelectionService).select(null);
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
  });

  function createComponent(): void {
    fixture = TestBed.createComponent(ProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function pageRequest() {
    return httpTesting.expectOne(
      (req) => req.method === 'GET' && req.url === `${PRODUCTS_URL}/page`
    );
  }

  function flushProducts(
    data: Product[],
    metadata: Partial<Pick<ProductPage, 'page' | 'size' | 'totalElements' | 'totalPages'>> = {}
  ): void {
    const request = pageRequest();
    expect(request.request.params.get('companyOid')).toBe(component.companyOid());

    const page = metadata.page ?? component.pageIndex();
    const size = metadata.size ?? component.pageSize();
    const totalElements = metadata.totalElements ?? data.length;
    const totalPages = metadata.totalPages ?? (size > 0 ? Math.ceil(totalElements / size) : 0);

    request.flush({
      status: 200,
      message: 'OK',
      data: { content: data, page, size, totalElements, totalPages }
    } satisfies ApiResponse<ProductPage>);
    fixture.detectChanges();
  }

  function flushCompanies(data: Company[]): void {
    const request = httpTesting.expectOne((req) => req.url.endsWith('/companies/active'));
    request.flush({ status: 200, message: 'OK', data } satisfies ApiResponse<Company[]>);
    fixture.detectChanges();
  }

  function flushBranches(data: Branch[]): void {
    const request = httpTesting.expectOne(
      (req) => req.method === 'GET' && req.url.endsWith('/branch')
    );
    expect(request.request.params.get('companyOid')).toBe(component.companyOid());
    request.flush({ status: 200, message: 'OK', data } satisfies ApiResponse<Branch[]>);
    fixture.detectChanges();
  }

  it('should create', () => {
    createComponent();

    expect(component).toBeTruthy();
  });

  describe('non-root session', () => {
    it('should load the first products page on init without requesting the company catalog', () => {
      createComponent();

      expect(httpTesting.match((req) => req.url.endsWith('/companies/active')).length).toBe(0);

      const request = pageRequest();
      expect(request.request.url).toBe(`${PRODUCTS_URL}/page`);
      expect(request.request.params.get('page')).toBe('0');
      expect(request.request.params.get('size')).toBe(String(GENERAL_CONSTANTS.PAGINATION.PAGE_SIZE));

      request.flush({
        status: 200,
        message: 'OK',
        data: { content: sampleProducts, page: 0, size: 10, totalElements: 2, totalPages: 1 }
      } satisfies ApiResponse<ProductPage>);
      fixture.detectChanges();

      expect(component.products().length).toBe(2);
      expect(component.totalElements()).toBe(2);
    });

    it('should not render the company selector', () => {
      createComponent();
      flushProducts(sampleProducts);

      expect(component.canSelectCompany).toBeFalse();
      expect(fixture.nativeElement.querySelector('.company-selector')).toBeNull();
    });

    it('should debounce the search term and reload the first page', fakeAsync(() => {
      createComponent();
      flushProducts(sampleProducts, { totalElements: 20, totalPages: 2 });
      component.pageIndex.set(1);

      component.searchControl.setValue('ceviche');
      tick(GENERAL_CONSTANTS.SEARCH.DEBOUNCE_MS);

      const request = pageRequest();
      expect(request.request.params.get('name')).toBe('ceviche');
      expect(request.request.params.get('page')).toBe('0');

      request.flush({
        status: 200,
        message: 'OK',
        data: { content: [sampleProducts[0]], page: 0, size: 10, totalElements: 1, totalPages: 1 }
      } satisfies ApiResponse<ProductPage>);
      fixture.detectChanges();

      expect(component.products().map((product) => product.name)).toEqual(['Ceviche']);
      expect(component.totalElements()).toBe(1);
      flush();
    }));

    it('should render the pack size when the product declares one', () => {
      createComponent();
      flushProducts(sampleProducts);

      expect(fixture.nativeElement.textContent).toContain('PRODUCTS.CARDS.PACK_SIZE');
    });

    it('should render the barcode when the product declares one', () => {
      createComponent();
      flushProducts(sampleProducts);

      expect(fixture.nativeElement.textContent).toContain('PRODUCTS.CARDS.BARCODE');
      expect(fixture.nativeElement.textContent).toContain('7501234567890');
    });

    it('should render only the branches where the product has stock', () => {
      createComponent();
      flushProducts(sampleProducts);

      expect(fixture.nativeElement.textContent).toContain('Bodega: 450');
      expect(fixture.nativeElement.textContent).toContain('Tienda: 50');
      expect(fixture.nativeElement.textContent).not.toContain('Bodega: 0');
    });

    it('should request server-side sorting by price and toggle the direction', () => {
      createComponent();
      flushProducts(sampleProducts);

      component.setSort('price');
      let request = pageRequest();
      expect(request.request.params.get('sortBy')).toBe('price');
      expect(request.request.params.get('sortDirection')).toBe('asc');
      expect(request.request.params.get('page')).toBe('0');

      request.flush({
        status: 200,
        message: 'OK',
        data: {
          content: [sampleProducts[1], sampleProducts[0]],
          page: 0,
          size: 10,
          totalElements: 2,
          totalPages: 1
        }
      } satisfies ApiResponse<ProductPage>);
      fixture.detectChanges();
      expect(component.products()[0].name).toBe('Arroz con pollo');

      component.setSort('price');
      request = pageRequest();
      expect(request.request.params.get('sortDirection')).toBe('desc');

      request.flush({
        status: 200,
        message: 'OK',
        data: {
          content: [sampleProducts[0], sampleProducts[1]],
          page: 0,
          size: 10,
          totalElements: 2,
          totalPages: 1
        }
      } satisfies ApiResponse<ProductPage>);
      fixture.detectChanges();
      expect(component.products()[0].name).toBe('Ceviche');
    });

    it('should load the page requested by the paginator', () => {
      createComponent();
      flushProducts(sampleProducts, { totalElements: 25, totalPages: 3 });

      component.onPage({
        length: 25,
        pageIndex: 1,
        pageSize: 20,
        previousPageIndex: 0
      } as PageEvent);

      const request = pageRequest();
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('size')).toBe('20');

      request.flush({
        status: 200,
        message: 'OK',
        data: {
          content: [sampleProducts[0]],
          page: 1,
          size: 20,
          totalElements: 25,
          totalPages: 2
        }
      } satisfies ApiResponse<ProductPage>);
      fixture.detectChanges();

      expect(component.pageIndex()).toBe(1);
      expect(component.pageSize()).toBe(20);
      expect(component.products().length).toBe(1);
    });
  });

  describe('root session', () => {
    beforeEach(() => {
      isRoot = true;
    });

    it('should request active companies and defer the product load until one is picked', () => {
      createComponent();

      const request = httpTesting.expectOne((req) => req.url.endsWith('/companies/active'));
      request.flush({
        status: 200,
        message: 'OK',
        data: sampleCompanies
      } satisfies ApiResponse<Company[]>);

      expect(httpTesting.match((req) => req.url === `${PRODUCTS_URL}/page`).length).toBe(0);
      expect(component.products()).toEqual([]);
      expect(component.totalElements()).toBe(0);
    });

    it('should render the selector and hold the active companies as its options', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      expect(fixture.nativeElement.querySelector('.company-selector')).not.toBeNull();
      expect(component.companies().length).toBe(2);
      expect(component.companies()[0].name).toBe('Acme');
      expect(component.companies()[1].name).toBe('Globex');
    });

    it('should bind the selected company to the selector', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-1');
      fixture.detectChanges();

      const select: MatSelect = fixture.debugElement
        .query(By.directive(MatSelect))
        .componentInstance;
      expect(select.value).toBe('company-1');
    });

    it('should reload products scoped to the selected company', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-2');
      fixture.detectChanges();
      flushProducts(sampleProducts);

      expect(component.products().length).toBe(2);
    });

    it('should show the products of the selected company only', () => {
      createComponent();
      flushCompanies(sampleCompanies);
      component.onCompanySelected('company-1');
      fixture.detectChanges();
      flushProducts([sampleProducts[1], sampleProducts[0]]);

      expect(component.products().length).toBe(2);
      expect(component.products()[0].name).toBe('Arroz con pollo');
      expect(component.products()[1].name).toBe('Ceviche');
    });

    it('should inherit a previously selected company and load its products immediately', () => {
      TestBed.inject(CompanySelectionService).select('company-1');
      createComponent();

      expect(component.companyOid()).toBe('company-1');

      flushCompanies(sampleCompanies);
      flushProducts(sampleProducts);

      expect(component.products().length).toBe(2);
    });

    it('should persist the selected company for the other pages to inherit', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-2');
      fixture.detectChanges();

      expect(TestBed.inject(CompanySelectionService).companyOid()).toBe('company-2');
    });

    it('should send the selected company when creating a product', () => {
      createComponent();
      flushCompanies(sampleCompanies);
      component.onCompanySelected('company-1');
      fixture.detectChanges();
      flushProducts(sampleProducts);

      const formSubmit = new EventEmitter<ProductFormPayload>();
      spyOn(component['dialog'], 'open').and.returnValue({
        componentInstance: { formSubmit }
      } as never);

      component.openCreateDialog();
      flushBranches(sampleBranches);
      formSubmit.emit({
        name: 'Empanada',
        description: 'Baked pastry',
        unitOfMeasures: ['uom-lt'],
        stock: 5,
        realCost: 2,
        unitRealCost: 2,
        unitPublicCost: 6
      });

      const request = httpTesting.expectOne((req) => req.method === 'POST' && req.url.includes(PRODUCTS_URL));
      expect(request.request.body.companyOid).toBe('company-1');
      request.flush({ status: 200, message: 'OK', data: sampleProducts[0] } satisfies ApiResponse<Product>);
      fixture.detectChanges();
    });

    it('should update a product of the selected company without leaking the company', () => {
      createComponent();
      flushCompanies(sampleCompanies);
      component.onCompanySelected('company-1');
      fixture.detectChanges();
      flushProducts(sampleProducts);

      const formSubmit = new EventEmitter<ProductFormPayload>();
      spyOn(component['dialog'], 'open').and.returnValue({
        componentInstance: { formSubmit },
        afterClosed: () => of(true)
      } as never);

      component.openEditDialog(sampleProducts[0]);
      flushBranches(sampleBranches);
      formSubmit.emit({
        name: 'Ceviche',
        description: 'Fish dish',
        unitOfMeasures: ['uom-lt'],
        stock: 9,
        realCost: 8,
        unitRealCost: 8,
        unitPublicCost: 15
      });

      const request = httpTesting.expectOne((req) => req.method === 'PUT' && req.url.includes(`/products/${sampleProducts[0].id}`));
      expect(request.request.body.companyOid).toBeUndefined();
      request.flush({ status: 200, message: 'OK', data: sampleProducts[0] } satisfies ApiResponse<Product>);
      fixture.detectChanges();
    });
  });
});
