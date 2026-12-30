import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { of } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { ADAPTER_PROVIDERS } from '@core/adapters/adapters.providers';
import { SalesHistoryComponent } from './sales-history.component';
import { PermissionService } from '@core/application/permissions/permission.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { Sale, SaleHistorySummary } from '@core/domain/models/sale.model';
import { SalePage } from '@core/application/dto/sale-page.dto';
import { Company } from '@core/domain/models/company.model';
import { Branch } from '@core/domain/models/branch.model';
import { NotificationService } from '@core/application/notifications/notification.service';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { SALES_HISTORY_CONSTANTS } from './sales-history.constants';

/**
 * Regression coverage for the sales history loading flow, the reduced card
 * fields, the root-only company selector and the server-side pagination and
 * product search.
 *
 * A root session carries no company claim, so it must pick a company before
 * the history can be queried: the backend rejects an unscoped read. Every
 * other session is already scoped by its own token and must neither see the
 * selector nor send the parameter.
 */
describe('SalesHistoryComponent', () => {
  let component: SalesHistoryComponent;
  let fixture: ComponentFixture<SalesHistoryComponent>;
  let httpTesting: HttpTestingController;
  let isRoot: boolean;
  let isAdmin: boolean;

  const sampleSales: Sale[] = [
    {
      id: 'sale-1',
      saleNumber: 1,
      products: [
        {
          productOid: 'product-1',
          productName: 'Ceviche',
          quantity: 2,
          unitOfMeasureOid: 'uom-1',
          unitOfMeasureName: 'Unidad',
          unitOfMeasureAbbrev: 'u',
          partialPrice: 18,
          promotions: []
        }
      ],
      userOid: 'user-1',
      totalCost: 8,
      originalTotalPrice: 20,
      totalSalePrice: 18,
      saleDate: '2026-09-15T12:00:00.000',
      notes: '',
      createdDate: '2026-09-15T12:00:00.000',
      updatedDate: '2026-09-15T12:00:00.000'
    },
    {
      id: 'sale-2',
      saleNumber: 2,
      products: [
        {
          productOid: 'product-2',
          productName: 'Arroz con pollo',
          quantity: 1,
          partialPrice: 7,
          promotions: []
        },
        {
          productOid: 'product-3',
          productName: 'Chicha',
          quantity: 2,
          partialPrice: 5,
          promotions: []
        }
      ],
      userOid: 'user-1',
      totalCost: 6,
      originalTotalPrice: 12,
      totalSalePrice: 12,
      saleDate: '2026-09-15T13:00:00.000',
      notes: '',
      createdDate: '2026-09-15T13:00:00.000',
      updatedDate: '2026-09-15T13:00:00.000'
    }
  ];

  const sampleCompanies: Company[] = [
    { id: 'company-1', name: 'Acme', isActive: true, isDeleted: false },
    { id: 'company-2', name: 'Globex', isActive: true, isDeleted: false }
  ];

  const sampleSummary: SaleHistorySummary = {
    totalSales: 2,
    totalRevenue: 30,
    totalCost: 14,
    grossProfit: 16,
    totalExpenses: 5,
    netProfit: 11
  };

  const permissionMock = {
    isRoot: jasmine.createSpy('isRoot').and.callFake(() => isRoot),
    isAdminOrRoot: jasmine.createSpy('isAdminOrRoot').and.callFake(() => isAdmin || isRoot),
    hasAccessByLink: jasmine.createSpy('hasAccessByLink').and.returnValue(of(true))
  };

  beforeEach(async () => {
    isRoot = false;
    isAdmin = false;

    await TestBed.configureTestingModule({
      imports: [SalesHistoryComponent],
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
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
  });

  function createComponent(): void {
    fixture = TestBed.createComponent(SalesHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function toPage(data: Sale[], overrides: Partial<SalePage> = {}): SalePage {
    return {
      content: data,
      size: 10,
      hasNext: false,
      hasPrevious: false,
      nextCursor: null,
      previousCursor: null,
      ...overrides
    };
  }

  function flushSales(
    data: Sale[],
    summary: SaleHistorySummary = sampleSummary,
    page: SalePage = toPage(data)
  ): void {
    const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
    expect(request.request.method).toEqual('GET');
    request.flush({
      status: 200,
      message: 'OK',
      data: page
    } satisfies ApiResponse<SalePage>);

    const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
    expect(summaryRequest.request.method).toEqual('GET');
    summaryRequest.flush({
      status: 200,
      message: 'OK',
      data: summary
    } satisfies ApiResponse<SaleHistorySummary>);

    fixture.detectChanges();
  }

  function flushSummary(summary: SaleHistorySummary = sampleSummary): void {
    const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
    expect(summaryRequest.request.method).toEqual('GET');
    summaryRequest.flush({
      status: 200,
      message: 'OK',
      data: summary
    } satisfies ApiResponse<SaleHistorySummary>);

    fixture.detectChanges();
  }

  function flushPage(request: TestRequest, page: SalePage, summaryRequest?: TestRequest): void {
    expect(request.request.method).toEqual('GET');
    request.flush({ status: 200, message: 'OK', data: page } satisfies ApiResponse<SalePage>);
    if (summaryRequest) {
      summaryRequest.flush({
        status: 200,
        message: 'OK',
        data: sampleSummary
      } satisfies ApiResponse<SaleHistorySummary>);
      fixture.detectChanges();
    } else {
      flushSummary();
    }
  }

  function flushCompanies(data: Company[]): void {
    const request = httpTesting.expectOne((req) => req.url.endsWith('/companies/active'));
    request.flush({ status: 200, message: 'OK', data } satisfies ApiResponse<Company[]>);
    fixture.detectChanges();
  }

  function branchPayload(id: string, name: string): Branch {
    return { id, name, isActive: true, isDelete: false };
  }

  function flushBranches(data: Branch[]): TestRequest {
    const request = httpTesting.expectOne((req) => req.url.includes('/branch/active'));
    expect(request.request.method).toEqual('GET');
    request.flush({ status: 200, message: 'OK', data } satisfies ApiResponse<Branch[]>);
    fixture.detectChanges();
    return request;
  }

  describe('non-root session', () => {
    it('should create', () => {
      createComponent();
      expect(component).toBeTruthy();
    });

    it('should request the first sales page on init without the company scope', () => {
      createComponent();

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.method).toEqual('GET');
      expect(request.request.urlWithParams).toMatch(/startDate=\d{4}-\d{2}-\d{2}/);
      expect(request.request.urlWithParams).toMatch(/endDate=\d{4}-\d{2}-\d{2}/);
      expect(request.request.params.get('size')).toBe('10');
      expect(request.request.params.get('direction')).toBe('next');
      expect(request.request.params.has('cursor')).toBeFalse();
      expect(request.request.params.has('companyOid')).toBeFalse();
      expect(request.request.params.has('branchOid')).toBeFalse();
      expect(httpTesting.match((req) => req.url.endsWith('/companies/active')).length).toBe(0);
      expect(httpTesting.match((req) => req.url.includes('/branch/active')).length).toBe(0);
    });

    it('should not render the company selector', () => {
      createComponent();
      flushSales([]);

      expect(component.canSelectCompany).toBeFalse();
      expect(component.canSelectBranch).toBeFalse();
      expect(fixture.nativeElement.querySelector('.company-selector')).toBeNull();
      expect(fixture.nativeElement.querySelector('.branch-selector')).toBeNull();
    });

    it('should render the sales grid with the product count, final price and details action', () => {
      createComponent();
      flushSales(sampleSales);

      expect(component.sales().length).toBe(2);

      const cards = Array.from(fixture.nativeElement.querySelectorAll('.sale-card')) as HTMLElement[];
      expect(cards.length).toBe(2);

      const firstCardValues = Array.from(cards[0].querySelectorAll('.detail-row .value')).map((value) =>
        value.textContent?.trim()
      );
      const secondCardValues = Array.from(cards[1].querySelectorAll('.detail-row .value')).map((value) =>
        value.textContent?.trim()
      );

      // Only the product count, final price and date are rendered.
      expect(cards[0].querySelectorAll('.detail-row').length).toBe(3);
      expect(firstCardValues[0]).toBe('1');
      expect(secondCardValues[0]).toBe('2');
      expect(cards[0].querySelector('.sale-footer button')).not.toBeNull();
    });

    it('should not render hidden cost or profit fields', () => {
      createComponent();
      flushSales(sampleSales);

      const grid = fixture.nativeElement.querySelector('.sales-grid') as HTMLElement;
      expect(grid.textContent).not.toContain('Costo');
      expect(grid.textContent).not.toContain('Ganancia');
      expect(grid.textContent).not.toContain('Precio Original');
    });

    it('should render the summary box with the totals returned by the backend', () => {
      createComponent();
      flushSales(sampleSales);

      const panel = fixture.nativeElement.querySelector('.summary-panel') as HTMLElement;
      expect(panel).toBeTruthy();
      expect(panel.querySelectorAll('.summary-item').length).toBe(6);
      expect(component.summary()).toEqual(sampleSummary);
    });

    it('should request the summary for the same date range as the sales', () => {
      createComponent();

      const salesRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));

      expect(summaryRequest.request.params.get('startDate')).toBe(
        salesRequest.request.params.get('startDate')
      );
      expect(summaryRequest.request.params.get('endDate')).toBe(
        salesRequest.request.params.get('endDate')
      );
      expect(summaryRequest.request.params.has('companyOid')).toBeFalse();

      const payload = { status: 200, message: 'OK', data: [] };
      salesRequest.flush(payload);
      summaryRequest.flush(payload);
      fixture.detectChanges();
    });

    it('should show the empty state when no sales exist for the range', () => {
      createComponent();
      flushSales([]);

      expect(component.sales().length).toBe(0);
      expect(component.hasNext()).toBeFalse();
      expect(fixture.nativeElement.querySelector('.empty-state')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.sales-grid')).toBeFalsy();
    });

    it('should render the pagination bar when the page has a next cursor', () => {
      createComponent();
      flushSales(
        sampleSales,
        sampleSummary,
        toPage(sampleSales, { hasNext: true, nextCursor: 'cursor-1' })
      );

      expect(component.hasNext()).toBeTrue();
      expect(fixture.nativeElement.querySelector('.pagination-bar')).toBeTruthy();
    });

    it('should send the product name to the backend and reset to the first page', fakeAsync(() => {
      createComponent();
      flushSales(
        sampleSales,
        sampleSummary,
        toPage(sampleSales, { hasNext: true, nextCursor: 'cursor-1' })
      );

      component.goToNextPage();
      const nextRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(nextRequest.request.params.get('cursor')).toBe('cursor-1');
      flushPage(
        nextRequest,
        toPage(sampleSales.slice(0, 1), { hasNext: true, nextCursor: 'cursor-2' })
      );

      component.searchControl.get('search')?.setValue('  ceviche  ');
      tick(SALES_HISTORY_CONSTANTS.SEARCH.DEBOUNCE_MS);

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.get('productName')).toBe('ceviche');
      expect(request.request.params.has('cursor')).toBeFalse();
      expect(request.request.params.get('direction')).toBe('next');
      expect(request.request.params.get('sortBy')).toBe('date');
      expect(request.request.params.get('sortDirection')).toBe('desc');

      flushPage(request, toPage(sampleSales.slice(0, 1)));

      expect(component.sales().length).toBe(1);
      expect(component.sales()[0].id).toBe('sale-1');
      flush();
    }));

    it('should send the next cursor and direction when moving forward', () => {
      createComponent();
      flushSales(
        sampleSales,
        sampleSummary,
        toPage(sampleSales, { hasNext: true, nextCursor: 'cursor-1' })
      );

      component.goToNextPage();

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.get('cursor')).toBe('cursor-1');
      expect(request.request.params.get('direction')).toBe('next');

      flushPage(request, toPage(sampleSales.slice(1)));

      expect(component.hasNext()).toBeFalse();
    });

    it('should send the previous cursor and direction when moving backward', () => {
      createComponent();
      flushSales(
        sampleSales,
        sampleSummary,
        toPage(sampleSales, { hasPrevious: true, previousCursor: 'cursor-0' })
      );

      component.goToPreviousPage();

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.get('cursor')).toBe('cursor-0');
      expect(request.request.params.get('direction')).toBe('previous');

      flushPage(request, toPage(sampleSales));

      expect(component.sales().length).toBe(2);
    });

    it('should restart from the first page when the page size changes', () => {
      createComponent();
      flushSales(
        sampleSales,
        sampleSummary,
        toPage(sampleSales, { hasNext: true, nextCursor: 'cursor-1' })
      );

      component.goToNextPage();
      const nextRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      flushPage(nextRequest, toPage(sampleSales.slice(1), { hasNext: true, nextCursor: 'cursor-2' }));

      component.onPageSizeChange(5);

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.get('size')).toBe('5');
      expect(request.request.params.has('cursor')).toBeFalse();
      expect(request.request.params.get('direction')).toBe('next');

      flushPage(request, toPage(sampleSales.slice(0, 1), { size: 5 }));

      expect(component.pageSize()).toBe(5);
    });

    it('should reset to the first page when the search button is clicked', () => {
      createComponent();
      flushSales(
        sampleSales,
        sampleSummary,
        toPage(sampleSales, { hasNext: true, nextCursor: 'cursor-1' })
      );

      component.goToNextPage();
      const nextRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      flushPage(nextRequest, toPage(sampleSales.slice(1), { hasNext: true, nextCursor: 'cursor-2' }));

      component.onSearch();

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.has('cursor')).toBeFalse();
      expect(request.request.params.get('direction')).toBe('next');

      flushPage(request, toPage(sampleSales));
    });

    it('should open the detail dialog for a sale', () => {
      createComponent();
      flushSales(sampleSales);

      component.openDetails(sampleSales[1]);
      fixture.detectChanges();

      const dialog = TestBed.inject(MatDialog);
      expect(dialog.openDialogs.length).toBe(1);
      dialog.closeAll();
    });
  });

  describe('root session', () => {
    beforeEach(() => {
      isRoot = true;
    });

    it('should request active companies and defer the sales load until one is picked', () => {
      createComponent();

      const request = httpTesting.expectOne((req) => req.url.endsWith('/companies/active'));
      request.flush({
        status: 200,
        message: 'OK',
        data: sampleCompanies
      } satisfies ApiResponse<Company[]>);

      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      expect(httpTesting.match((req) => req.url.includes('/branch/active')).length).toBe(0);
      expect(component.companyOid()).toBeNull();
      expect(fixture.nativeElement.querySelector('.company-selector')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.branch-selector')).toBeNull();
    });

    it('should render the selector and hold the active companies as its options', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      expect(fixture.nativeElement.querySelector('.company-selector')).not.toBeNull();
      expect(component.companies().length).toBe(2);
      expect(component.companies()[0].name).toBe('Acme');
    });

    it('should show the "select a company" prompt before any company is chosen', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      const prompt = fixture.nativeElement.querySelector('.empty-state');
      expect(prompt).toBeTruthy();
      expect(prompt.textContent).toContain('selectCompanyPrompt');
    });

    it('should reload the sales history scoped to the selected company and branch', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-2');
      fixture.detectChanges();

      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);

      const branchRequest = flushBranches([
        branchPayload('branch-1', 'Centro'),
        branchPayload('branch-2', 'Norte')
      ]);
      expect(branchRequest.request.params.get('companyOid')).toBe('company-2');
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);

      component.onBranchSelected('branch-1');
      fixture.detectChanges();

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.get('companyOid')).toBe('company-2');
      expect(request.request.params.get('branchOid')).toBe('branch-1');
      expect(request.request.params.get('direction')).toBe('next');

      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expect(summaryRequest.request.params.get('companyOid')).toBe('company-2');
      expect(summaryRequest.request.params.get('branchOid')).toBe('branch-1');

      flushPage(request, toPage(sampleSales), summaryRequest);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.branch-selector')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.company-selector')).not.toBeNull();
    });

    it('should inherit the company selected in /sales, auto-select its single branch and load the history', () => {
      TestBed.inject(CompanySelectionService).select('company-1');
      createComponent();

      flushCompanies(sampleCompanies);
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);

      const branchRequest = flushBranches([branchPayload('branch-9', 'Única')]);
      expect(branchRequest.request.params.get('companyOid')).toBe('company-1');
      expect(component.branchOid()).toBe('branch-9');

      const request = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(request.request.params.get('companyOid')).toBe('company-1');
      expect(request.request.params.get('branchOid')).toBe('branch-9');

      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expect(summaryRequest.request.params.get('companyOid')).toBe('company-1');
      expect(summaryRequest.request.params.get('branchOid')).toBe('branch-9');

      flushPage(request, toPage(sampleSales), summaryRequest);
    });

    it('should persist a company chosen in the history for the sales page to inherit', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-1');
      fixture.detectChanges();

      expect(TestBed.inject(CompanySelectionService).companyOid()).toBe('company-1');
      flushBranches([]);
      flushSales([]);
    });

    it('should search immediately without branchOid and hide the branch selector when the company has 0 branches', () => {
      TestBed.inject(CompanySelectionService).select('company-1');
      createComponent();
      flushCompanies(sampleCompanies);

      flushBranches([]);
      fixture.detectChanges();

      expect(component.branches().length).toBe(0);
      expect(component.branchOid()).toBeNull();
      expect(fixture.nativeElement.querySelector('.branch-selector')).toBeNull();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(pageRequest.request.params.get('companyOid')).toBe('company-1');
      expect(pageRequest.request.params.has('branchOid')).toBeFalse();
      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expect(summaryRequest.request.params.has('branchOid')).toBeFalse();

      flushPage(pageRequest, toPage(sampleSales), summaryRequest);
    });

    it('should auto-select the only branch and search immediately when the company has 1 branch', () => {
      TestBed.inject(CompanySelectionService).select('company-1');
      createComponent();
      flushCompanies(sampleCompanies);

      flushBranches([branchPayload('branch-only', 'Matriz')]);

      expect(component.branchOid()).toBe('branch-only');
      expect(fixture.nativeElement.querySelector('.branch-selector')).not.toBeNull();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(pageRequest.request.params.get('branchOid')).toBe('branch-only');
      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expect(summaryRequest.request.params.get('branchOid')).toBe('branch-only');
      flushPage(pageRequest, toPage(sampleSales), summaryRequest);
    });

    it('should defer sales requests until a branch is chosen with 2+ branches and reload on branch change', () => {
      TestBed.inject(CompanySelectionService).select('company-1');
      createComponent();
      flushCompanies(sampleCompanies);

      flushBranches([branchPayload('branch-1', 'Centro'), branchPayload('branch-2', 'Norte')]);

      expect(component.branchOid()).toBeNull();
      expect(fixture.nativeElement.querySelector('.branch-selector')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.summary-panel')).toBeNull();
      const prompts = fixture.nativeElement.querySelectorAll('.empty-state');
      expect(prompts.length).toBe(1);
      expect(prompts[0].textContent).toContain('selectBranch');
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      expect(httpTesting.match((req) => req.url.includes('/history-summary')).length).toBe(0);

      component.onSearch();
      fixture.detectChanges();
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      expect(fixture.nativeElement.querySelectorAll('.empty-state').length).toBe(1);

      component.onBranchSelected('branch-2');
      fixture.detectChanges();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(pageRequest.request.params.get('branchOid')).toBe('branch-2');
      expect(pageRequest.request.params.get('companyOid')).toBe('company-1');
      expect(pageRequest.request.params.has('cursor')).toBeFalse();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.branch-prompt')).toBeNull();
      flushPage(pageRequest, toPage(sampleSales));

      component.onBranchSelected('branch-1');
      fixture.detectChanges();

      const nextPageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(nextPageRequest.request.params.get('branchOid')).toBe('branch-1');
      expect(nextPageRequest.request.params.has('cursor')).toBeFalse();
      flushPage(nextPageRequest, toPage(sampleSales.slice(0, 1)));
    });

    it('should clear the branch selection when the company changes and ignore stale branch responses', () => {
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-1');
      fixture.detectChanges();

      component.onCompanySelected('company-2');
      fixture.detectChanges();
      expect(component.branchOid()).toBeNull();
      expect(component.branches()).toEqual([]);
      expect(component.branchesLoaded()).toBeFalse();

      const activeRequests = httpTesting.match((req) => req.url.includes('/branch/active'));
      expect(activeRequests.length).toBe(2);
      const [firstBranchRequest, secondBranchRequest] = activeRequests;
      expect(secondBranchRequest.request.params.get('companyOid')).toBe('company-2');

      secondBranchRequest.flush({
        status: 200,
        message: 'OK',
        data: [branchPayload('branch-2a', 'Sucursal 2')]
      } satisfies ApiResponse<Branch[]>);
      fixture.detectChanges();

      expect(component.branchOid()).toBe('branch-2a');
      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(pageRequest.request.params.get('companyOid')).toBe('company-2');
      expect(pageRequest.request.params.get('branchOid')).toBe('branch-2a');
      flushPage(pageRequest, toPage(sampleSales));

      firstBranchRequest.flush({
        status: 200,
        message: 'OK',
        data: [branchPayload('branch-1a', 'Sucursal 1')]
      } satisfies ApiResponse<Branch[]>);
      fixture.detectChanges();

      expect(component.branchOid()).toBe('branch-2a');
      expect(component.branches().map((branch) => branch.id)).toEqual(['branch-2a']);
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
    });

    it('should stop requesting branches and sales when company selection is cleared', () => {
      TestBed.inject(CompanySelectionService).select('company-1');
      createComponent();
      flushCompanies(sampleCompanies);
      flushBranches([branchPayload('branch-1', 'Centro')]);
      flushSales(sampleSales);

      component.onCompanySelected(null);
      fixture.detectChanges();

      expect(component.branchOid()).toBeNull();
      expect(component.sales()).toEqual([]);
      expect(fixture.nativeElement.querySelector('.branch-selector')).toBeNull();
      expect(httpTesting.match((req) => req.url.includes('/branch/active')).length).toBe(0);
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      const prompt = fixture.nativeElement.querySelector('.empty-state');
      expect(prompt.textContent).toContain('selectCompanyPrompt');
    });
  });

  describe('admin session (non-root)', () => {
    beforeEach(() => {
      isAdmin = true;
    });

    it('should show only the branch selector, request branches without companyOid and auto-select 1 branch', () => {
      createComponent();

      expect(httpTesting.match((req) => req.url.endsWith('/companies/active')).length).toBe(0);
      const branchRequest = httpTesting.expectOne((req) => req.url.includes('/branch/active'));
      expect(branchRequest.request.params.has('companyOid')).toBeFalse();
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);

      branchRequest.flush({
        status: 200,
        message: 'OK',
        data: [branchPayload('branch-1', 'Matriz')]
      } satisfies ApiResponse<Branch[]>);
      fixture.detectChanges();

      expect(component.canSelectCompany).toBeFalse();
      expect(component.canSelectBranch).toBeTrue();
      expect(component.branchOid()).toBe('branch-1');
      expect(fixture.nativeElement.querySelector('.company-selector')).toBeNull();
      expect(fixture.nativeElement.querySelector('.branch-selector')).not.toBeNull();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(pageRequest.request.params.get('branchOid')).toBe('branch-1');
      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expect(summaryRequest.request.params.get('branchOid')).toBe('branch-1');
      expect(summaryRequest.request.params.has('companyOid')).toBeFalse();
      flushPage(pageRequest, toPage(sampleSales), summaryRequest);
    });

    it('should search immediately without branchOid and hide the selector when admin company has 0 branches', () => {
      createComponent();
      flushBranches([]);

      expect(fixture.nativeElement.querySelector('.branch-selector')).toBeNull();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(pageRequest.request.params.has('branchOid')).toBeFalse();
      flushPage(pageRequest, toPage(sampleSales));
    });

    it('should gate sales until branch selection and clear results when selection is cleared', () => {
      createComponent();
      flushBranches([branchPayload('branch-1', 'Uno'), branchPayload('branch-2', 'Dos')]);

      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      expect(fixture.nativeElement.querySelector('.branch-prompt')).not.toBeNull();

      component.onBranchSelected('branch-2');
      fixture.detectChanges();
      const firstPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(firstPage.request.params.get('branchOid')).toBe('branch-2');
      flushPage(firstPage, toPage(sampleSales));

      component.onBranchSelected(null);
      fixture.detectChanges();

      expect(component.branchOid()).toBeNull();
      expect(component.sales()).toEqual([]);
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      expect(fixture.nativeElement.querySelector('.branch-prompt')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.summary-panel')).toBeNull();
    });

    it('should fail closed and notify when loading branches fails', () => {
      const notifySpy = spyOn(TestBed.inject(NotificationService), 'error');
      createComponent();

      const branchRequest = httpTesting.expectOne((req) => req.url.includes('/branch/active'));
      branchRequest.flush(
        { status: 500, message: 'Error', data: null },
        { status: 500, statusText: 'Server Error' }
      );
      fixture.detectChanges();

      expect(notifySpy).toHaveBeenCalledWith('sales.errorLoadingBranches');
      expect(component.branchesLoaded()).toBeFalse();
      expect(component.sales()).toEqual([]);
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
      expect(httpTesting.match((req) => req.url.includes('/history-summary')).length).toBe(0);
    });
  });

  describe('branch scope options ("Todas" and "Sin sucursal asignada")', () => {
    const allOption = SALES_HISTORY_CONSTANTS.BRANCH_SELECTION.ALL;
    const withoutBranchOption = SALES_HISTORY_CONSTANTS.BRANCH_SELECTION.WITHOUT_BRANCH;

    function expectScopeParams(
      request: TestRequest,
      expected: { branchOid?: string; allBranches?: boolean; withoutBranch?: boolean }
    ): void {
      const params = request.request.params;
      expect(params.get('branchOid')).toBe(expected.branchOid ?? null);
      expect(params.has('branchOid')).toBe(expected.branchOid !== undefined);
      expect(params.get('allBranches')).toBe(expected.allBranches ? 'true' : null);
      expect(params.get('withoutBranch')).toBe(expected.withoutBranch ? 'true' : null);
    }

    it('renders "Todas" and "Sin sucursal asignada" before the active branches in the selector', () => {
      isAdmin = true;
      createComponent();
      flushBranches([branchPayload('branch-1', 'Centro'), branchPayload('branch-2', 'Norte')]);
      fixture.detectChanges();

      spyOn(component.i18nService, 'translate').and.callFake((key: string) => {
        const labels: Record<string, string> = {
          'sales.allBranches': 'Todas',
          'sales.withoutBranch': 'Sin sucursal asignada'
        };
        return labels[key] ?? key;
      });
      fixture.detectChanges();

      const trigger = fixture.nativeElement.querySelector('.branch-selector mat-select .mat-mdc-select-trigger');
      trigger.click();
      fixture.detectChanges();

      const labels = Array.from(document.querySelectorAll('mat-option')).map(
        (option) => option.textContent?.trim()
      );
      expect(labels).toEqual(['Todas', 'Sin sucursal asignada', 'Centro', 'Norte']);

      trigger.click();
      fixture.detectChanges();
    });

    it('sends allBranches=true without branchOid on page and summary when choosing "Todas"', () => {
      isAdmin = true;
      createComponent();
      flushBranches([branchPayload('branch-1', 'Centro'), branchPayload('branch-2', 'Norte')]);

      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);

      component.onBranchSelected(allOption);
      fixture.detectChanges();

      expect(component.branchOid()).toBe(allOption);
      expect(fixture.nativeElement.querySelector('.branch-prompt')).toBeNull();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expectScopeParams(pageRequest, { allBranches: true });
      expectScopeParams(summaryRequest, { allBranches: true });
      expect(pageRequest.request.params.has('cursor')).toBeFalse();
      flushPage(pageRequest, toPage(sampleSales), summaryRequest);
    });

    it('sends withoutBranch=true without branchOid on page and summary when choosing "Sin sucursal asignada"', () => {
      isAdmin = true;
      createComponent();
      flushBranches([branchPayload('branch-1', 'Centro'), branchPayload('branch-2', 'Norte')]);

      component.onBranchSelected(withoutBranchOption);
      fixture.detectChanges();

      const pageRequest = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      const summaryRequest = httpTesting.expectOne((req) => req.url.includes('/history-summary'));
      expectScopeParams(pageRequest, { withoutBranch: true });
      expectScopeParams(summaryRequest, { withoutBranch: true });
      flushPage(pageRequest, toPage(sampleSales.slice(0, 1)), summaryRequest);
    });

    it('switches between special options and branches clearing previous flags and cursors', () => {
      isAdmin = true;
      createComponent();
      flushBranches([branchPayload('branch-1', 'Centro')]);

      const initialPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(initialPage, { branchOid: 'branch-1' });
      flushPage(
        initialPage,
        toPage(sampleSales, { hasNext: true, nextCursor: 'cursor-2' })
      );

      component.goToNextPage();
      fixture.detectChanges();
      const cursorPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expect(cursorPage.request.params.get('cursor')).toBe('cursor-2');
      flushPage(cursorPage, toPage(sampleSales.slice(1), { hasNext: false, nextCursor: null }));

      component.onBranchSelected(allOption);
      fixture.detectChanges();
      const allPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(allPage, { allBranches: true });
      expect(allPage.request.params.has('cursor')).toBeFalse();
      flushPage(allPage, toPage(sampleSales));

      component.onBranchSelected(withoutBranchOption);
      fixture.detectChanges();
      const legacyPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(legacyPage, { withoutBranch: true });
      flushPage(legacyPage, toPage(sampleSales.slice(0, 1)));

      component.onBranchSelected('branch-1');
      fixture.detectChanges();
      const branchPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(branchPage, { branchOid: 'branch-1' });
      flushPage(branchPage, toPage(sampleSales));
    });

    it('clears the special selection when the company changes for root', () => {
      isRoot = true;
      createComponent();
      flushCompanies(sampleCompanies);

      component.onCompanySelected('company-1');
      fixture.detectChanges();
      flushBranches([branchPayload('branch-1', 'Centro'), branchPayload('branch-2', 'Norte')]);

      component.onBranchSelected(allOption);
      fixture.detectChanges();
      const allPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(allPage, { allBranches: true });
      flushPage(allPage, toPage(sampleSales));

      component.onCompanySelected('company-2');
      fixture.detectChanges();
      expect(component.branchOid()).toBeNull();

      flushBranches([branchPayload('branch-3', 'Sur'), branchPayload('branch-4', 'Este')]);
      expect(component.branchOid()).toBeNull();
      expect(httpTesting.match((req) => req.url.includes('/date-range/page')).length).toBe(0);
    });

    it('never sends scope flags or branchOid for non-admin non-root even if selected programmatically', () => {
      createComponent();

      const initialPage = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(initialPage, {});
      flushPage(initialPage, toPage(sampleSales));

      component.onBranchSelected(allOption);
      fixture.detectChanges();
      const afterAll = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(afterAll, {});
      flushPage(afterAll, toPage(sampleSales));

      component.onBranchSelected(withoutBranchOption);
      fixture.detectChanges();
      const afterWithout = httpTesting.expectOne((req) => req.url.includes('/date-range/page'));
      expectScopeParams(afterWithout, {});
      flushPage(afterWithout, toPage(sampleSales));
    });
  });
});
