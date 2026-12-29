import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ADAPTER_PROVIDERS } from '@core/adapters/adapters.providers';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { NotificationService } from '@core/application/notifications/notification.service';
import { SalesService } from '@core/application/sales/sales.service';
import { DealsService } from '@core/application/deals/deals.service';
import { Deal } from '@core/domain/models/deal.model';
import { PaymentMethod } from '@core/domain/models/payment-method.model';
import { Product } from '@core/domain/models/product.model';
import { Sale } from '@core/domain/models/sale.model';
import { NewSaleComponent, SaleLineDraft } from './new-sale.component';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { SALES_CONSTANTS } from '@shared/constants/sales.constants';

/**
 * Coverage for the branch gating of the new sale page.
 *
 * A session whose JWT carries a {@code branchOid} claim gets the branch
 * preselected and locked, so product entry stays enabled. A session without
 * the claim must pick a branch before the search and quantity fields unlock,
 * unless the company has no branches at all.
 */
describe('NewSaleComponent branch gating', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  const branchesPayload = [
    { id: 'b1', name: 'Centro', isActive: true, isDelete: false },
    { id: 'b2', name: 'Norte', isActive: true, isDelete: false }
  ];

  function fakeToken(payload: Record<string, unknown>): string {
    return `header.${btoa(JSON.stringify(payload))}.signature`;
  }

  function build(branches: unknown[], tokenPayload: Record<string, unknown> | null): void {
    localStorage.clear();
    if (tokenPayload) {
      localStorage.setItem(GENERAL_CONSTANTS.STORAGE.AUTH_TOKEN, fakeToken(tokenPayload));
    }

    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    const unitsRequest = httpTesting.expectOne((req) => req.url.includes('units-of-measure'));
    unitsRequest.flush({ status: 200, message: 'OK', data: [] });

    const branchesRequest = httpTesting.expectOne((req) => req.url.includes('/branch'));
    branchesRequest.flush({ status: 200, message: 'OK', data: branches });

    fixture.detectChanges();
  }

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should preselect and lock the branch carried by the session claim', () => {
    build(branchesPayload, { sub: 'seller@example.com', branchOid: 'b1' });

    expect(component.branchOid()).toBe('b1');
    expect(component.isBranchLocked()).toBeTrue();
    expect(component.searchControl.controls.search.enabled).toBeTrue();
    expect(component.quantityControl.enabled).toBeTrue();
  });

  it('should hide the selector and show the locked branch badge', () => {
    build(branchesPayload, { sub: 'seller@example.com', branchOid: 'b1' });

    expect(fixture.nativeElement.querySelector('mat-select')).toBeNull();

    const badge = fixture.nativeElement.querySelector('.branch-badge');
    expect(badge?.textContent).toContain('Centro');
  });

  it('should keep product entry disabled until a branch is selected', () => {
    build(branchesPayload, { sub: 'seller@example.com' });

    expect(component.branchOid()).toBeNull();
    expect(component.isBranchLocked()).toBeFalse();
    expect(component.searchControl.controls.search.disabled).toBeTrue();
    expect(component.quantityControl.disabled).toBeTrue();

    component.onBranchSelected('b2');

    expect(component.branchOid()).toBe('b2');
    expect(component.searchControl.controls.search.enabled).toBeTrue();
    expect(component.quantityControl.enabled).toBeTrue();
  });

  it('should keep product entry enabled when the company has no branches', () => {
    build([], { sub: 'seller@example.com' });

    expect(component.branches()).toEqual([]);
    expect(component.searchControl.controls.search.enabled).toBeTrue();
    expect(component.quantityControl.enabled).toBeTrue();
  });

  it('should keep product entry enabled when the branch catalog fails to load', () => {
    localStorage.clear();
    localStorage.setItem(
      GENERAL_CONSTANTS.STORAGE.AUTH_TOKEN,
      fakeToken({ sub: 'seller@example.com' })
    );

    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    const unitsRequest = httpTesting.expectOne((req) => req.url.includes('units-of-measure'));
    unitsRequest.flush({ status: 200, message: 'OK', data: [] });

    const branchesRequest = httpTesting.expectOne((req) => req.url.includes('/branch'));
    branchesRequest.flush({ status: 500, message: 'Error', data: null });

    fixture.detectChanges();

    expect(component.branches()).toEqual([]);
    expect(component.searchControl.controls.search.enabled).toBeTrue();
    expect(component.quantityControl.enabled).toBeTrue();
  });
});

