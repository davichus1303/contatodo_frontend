import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PaymentMethodsService } from './payment-methods.service';
import { HTTP_PORT } from '../ports/http.port';
import { PaymentMethod } from '../../domain/models/payment-method.model';
import { CreatePaymentMethodRequest, UpdatePaymentMethodRequest } from '../dto/payment-method-request.dto';
import { ACTIVE_PAYMENT_METHODS_URL, PAYMENT_METHOD_URL, PAYMENT_METHODS_URL } from '../../config/api-routes.constants';

describe('PaymentMethodsService', () => {
  let service: PaymentMethodsService;
  const httpMock = {
    get: jasmine.createSpy('get'),
    post: jasmine.createSpy('post'),
    put: jasmine.createSpy('put'),
    delete: jasmine.createSpy('delete')
  };

  const rawPaymentMethod = {
    id: ' pm1 ',
    name: ' Cash ',
    description: 'Cash payment',
    companyOid: 'company-1',
    isDelete: false,
    isActive: true,
    isDefault: false
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: HTTP_PORT, useValue: httpMock }]
    });
    service = TestBed.inject(PaymentMethodsService);

    httpMock.get.calls.reset();
    httpMock.post.calls.reset();
    httpMock.put.calls.reset();
    httpMock.delete.calls.reset();
  });

  it('should fetch payment methods for the selected company and map them', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawPaymentMethod] }));

    let paymentMethods: PaymentMethod[] = [];
    service.getPaymentMethods('company-1').subscribe((response) => (paymentMethods = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(PAYMENT_METHODS_URL, {
      params: { companyOid: 'company-1' }
    });
    expect(paymentMethods[0].id).toBe('pm1');
    expect(paymentMethods[0].name).toBe('Cash');
    expect(paymentMethods[0].isDefault).toBeFalse();
  });

  it('should omit the company parameter for a session-scoped read', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawPaymentMethod] }));

    service.getPaymentMethods().subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(PAYMENT_METHODS_URL, {});
  });

  it('should fetch active payment methods from the sales endpoint', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawPaymentMethod] }));

    let paymentMethods: PaymentMethod[] = [];
    service.getActivePaymentMethods('company-1').subscribe((response) => (paymentMethods = response.data));

    expect(httpMock.get).toHaveBeenCalledWith(ACTIVE_PAYMENT_METHODS_URL, {
      params: { companyOid: 'company-1' }
    });
    expect(paymentMethods[0].id).toBe('pm1');
  });

  it('should omit the company parameter for a session-scoped active read', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [rawPaymentMethod] }));

    service.getActivePaymentMethods().subscribe();

    expect(httpMock.get).toHaveBeenCalledWith(ACTIVE_PAYMENT_METHODS_URL, {});
  });

  it('should emit through the error channel when a payment method violates the contract', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: [{ id: '', name: 'Cash' }] }));

    let errored = false;
    service.getPaymentMethods('company-1').subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should emit through the error channel when the payload is not a collection', () => {
    httpMock.get.and.returnValue(of({ status: 200, message: 'OK', data: { id: 'pm1' } }));

    let errored = false;
    service.getPaymentMethods('company-1').subscribe({ error: () => (errored = true) });

    expect(errored).toBeTrue();
  });

  it('should create a payment method through a POST and map the response', () => {
    const payload: CreatePaymentMethodRequest = {
      name: 'Cash',
      description: 'Cash payment',
      companyOid: 'company-1',
      isDefault: true
    };
    httpMock.post.and.returnValue(of({ status: 200, message: 'OK', data: { ...rawPaymentMethod, isDefault: true } }));

    let paymentMethod: PaymentMethod | undefined;
    service.createPaymentMethod(payload).subscribe((response) => (paymentMethod = response.data));

    expect(httpMock.post).toHaveBeenCalledWith(PAYMENT_METHOD_URL, payload);
    expect(paymentMethod?.name).toBe('Cash');
    expect(paymentMethod?.isDefault).toBeTrue();
  });

  it('should update a payment method through a PUT with the selected company', () => {
    const payload: UpdatePaymentMethodRequest = { name: 'Card', isDefault: true };
    httpMock.put.and.returnValue(of({ status: 200, message: 'OK', data: { ...rawPaymentMethod, isDefault: true } }));

    let paymentMethod: PaymentMethod | undefined;
    service.updatePaymentMethod('pm1', payload, 'company-1').subscribe((response) => (paymentMethod = response.data));

    expect(httpMock.put).toHaveBeenCalledWith(`${PAYMENT_METHOD_URL}/pm1`, payload, {
      params: { companyOid: 'company-1' }
    });
    expect(paymentMethod?.isDefault).toBeTrue();
  });

  it('should omit the company parameter for a session-scoped update', () => {
    const payload: UpdatePaymentMethodRequest = { isActive: false };
    httpMock.put.and.returnValue(of({ status: 200, message: 'OK', data: rawPaymentMethod }));

    service.updatePaymentMethod('pm1', payload).subscribe();

    expect(httpMock.put).toHaveBeenCalledWith(`${PAYMENT_METHOD_URL}/pm1`, payload, {});
  });

  it('should delete a payment method through DELETE without mapping the payload', () => {
    httpMock.delete.and.returnValue(of({ status: 200, message: 'OK', data: null }));

    service.deletePaymentMethod('pm1', 'company-1').subscribe();

    expect(httpMock.delete).toHaveBeenCalledWith(`${PAYMENT_METHOD_URL}/pm1`, {
      params: { companyOid: 'company-1' }
    });
  });
});
