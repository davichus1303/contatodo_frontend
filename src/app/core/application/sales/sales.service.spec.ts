import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SalesService } from './sales.service';
import { HTTP_PORT } from '../ports/http.port';
import { Sale, SaleHistorySummary } from '../../domain/models/sale.model';
import { CreateSaleRequest } from '../dto/create-sale-request.dto';
import { SalePage } from '../dto/sale-page.dto';
import { SALES_URL } from '../../config/api-routes.constants';

describe('SalesService', () => {
  let service: SalesService;
  const httpMock = {
    get: jasmine.createSpy('get'),
    post: jasmine.createSpy('post')
  };

  const rawSale = {
    id: ' s1 ',
    saleNumber: 1,
    products: [
      {
        productOid: 'p1',
        productName: 'Arroz',
        quantity: 2,
        unitOfMeasureOid: 'uom-1',
        unitOfMeasureName: 'Unidad',
        unitOfMeasureAbbrev: 'u',
        partialPrice: 30
      }
    ],
    byUserOid: 'u1',
    totalCost: 16,
    originalTotalPrice: 30,
    totalSalePrice: 30,
    saleDate: '2026-08-21T12:00:00',
    notes: '',
    createdDate: '2026-08-21T12:00:00',
    updatedDate: '2026-08-21T12:00:00'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: HTTP_PORT, useValue: httpMock }]
    });
    service = TestBed.inject(SalesService);

    httpMock.get.calls.reset();
    httpMock.post.calls.reset();
  });

  it('should create a sale through a POST and map the response', () => {
    const request: CreateSaleRequest = {
      products: [
        {
          productOid: 'p1',
          quantity: 2,
          unitOfMeasureOid: 'uom-1',
          partialPrice: 30
        }
      ],
      notes: 'primera venta'
    };
    httpMock.post.and.returnValue(of({ status: 200, message: 'OK', data: rawSale }));

    let sale: Sale | undefined;
    service.createSale(request).subscribe((response) => (sale = response.data));

    expect(httpMock.post).toHaveBeenCalledWith(SALES_URL, request);
    expect(sale?.id).toBe('s1');
    expect(sale?.products[0].productOid).toBe('p1');
  });

  it('should fetch today sales and deliver mapped domain sales', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawSale] }));

    let sales: Sale[] = [];
    service.getTodaySales().subscribe((response) => (sales = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(SALES_URL, jasmine.any(Object));
    expect(sales[0].products[0].productName).toBe('Arroz');
  });

  it('should send the companyOid parameter when a company is provided for today sales', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawSale] }));

    service.getTodaySales('company-1').subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      SALES_URL,
      jasmine.objectContaining({ params: jasmine.objectContaining({ companyOid: 'company-1' }) })
    );
  });

  it('should fetch sales by date range from the date-range endpoint', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawSale] }));

    service.getSalesByDateRange(new Date('2026-08-21T00:00:00'), new Date('2026-08-21T23:59:59')).subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/date-range`,
      jasmine.objectContaining({
        params: jasmine.objectContaining({ startDate: '2026-08-21', endDate: '2026-08-21' })
      })
    );
  });

  it('should send the companyOid parameter when a company is provided for the date range', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawSale] }));

    service.getSalesByDateRange(new Date('2026-08-21T00:00:00'), new Date('2026-08-21T23:59:59'), 'company-2').subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/date-range`,
      jasmine.objectContaining({
        params: jasmine.objectContaining({ companyOid: 'company-2' })
      })
    );
  });

  it('should fetch a sales history cursor page with the filter, sort and navigation params', () => {
    const rawPage = {
      content: [rawSale],
      size: 5,
      hasNext: true,
      hasPrevious: false,
      nextCursor: 'cursor-next',
      previousCursor: null
    };
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: rawPage }));

    let page: SalePage | undefined;
    service
      .getSalesHistoryPage({
        companyOid: 'company-2',
        startDate: new Date('2026-08-01T00:00:00'),
        endDate: new Date('2026-08-31T23:59:59'),
        productName: 'ceviche',
        sortBy: 'total',
        sortDirection: 'desc',
        cursor: 'cursor-boundary',
        direction: 'next',
        size: 5
      })
      .subscribe((response) => (page = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/date-range/page`,
      jasmine.objectContaining({
        params: {
          startDate: '2026-08-01',
          endDate: '2026-08-31',
          companyOid: 'company-2',
          branchOid: undefined,
          allBranches: undefined,
          withoutBranch: undefined,
          productName: 'ceviche',
          sortBy: 'total',
          sortDirection: 'desc',
          cursor: 'cursor-boundary',
          direction: 'next',
          size: '5'
        }
      })
    );
    expect(page?.content[0].id).toBe('s1');
    expect(page?.hasNext).toBeTrue();
    expect(page?.nextCursor).toBe('cursor-next');
  });

  it('should emit through the error channel when a sales page violates the contract', () => {
    httpMock.get.and.returnValue(
      of({ status: 200, message: 'OK', data: { content: [rawSale], size: 'nope' } })
    );

    let errored = false;
    service
      .getSalesHistoryPage({
        startDate: new Date('2026-08-01T00:00:00'),
        endDate: new Date('2026-08-31T23:59:59'),
        direction: 'next',
        size: 10
      })
      .subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should fetch the history summary for the date range and map it', () => {
    const rawSummary = {
      totalSales: 2,
      totalRevenue: 30,
      totalCost: 14,
      grossProfit: 16,
      totalExpenses: 5,
      netProfit: 11
    };
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: rawSummary }));

    let summary: SaleHistorySummary | undefined;
    service
      .getHistorySummary(new Date('2026-08-01T00:00:00'), new Date('2026-08-31T23:59:59'), 'company-1')
      .subscribe((response) => (summary = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/history-summary`,
      jasmine.objectContaining({
        params: jasmine.objectContaining({
          startDate: '2026-08-01',
          endDate: '2026-08-31',
          companyOid: 'company-1'
        })
      })
    );
    expect(summary?.netProfit).toBe(11);
    expect(summary?.grossProfit).toBe(16);
  });

  it('should emit through the error channel when the history summary violates the contract', () => {
    httpMock.get.and.returnValue(
      of({ status: 200, message: 'OK', data: { totalSales: 2, netProfit: 'nope' } })
    );

    let errored = false;
    service
      .getHistorySummary(new Date('2026-08-01T00:00:00'), new Date('2026-08-31T23:59:59'))
      .subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should emit through the error channel when a sale violates the contract', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [{ id: '' }] }));

    let errored = false;
    service.getTodaySales().subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should send branchOid on the sales history page when provided', () => {
    httpMock.get.and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: { content: [], size: 10, hasNext: false, hasPrevious: false, nextCursor: null, previousCursor: null }
      })
    );

    service
      .getSalesHistoryPage({
        companyOid: 'company-1',
        branchOid: 'branch-1',
        startDate: new Date('2026-08-01T00:00:00'),
        endDate: new Date('2026-08-31T23:59:59'),
        size: 10
      })
      .subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/date-range/page`,
      jasmine.objectContaining({
        params: jasmine.objectContaining({ companyOid: 'company-1', branchOid: 'branch-1' })
      })
    );
  });

  it('should send branchOid on the history summary when provided', () => {
    httpMock.get.and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: { totalSales: 0, totalRevenue: 0, totalCost: 0, grossProfit: 0, totalExpenses: 0, netProfit: 0 }
      })
    );

    service
      .getHistorySummary(
        new Date('2026-08-01T00:00:00'),
        new Date('2026-08-31T23:59:59'),
        'company-1',
        'branch-2'
      )
      .subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/history-summary`,
      jasmine.objectContaining({
        params: jasmine.objectContaining({ companyOid: 'company-1', branchOid: 'branch-2' })
      })
    );
  });

  it('should leave branchOid undefined on summary and page when omitted', () => {
    httpMock.get.and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: { totalSales: 0, totalRevenue: 0, totalCost: 0, grossProfit: 0, totalExpenses: 0, netProfit: 0 }
      })
    );

    service
      .getHistorySummary(new Date('2026-08-01T00:00:00'), new Date('2026-08-31T23:59:59'), 'company-1')
      .subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/history-summary`,
      jasmine.objectContaining({
        params: jasmine.objectContaining({ branchOid: undefined })
      })
    );
  });

  it('should send branchOid on today sales and date range when provided', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawSale] }));

    service.getTodaySales('company-1', 'branch-1').subscribe();
    service
      .getSalesByDateRange(
        new Date('2026-08-21T00:00:00'),
        new Date('2026-08-21T23:59:59'),
        'company-1',
        'branch-1'
      )
      .subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(
      SALES_URL,
      jasmine.objectContaining({ params: jasmine.objectContaining({ branchOid: 'branch-1' }) })
    );
    expect(httpMock.get).toHaveBeenCalledWith(
      `${SALES_URL}/date-range`,
      jasmine.objectContaining({ params: jasmine.objectContaining({ branchOid: 'branch-1' }) })
    );
  });

  it('should send enabled scope flags without branchOid and omit disabled flags on today and date-range', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawSale] }));

    service.getTodaySales('company-1', undefined, true, false).subscribe();
    service.getSalesByDateRange(
      new Date('2026-08-21T00:00:00'),
      new Date('2026-08-21T23:59:59'),
      'company-1',
      undefined,
      false,
      true
    ).subscribe();

    const todayParams = httpMock.get.calls.argsFor(0)[1].params;
    expect(todayParams.allBranches).toBe('true');
    expect(todayParams.withoutBranch).toBeUndefined();
    expect(todayParams.branchOid).toBeUndefined();

    const rangeParams = httpMock.get.calls.argsFor(1)[1].params;
    expect(rangeParams.allBranches).toBeUndefined();
    expect(rangeParams.withoutBranch).toBe('true');
    expect(rangeParams.branchOid).toBeUndefined();
  });

  it('should send enabled scope flags and omit disabled flags on history page and summary', () => {
    const rawPage = { content: [], size: 10, hasNext: false, hasPrevious: false, nextCursor: null, previousCursor: null };
    const rawSummary = { totalSales: 0, totalRevenue: 0, totalCost: 0, grossProfit: 0, totalExpenses: 0, netProfit: 0 };
    httpMock.get.and.returnValues(
      of({ status: 200, message: 'OK', data: rawPage }),
      of({ status: 200, message: 'OK', data: rawSummary })
    );

    service.getSalesHistoryPage({
      companyOid: 'company-1',
      allBranches: true,
      withoutBranch: false,
      startDate: new Date('2026-08-01T00:00:00'),
      endDate: new Date('2026-08-31T23:59:59'),
      size: 10
    }).subscribe();
    service.getHistorySummary(
      new Date('2026-08-01T00:00:00'),
      new Date('2026-08-31T23:59:59'),
      'company-1',
      undefined,
      false,
      true
    ).subscribe();

    const pageParams = httpMock.get.calls.argsFor(0)[1].params;
    expect(pageParams.allBranches).toBe('true');
    expect(pageParams.withoutBranch).toBeUndefined();

    const summaryParams = httpMock.get.calls.argsFor(1)[1].params;
    expect(summaryParams.allBranches).toBeUndefined();
    expect(summaryParams.withoutBranch).toBe('true');
  });
});