/**
 * Coverage for the offer presentation of the new sale page.
 *
 * Every product tier must stay visible in the offers box and the promotion
 * column must describe the tier that applies to the sold quantity.
 */
describe('NewSaleComponent offer presentation', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  const product: Product = {
    id: 'product-1',
    name: 'Gato de peluche',
    description: '',
    unitOfMeasures: ['uom-1'],
    stock: 100,
    code: '1',
    realCost: 40,
    unitRealCost: 40,
    unitPublicCost: 75,
    isActive: true
  };

  function deal(quantity: number, price: number): Deal {
    return {
      id: `deal-${quantity}`,
      productOid: product.id,
      unitOfMeasureOid: 'uom-1',
      quantity,
      price,
      companyOid: 'company-1',
      isActive: true,
      isDelete: false
    };
  }

  function line(quantity: number, offers: readonly Deal[]): SaleLineDraft {
    return {
      product,
      quantity,
      unitOfMeasureOid: 'uom-1',
      unitOfMeasureName: 'Unidad',
      offers,
      partialPrice: 0
    };
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    httpTesting.expectOne((req) => req.url.includes('units-of-measure'))
      .flush({ status: 200, message: 'OK', data: [] });
    httpTesting.match((req) => req.url.includes('/branch'))
      .forEach((request) => request.flush({ status: 200, message: 'OK', data: [] }));

    spyOn(component.i18nService, 'translate').and.callFake((key: string) => {
      const templates: Record<string, string> = {
        'sales.offerText': '{{name}}: {{tiers}}',
        'sales.offerTier': 'desde {{from}} {{unit}} → ${{price}} (${{unitPrice}}/u.)',
        'sales.promotionText': '{{quantity}} × ${{price}} (${{unitPrice}}/u.)'
      };
      return templates[key] ?? key;
    });
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should list every offer tier of a product in the offers box', () => {
    component.lines.set([line(3, [deal(12, 720), deal(3, 200)])]);

    expect(component.offerTexts()).toEqual([
      'Gato de peluche: desde 3 Unidad → $200.00 ($66.67/u.) · desde 12 Unidad → $720.00 ($60.00/u.)'
    ]);
  });

  it('should show the tier applied to the sold quantity in the promotion column', () => {
    const offers = [deal(3, 200), deal(12, 720)];

    component.lines.set([line(4, offers)]);

    expect(component.promotionFor(component.lines()[0])).toBe('3 × $200.00 ($66.67/u.)');
  });

  it('should leave the promotion column empty below the first tier', () => {
    component.lines.set([line(2, [deal(3, 200)])]);

    expect(component.promotionFor(component.lines()[0])).toBe('');
  });
});

/**
 * Coverage for splitting the sale total across the selected payment methods.
 */
