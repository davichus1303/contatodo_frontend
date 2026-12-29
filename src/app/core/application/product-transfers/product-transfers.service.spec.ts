import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProductTransfersService } from './product-transfers.service';
import { HTTP_PORT } from '../ports/http.port';
import { PRODUCT_TRANSFERS_URL } from '../../config/api-routes.constants';
import { CreateProductTransferRequest } from '../dto/product-transfer-request.dto';
import { formatDateISO } from '@shared/utils/format.utils';

describe('ProductTransfersService', () => {
  let service: ProductTransfersService;
  const httpMock = {
    get: jasmine.createSpy('get'),
    post: jasmine.createSpy('post'),
    put: jasmine.createSpy('put'),
    delete: jasmine.createSpy('delete')
  };

  const rawTransfer = {
    id: 't1',
    products: [
      {
        productOid: 'p1',
        productName: 'Arroz',
        quantity: 2,
        unitOfMeasureOid: 'uom-kg',
        unitName: 'Kilogramo',
        originBranchOid: 'b1',
        originBranchName: 'Norte',
        destinationBranchOid: 'b2',
        destinationBranchName: 'Centro'
      }
    ],
    isDeleted: false
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: HTTP_PORT, useValue: httpMock }]
    });
    service = TestBed.inject(ProductTransfersService);

    httpMock.get.calls.reset();
    httpMock.post.calls.reset();
    httpMock.put.calls.reset();
    httpMock.delete.calls.reset();
  });

  it('should fetch one page with date range, company, sorting, cursor and size', () => {
    httpMock.get.and.returnValue(
      of({
        status: 200,
        message: 'OK',
        data: {
          content: [rawTransfer],
          size: 10,
          hasNext: false,
          hasPrevious: false,
          nextCursor: null,
          previousCursor: null
        }
      })
    );

    let page: { content: { id: string }[] } | undefined;
    const selectedDate = new Date();
    selectedDate.setDate(selectedDate.getDate() - 1);
    service
      .getTransfersPage({
        startDate: selectedDate,
        endDate: selectedDate,
        companyOid: 'c1',
        cursor: 'cursor',
        direction: 'next',
        size: 10
      })
      .subscribe((response) => (page = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCT_TRANSFERS_URL}/page`, {
      params: {
        companyOid: 'c1',
        startDate: formatDateISO(selectedDate),
        endDate: formatDateISO(selectedDate),
        sortBy: 'date',
        sortDirection: 'desc',
        cursor: 'cursor',
        direction: 'next',
        size: '10'
      }
    });
    expect(page?.content[0].id).toBe('t1');
  });

  it('should post the create request and map the response', () => {
    const request: CreateProductTransferRequest = {
      companyOid: 'c1',
      products: [
        {
          productOid: 'p1',
          productName: 'Arroz',
          quantity: 2,
          unitOfMeasureOid: 'uom-kg',
          unitName: 'Kilogramo',
          originBranchOid: 'b1',
          originBranchName: 'Norte',
          destinationBranchOid: 'b2',
          destinationBranchName: 'Centro'
        }
      ]
    };
    httpMock.post.and.returnValue(of({ status: 200, message: 'OK', data: rawTransfer }));

    let id = '';
    service.createTransfer(request).subscribe((response) => (id = response.data.id));

    expect(httpMock.post).toHaveBeenCalledWith(PRODUCT_TRANSFERS_URL, request);
    expect(id).toBe('t1');
  });

  it('should read one transfer with the company param when present', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: rawTransfer }));

    service.getTransferById('t1', 'c1').subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(`${PRODUCT_TRANSFERS_URL}/t1`, {
      params: { companyOid: 'c1' }
    });
  });

  it('should put the replacement lines with a company-scoped query', () => {
    httpMock.put.and.returnValue(of({ status: 200, message: 'OK', data: rawTransfer }));
    const request = { products: [] };

    service.updateTransfer('t1', request, 'c1').subscribe();

    expect(httpMock.put).toHaveBeenCalledWith(`${PRODUCT_TRANSFERS_URL}/t1`, request, {
      params: { companyOid: 'c1' }
    });
  });

  it('should delete a transfer with a session-scoped request when no company is given', () => {
    httpMock.delete.and.returnValue(of({ status: 200, message: 'OK', data: [] }));

    service.deleteTransfer('t1').subscribe();

    expect(httpMock.delete).toHaveBeenCalledWith(`${PRODUCT_TRANSFERS_URL}/t1`, {});
  });

  it('should emit through the error channel when a transfer violates the contract', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: { id: '' } }));

    let errored = false;
    service.getTransferById('t1').subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });
});