describe('NewSaleComponent payment methods', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  const product: Product = {
    id: 'product-1',
    name: 'Gato de peluche',
    description: '',
    unitOfMeasures: ['uom-1'],
    stock: 100,
    code: '1',
    realCost: 2,
    unitRealCost: 2,
    unitPublicCost: 10,
    isActive: true
  };

  const catalog: readonly PaymentMethod[] = [
    { id: 'pm-cash', name: 'Efectivo', isActive: true, isDelete: false, isDefault: false },
    { id: 'pm-card', name: 'Tarjeta', isActive: true, isDelete: false, isDefault: false },
    { id: 'pm-bank', name: 'Transferencia', isActive: true, isDelete: false, isDefault: false }
  ];

  function line(partialPrice: number): SaleLineDraft {
    return {
      product,
      quantity: 1,
      unitOfMeasureOid: 'uom-1',
      unitOfMeasureName: 'Unidad',
      offers: [],
      partialPrice
    };
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    httpTesting.expectOne((req) => req.url.includes('units-of-measure'))
      .flush({ status: 200, message: 'OK', data: [] });
    httpTesting.expectOne((req) => req.url.includes('/branch'))
      .flush({ status: 200, message: 'OK', data: [] });
    httpTesting.expectOne((req) => req.url.includes('/payment-methods/active'))
      .flush({ status: 200, message: 'OK', data: catalog.map((pm) => ({ ...pm })) });
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should split a total that is not evenly divisible and keep the exact sum', () => {
    component.lines.set([line(10)]);
    component.selectedPaymentMethodOids.set(['pm-cash', 'pm-card', 'pm-bank']);

    component.redistributePaymentAmounts();

    expect(component.paymentAmounts()).toEqual({
      'pm-cash': 3.34,
      'pm-card': 3.33,
      'pm-bank': 3.33
    } as Record<string, number>);
    expect(component.paymentAmountsTotal()).toBe(10);
    expect(component.paymentAmountsMatch()).toBeTrue();
  });

  it('should assign the whole total when a single payment method is selected', () => {
    component.lines.set([line(10)]);
    component.selectedPaymentMethodOids.set(['pm-card']);

    component.redistributePaymentAmounts();

    expect(component.paymentAmounts()).toEqual({ 'pm-card': 10 } as Record<string, number>);
    expect(component.paymentAmountFor('pm-card')).toBe(10);
  });

  it('should clear the amounts when no payment method is selected', () => {
    component.lines.set([line(10)]);
    component.selectedPaymentMethodOids.set(['pm-cash']);
    component.redistributePaymentAmounts();

    component.togglePaymentMethod('pm-cash', false);

    expect(component.selectedPaymentMethodOids()).toEqual([]);
    expect(component.paymentAmounts()).toEqual({} as Record<string, number>);
  });

  it('should add and remove payment methods, redistributing on every change', () => {
    component.lines.set([line(10)]);

    component.togglePaymentMethod('pm-card', true);

    expect(component.isSelected('pm-card')).toBeTrue();
    expect(component.paymentAmounts()).toEqual({ 'pm-card': 10 } as Record<string, number>);

    component.togglePaymentMethod('pm-cash', true);

    expect(component.selectedPaymentMethodOids()).toEqual(['pm-card', 'pm-cash']);
    expect(component.paymentAmounts()).toEqual({
      'pm-card': 5,
      'pm-cash': 5
    } as Record<string, number>);

    component.togglePaymentMethod('pm-card', false);

    expect(component.isSelected('pm-card')).toBeFalse();
    expect(component.selectedPaymentMethodOids()).toEqual(['pm-cash']);
    expect(component.paymentAmounts()).toEqual({ 'pm-cash': 10 } as Record<string, number>);
    expect(component.paymentAmountFor('pm-card')).toBe(0);

    // A toggle that does not change the selection must not overwrite a manual amount.
    component.onPaymentAmountChange('pm-cash', 7);
    component.togglePaymentMethod('pm-cash', true);

    expect(component.paymentAmountFor('pm-cash')).toBe(7);
  });

  it('should include the selected payment methods in the create request', () => {
    const createSale = spyOn(TestBed.inject(SalesService), 'createSale').and.returnValue(
      of({ status: 200, message: 'OK', data: {} as Sale } as ApiResponse<Sale>)
    );
    spyOn(TestBed.inject(NotificationService), 'success');
    spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));

    component.lines.set([line(100)]);
    // Selected in reverse order: the request must follow the catalog order.
    component.togglePaymentMethod('pm-card', true);
    component.togglePaymentMethod('pm-cash', true);
    component.onPaymentAmountChange('pm-card', 40);
    component.onPaymentAmountChange('pm-cash', 60);

    component.onSave();

    expect(createSale).toHaveBeenCalledTimes(1);
    const request = createSale.calls.mostRecent().args[0];
    expect(request.products).toEqual([
      { productOid: product.id, quantity: 1, unitOfMeasureOid: 'uom-1', partialPrice: 100 }
    ]);
    expect(request.paymentMethods).toEqual([
      { oid: 'pm-cash', name: 'Efectivo', amount: 60 },
      { oid: 'pm-card', name: 'Tarjeta', amount: 40 }
    ]);
    // isDefault must never leak into the sale payload.
    request.paymentMethods?.forEach((pm) => {
      expect(Object.keys(pm).sort()).toEqual(['amount', 'name', 'oid']);
    });
  });

});

/**
 * Coverage for default payment method preselection on new sale.
 */
describe('NewSaleComponent default payment method preselection', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  const product: Product = {
    id: 'product-1',
    name: 'Gato de peluche',
    description: '',
    unitOfMeasures: ['uom-1'],
    stock: 100,
    code: '1',
    realCost: 2,
    unitRealCost: 2,
    unitPublicCost: 10,
    isActive: true
  };

  function line(partialPrice: number): SaleLineDraft {
    return {
      product,
      quantity: 1,
      unitOfMeasureOid: 'uom-1',
      unitOfMeasureName: 'Unidad',
      offers: [],
      partialPrice
    };
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    httpTesting.expectOne((req) => req.url.includes('units-of-measure'))
      .flush({ status: 200, message: 'OK', data: [] });
    httpTesting.expectOne((req) => req.url.includes('/branch'))
      .flush({ status: 200, message: 'OK', data: [] });
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should preselect the default active payment method and assign the full total', () => {
    // Set the total before the catalog arrives so the preselection can assign it.
    component.lines.set([line(150)]);

    httpTesting.expectOne((req) => req.url.includes('/payment-methods/active'))
      .flush({
        status: 200,
        message: 'OK',
        data: [
          { id: 'pm-cash', name: 'Efectivo', isActive: true, isDelete: false, isDefault: false },
          { id: 'pm-card', name: 'Tarjeta', isActive: true, isDelete: false, isDefault: true },
          { id: 'pm-bank', name: 'Transferencia', isActive: true, isDelete: false, isDefault: false }
        ]
      });

    expect(component.selectedPaymentMethodOids()).toEqual(['pm-card']);
    expect(component.paymentAmountFor('pm-card')).toBe(150);
    expect(component.paymentAmountsTotal()).toBe(150);
    expect(component.paymentAmountsMatch()).toBeTrue();
  });

  it('should preselect only the first default method when legacy data has several defaults', () => {
    component.lines.set([line(80)]);

    httpTesting.expectOne((req) => req.url.includes('/payment-methods/active'))
      .flush({
        status: 200,
        message: 'OK',
        data: [
          { id: 'pm-cash', name: 'Efectivo', isActive: true, isDelete: false, isDefault: true },
          { id: 'pm-card', name: 'Tarjeta', isActive: true, isDelete: false, isDefault: true }
        ]
      });

    expect(component.selectedPaymentMethodOids()).toEqual(['pm-cash']);
    expect(component.paymentAmountFor('pm-cash')).toBe(80);
  });
});

/**
 * Coverage for the unit of measure resolution of new sale lines.
 *
 * Product units are preferred; pack units are skipped when the product has no
 * pack size and the company default unit is used when the product declares
 * none.
 */
describe('NewSaleComponent unit resolution', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  const units = [
    { id: 'uom-pack', name: 'Docena', abrev: 'doc', isActive: true, isDeleted: false, isDivisible: false, isPack: true, isDefault: false },
    { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: true },
    { id: 'uom-g', name: 'Gramo', abrev: 'g', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false }
  ];

  function productWith(partial: Partial<Product>): Product {
    return {
      id: 'product-1',
      name: 'Arroz',
      description: '',
      unitOfMeasures: [],
      stock: 100,
      code: '1',
      realCost: 1,
      unitRealCost: 1,
      unitPublicCost: 2,
      isActive: true,
      ...partial
    };
  }

  function addProductAndFlush(product: Product): void {
    component.addProduct(product);
    httpTesting.expectOne((req) => req.url.includes('offersByProduct'))
      .flush({ status: 200, message: 'OK', data: [] });
    fixture.detectChanges();
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    httpTesting.expectOne((req) => req.url.includes('units-of-measure'))
      .flush({ status: 200, message: 'OK', data: units });
    httpTesting.match((req) => req.url.includes('/branch'))
      .forEach((request) => request.flush({ status: 200, message: 'OK', data: [] }));
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should select the company default unit when the product has no units', () => {
    addProductAndFlush(productWith({}));

    expect(component.lines()[0].unitOfMeasureOid).toBe('uom-kg');
  });

  it('should skip pack units when the product has no pack size', () => {
    addProductAndFlush(productWith({ unitOfMeasures: ['uom-pack'] }));

    expect(component.lines()[0].unitOfMeasureOid).toBe('uom-kg');
  });

  it('should skip pack details when the product has no pack size', () => {
    addProductAndFlush(productWith({
      unitOfMeasureDetails: [{ oid: 'uom-pack', name: 'Docena', isPack: true }]
    }));

    expect(component.lines()[0].unitOfMeasureOid).toBe('uom-kg');
  });

  it('should keep the pack unit when the product declares a pack size', () => {
    addProductAndFlush(productWith({ unitOfMeasures: ['uom-pack'], packSize: 12 }));

    expect(component.lines()[0].unitOfMeasureOid).toBe('uom-pack');
  });

  it('should prefer a sellable product unit over the company default', () => {
    addProductAndFlush(productWith({ unitOfMeasures: ['uom-pack', 'uom-g'] }));

    expect(component.lines()[0].unitOfMeasureOid).toBe('uom-g');
  });
});

/**
 * Coverage for the stock filter sent by sale product lookups.
 *
 * Zero-stock products are excluded by the backend before a search result is
 * returned, and the selected branch is forwarded so branch-level stock is
 * honored as well.
 */
describe('NewSaleComponent stock-filtered product lookups', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      GENERAL_CONSTANTS.STORAGE.AUTH_TOKEN,
      `header.${btoa(JSON.stringify({ sub: 'seller@example.com', branchOid: 'b1' }))}.signature`
    );

    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));
    httpTesting.expectOne((req) => req.url.includes('units-of-measure'))
      .flush({ status: 200, message: 'OK', data: [] });
    httpTesting.expectOne((req) => req.url.includes('/branch'))
      .flush({
        status: 200,
        message: 'OK',
        data: [{ id: 'b1', name: 'Centro', isActive: true, isDelete: false }]
      });
    httpTesting.match((req) => req.url.includes('payment-methods'))
      .forEach((request) => request.flush({ status: 200, message: 'OK', data: [] }));
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should send onlyWithStock and the selected branch on barcode, code and name lookups', fakeAsync(() => {
    component.searchControl.controls.search.setValue('Cafe');
    tick(SALES_CONSTANTS.SEARCH.DEBOUNCE_MS);

    const barcodeRequest = httpTesting.expectOne((req) => req.url.includes('/products/barcode/Cafe'));
    expect(barcodeRequest.request.params.get('onlyWithStock')).toBe('true');
    expect(barcodeRequest.request.params.get('branchOid')).toBe('b1');
    barcodeRequest.flush({ status: 404, message: 'Not found', data: null });

    const codeRequest = httpTesting.expectOne((req) => req.url.includes('/products/code/Cafe'));
    expect(codeRequest.request.params.get('onlyWithStock')).toBe('true');
    expect(codeRequest.request.params.get('branchOid')).toBe('b1');
    codeRequest.flush({ status: 404, message: 'Not found', data: null });

    const nameRequest = httpTesting.expectOne((req) => req.url.includes('/products/name/Cafe'));
    expect(nameRequest.request.params.get('onlyWithStock')).toBe('true');
    expect(nameRequest.request.params.get('branchOid')).toBe('b1');
    expect(nameRequest.request.params.get('limit')).toBe(String(SALES_CONSTANTS.SEARCH.MAX_NAME_RESULTS));
    nameRequest.flush({ status: 200, message: 'OK', data: [] });

    expect(component.noSearchResults()).toBeTrue();
  }));
});

/**
 * Coverage for the quantity stepper arrows of the new sale lines.
 *
 * Arrows sit next to each line quantity, recalculate price, promotion and
 * payment amounts on every change, and remove the line at quantity zero.
 */
describe('NewSaleComponent line quantity stepper', () => {
  let component: NewSaleComponent;
  let fixture: ComponentFixture<NewSaleComponent>;
  let httpTesting: HttpTestingController;

  const productOne: Product = {
    id: 'product-1',
    name: 'Gato de peluche',
    description: '',
    unitOfMeasures: ['uom-1'],
    stock: 100,
    code: '1',
    realCost: 2,
    unitRealCost: 2,
    unitPublicCost: 10,
    isActive: true
  };

  const productTwo: Product = {
    id: 'product-2',
    name: 'Perro de peluche',
    description: '',
    unitOfMeasures: ['uom-1'],
    stock: 100,
    code: '2',
    realCost: 5,
    unitRealCost: 5,
    unitPublicCost: 20,
    isActive: true
  };

  const threeForTwentyFour: Deal = {
    id: 'deal-3',
    productOid: productOne.id,
    unitOfMeasureOid: 'uom-1',
    quantity: 3,
    price: 24,
    companyOid: 'company-1',
    isActive: true,
    isDelete: false
  };

  function addProduct(product: Product, quantity: number): void {
    component.quantityControl.setValue(quantity);
    component.addProduct(product);
  }

  function rowButtons(selector: string): NodeListOf<HTMLButtonElement> {
    return (fixture.nativeElement as HTMLElement).querySelectorAll(selector);
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [NewSaleComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        provideRouter([]),
        { provide: MatDialog, useValue: { open: jasmine.createSpy('open') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(NewSaleComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);

    spyOn(TestBed.inject(DealsService), 'getOffersByProduct').and.callFake((productOid: string) =>
      of({
        status: 200,
        message: 'OK',
        data: productOid === productOne.id ? [threeForTwentyFour] : []
      })
    );

    fixture.detectChanges();

    httpTesting
      .match((req) => req.url.includes('/assets/i18n'))
      .forEach((request) => request.flush({}));

    httpTesting.expectOne((req) => req.url.includes('units-of-measure'))
      .flush({ status: 200, message: 'OK', data: [] });
    httpTesting.match((req) => req.url.includes('/branch'))
      .forEach((request) => request.flush({ status: 200, message: 'OK', data: [] }));
    httpTesting.expectOne((req) => req.url.includes('/payment-methods/active'))
      .flush({
        status: 200,
        message: 'OK',
        data: [
          { id: 'pm-cash', name: 'Efectivo', isActive: true, isDelete: false, isDefault: true }
        ]
      });

    spyOn(component.i18nService, 'translate').and.callFake((key: string) => {
      const templates: Record<string, string> = {
        'sales.promotionText': '{{quantity}} × ${{price}}'
      };
      return templates[key] ?? key;
    });

    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
    localStorage.clear();
  });

  it('should render left and right arrows next to each line quantity and increase on click', () => {
    addProduct(productOne, 2);
    fixture.detectChanges();

    const decreaseButtons = rowButtons('.quantity-decrease-btn');
    const increaseButtons = rowButtons('.quantity-increase-btn');
    const quantityValues = (fixture.nativeElement as HTMLElement).querySelectorAll('.quantity-value');

    expect(decreaseButtons.length).toBe(1);
    expect(increaseButtons.length).toBe(1);
    expect(decreaseButtons[0].querySelector('mat-icon')?.textContent?.trim()).toBe('arrow_left');
    expect(increaseButtons[0].querySelector('mat-icon')?.textContent?.trim()).toBe('arrow_right');
    expect(quantityValues[0].textContent?.trim()).toBe('2');

    expect(component.total()).toBe(20);
    expect(component.paymentAmountFor('pm-cash')).toBe(20);

    rowButtons('.quantity-increase-btn')[0].click();
    fixture.detectChanges();

    expect(component.lines()[0].quantity).toBe(3);
    expect(component.lines()[0].partialPrice).toBe(24);
    expect(component.promotionFor(component.lines()[0])).toBe('3 × $24.00');
    expect(component.total()).toBe(24);
    expect(component.paymentAmountFor('pm-cash')).toBe(24);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.quantity-value')?.textContent?.trim()
    ).toBe('3');
  });

  it('should decrease quantity, recalculate price and promotion, and remove at zero', () => {
    addProduct(productOne, 3);
    fixture.detectChanges();

    expect(component.lines()[0].partialPrice).toBe(24);
    expect(component.promotionFor(component.lines()[0])).toBe('3 × $24.00');

    component.decreaseQuantity(productOne.id);
    fixture.detectChanges();

    expect(component.lines().length).toBe(1);
    expect(component.lines()[0].quantity).toBe(2);
    expect(component.lines()[0].partialPrice).toBe(20);
    expect(component.promotionFor(component.lines()[0])).toBe('');
    expect(component.total()).toBe(20);
    expect(component.paymentAmountFor('pm-cash')).toBe(20);

    rowButtons('.quantity-decrease-btn')[0].click();
    fixture.detectChanges();

    expect(component.lines()[0].quantity).toBe(1);
    expect(component.lines()[0].partialPrice).toBe(10);
    expect(component.total()).toBe(10);
    expect(component.paymentAmountFor('pm-cash')).toBe(10);

    rowButtons('.quantity-decrease-btn')[0].click();
    fixture.detectChanges();

    expect(component.lines()).toEqual([]);
    expect(component.total()).toBe(0);
    expect(component.paymentAmountFor('pm-cash')).toBe(0);
    expect((fixture.nativeElement as HTMLElement).querySelector('table.sale-table')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.empty-sale')).not.toBeNull();
    const saveButton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.actions button[color="primary"]'
    );
    expect(saveButton?.disabled).toBeTrue();
  });

  it('should remove only the depleted product and keep the remaining lines untouched', () => {
    addProduct(productOne, 1);
    addProduct(productTwo, 2);
    fixture.detectChanges();

    expect(component.lines().length).toBe(2);
    expect(component.total()).toBe(50);
    expect(component.paymentAmountFor('pm-cash')).toBe(50);

    component.decreaseQuantity(productOne.id);
    fixture.detectChanges();

    expect(component.lines().length).toBe(1);
    expect(component.lines()[0].product.id).toBe(productTwo.id);
    expect(component.lines()[0].quantity).toBe(2);
    expect(component.lines()[0].partialPrice).toBe(40);
    expect(component.total()).toBe(40);
    expect(component.paymentAmountFor('pm-cash')).toBe(40);
    expect(rowButtons('.quantity-decrease-btn').length).toBe(1);
  });

  it('should ignore unknown products and block stepper changes while saving', () => {
    addProduct(productOne, 2);
    fixture.detectChanges();

    component.increaseQuantity('missing-product');
    component.decreaseQuantity('missing-product');
    expect(component.lines()[0].quantity).toBe(2);

    component.isSaving.set(true);
    fixture.detectChanges();

    expect(rowButtons('.quantity-increase-btn')[0].disabled).toBeTrue();
    expect(rowButtons('.quantity-decrease-btn')[0].disabled).toBeTrue();

    component.increaseQuantity(productOne.id);
    component.decreaseQuantity(productOne.id);
    expect(component.lines()[0].quantity).toBe(2);
  });
});
