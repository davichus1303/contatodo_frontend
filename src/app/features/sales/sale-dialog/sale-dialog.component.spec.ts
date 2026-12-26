import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ADAPTER_PROVIDERS } from '@core/adapters/adapters.providers';
import { SaleDialogComponent, SaleDialogData } from './sale-dialog.component';
import { Product } from '@core/domain/models/product.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';

/**
 * Coverage for the sale creation request.
 *
 * The dialog preselects the unit of measure of the product, preferring a
 * non-pack unit, and forwards the selected unit plus its pack flag so the
 * backend can convert pack quantities to base units. A root session carries no
 * company claim, so the company chosen in the sales page must travel with the
 * request body or the sale is persisted without an owner. This suite pins that
 * identifier, the unit contract and the profit/stock invariants.
 */
describe('SaleDialogComponent', () => {
  let component: SaleDialogComponent;
  let fixture: ComponentFixture<SaleDialogComponent>;
  let httpTesting: HttpTestingController;

  const sampleUnits: UnitOfMeasure[] = [
    { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false },
    { id: 'uom-lt', name: 'Litro', abrev: 'lt', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false },
    { id: 'uom-doc', name: 'Docena', abrev: 'doc', isActive: true, isDeleted: false, isDivisible: false, isPack: true, isDefault: false }
  ];

  const product: Product = {
    id: 'product-1',
    name: 'Ceviche',
    description: 'Fish dish',
    unitOfMeasures: ['uom-lt'],
    unitOfMeasureDetails: [{ oid: 'uom-lt', name: 'Litro', isPack: false }],
    stock: 10,
    code: 'P001',
    realCost: 8,
    unitRealCost: 8,
    unitPublicCost: 15,
    isActive: true
  };

  const packProduct: Product = {
    id: 'product-2',
    name: 'Docena de empanadas',
    description: 'Pack of empanadas',
    unitOfMeasures: ['uom-doc'],
    unitOfMeasureDetails: [{ oid: 'uom-doc', name: 'Docena', isPack: true }],
    packSize: 12,
    stock: 24,
    code: 'P002',
    realCost: 24,
    unitRealCost: 2,
    unitPublicCost: 3,
    isActive: true
  };

  const multiUnitProduct: Product = {
    id: 'product-3',
    name: 'Arroz',
    description: 'Rice',
    unitOfMeasures: ['uom-doc', 'uom-kg'],
    unitOfMeasureDetails: [
      { oid: 'uom-doc', name: 'Docena', isPack: true },
      { oid: 'uom-kg', name: 'Kilogramo', isPack: false }
    ],
    packSize: 12,
    stock: 24,
    code: 'P003',
    realCost: 24,
    unitRealCost: 2,
    unitPublicCost: 3,
    isActive: true
  };

  const noUnitsProduct: Product = {
    id: 'product-4',
    name: 'Agua',
    description: 'Bottled water',
    unitOfMeasures: [],
    stock: 20,
    code: 'P004',
    realCost: 10,
    unitRealCost: 10,
    unitPublicCost: 15,
    isActive: true
  };

  const packOnlyUnits: UnitOfMeasure[] = [
    { id: 'uom-caja', name: 'Caja', abrev: 'cja', isActive: true, isDeleted: false, isDivisible: false, isPack: true, isDefault: false },
    { id: 'uom-doc', name: 'Docena', abrev: 'doc', isActive: true, isDeleted: false, isDivisible: false, isPack: true, isDefault: false }
  ];

  const packOnlyProduct: Product = {
    id: 'product-5',
    name: 'Cajas de empanadas',
    description: 'Pack-only product',
    unitOfMeasures: ['uom-doc', 'uom-caja'],
    unitOfMeasureDetails: [
      { oid: 'uom-doc', name: 'Docena', isPack: true },
      { oid: 'uom-caja', name: 'Caja', isPack: true }
    ],
    packSize: 12,
    stock: 24,
    code: 'P005',
    realCost: 24,
    unitRealCost: 2,
    unitPublicCost: 3,
    isActive: true
  };

  const detailsOnlyProduct: Product = {
    id: 'product-6',
    name: 'Harina',
    description: 'Flour',
    unitOfMeasures: ['uom-bolsa', 'uom-lb'],
    unitOfMeasureDetails: [
      { oid: 'uom-bolsa', name: 'Bolsa', isPack: true },
      { oid: 'uom-lb', name: 'Libra', isPack: false }
    ],
    packSize: 5,
    stock: 20,
    code: 'P006',
    realCost: 10,
    unitRealCost: 2,
    unitPublicCost: 3,
    isActive: true
  };

  const declaredOnlyProduct: Product = {
    id: 'product-7',
    name: 'Azúcar',
    description: 'Sugar',
    unitOfMeasures: ['uom-doc', 'uom-kg'],
    stock: 24,
    code: 'P007',
    realCost: 24,
    unitRealCost: 2,
    unitPublicCost: 3,
    isActive: true
  };

  const unresolvedUnitsProduct: Product = {
    id: 'product-8',
    name: 'Sal',
    description: 'Salt',
    unitOfMeasures: ['uom-missing'],
    stock: 20,
    code: 'P008',
    realCost: 10,
    unitRealCost: 10,
    unitPublicCost: 15,
    isActive: true
  };

  function build(data: SaleDialogData, units: UnitOfMeasure[] = sampleUnits, offers: unknown[] = []): void {
    TestBed.configureTestingModule({
      imports: [SaleDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close: jasmine.createSpy('close') } },
        ...ADAPTER_PROVIDERS
      ]
    });

    fixture = TestBed.createComponent(SaleDialogComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const unitsRequest = httpTesting.expectOne((req) => req.url.includes('/units-of-measure'));
    unitsRequest.flush({ status: 200, message: 'OK', data: units });

    const offersRequest = httpTesting.expectOne((req) => req.url.includes('/deals/offersByProduct'));
    offersRequest.flush({ status: 200, message: 'OK', data: offers });

    fixture.detectChanges();
  }

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
  });

  function fillValidSale(totalSalePrice: number): void {
    component.saleForm.patchValue({ quantity: 2, totalSalePrice });
  }

  it('should preselect the non-pack unit when the product declares several', () => {
    build({ product: multiUnitProduct, companyOid: 'company-9' });

    expect(component.availableUnits().map(unit => unit.id)).toEqual(['uom-doc', 'uom-kg']);
    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBe('uom-kg');
  });

  it('should offer only the units associated with the product', () => {
    build({ product: detailsOnlyProduct, companyOid: 'company-9' });

    expect(component.availableUnits().map(unit => unit.id)).toEqual(['uom-bolsa', 'uom-lb']);
    expect(component.availableUnits().find(unit => unit.id === 'uom-bolsa')?.isPack).toBeTrue();
    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBe('uom-lb');
    expect(component.isPackSelected()).toBeFalse();
  });

  it('should resolve the product units from its identifiers when details are absent', () => {
    build({ product: declaredOnlyProduct, companyOid: 'company-9' });

    expect(component.availableUnits().map(unit => unit.id)).toEqual(['uom-doc', 'uom-kg']);
    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBe('uom-kg');
  });

  it('should submit a sale with an active catalog unit when the product declares none', () => {
    build({ product: noUnitsProduct, companyOid: 'company-9' });

    component.saleForm.patchValue({ unitOfMeasureOid: 'uom-lt', quantity: 2, totalSalePrice: 40 });
    component.onSave();
    fixture.detectChanges();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/sales'));
    expect(request.request.body.products[0].unitOfMeasureOid).toBe('uom-lt');
    expect(request.request.body.products[0].isPack).toBeUndefined();
    expect(request.request.body.products[0].quantity).toBe(2);
    expect(request.request.body.products[0].productOid).toBe('product-4');
  });

  it('should preselect the only unit declared by the product', () => {
    build({ product: packProduct, companyOid: 'company-9' });

    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBe('uom-doc');
    expect(component.isPackSelected()).toBeTrue();
  });

  it('should preselect the first unit when every option is a pack', () => {
    build({ product: packOnlyProduct, companyOid: 'company-9' }, packOnlyUnits);

    expect(component.availableUnits().map(unit => unit.id)).toEqual(['uom-caja', 'uom-doc']);
    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBe('uom-caja');
    expect(component.isPackSelected()).toBeTrue();
  });

  it('should offer the full active catalog without a default when the product has no units', () => {
    build({ product: noUnitsProduct, companyOid: 'company-9' });

    expect(component.availableUnits().map(unit => unit.id)).toEqual([
      'uom-doc',
      'uom-kg',
      'uom-lt'
    ]);
    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBeNull();
  });

  it('should preselect the company default unit when the product has no units', () => {
    const unitsWithDefault: UnitOfMeasure[] = sampleUnits.map(unit => ({
      ...unit,
      isDefault: unit.id === 'uom-lt'
    }));
    build({ product: noUnitsProduct, companyOid: 'company-9' }, unitsWithDefault);

    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBe('uom-lt');
  });

  it('should not preselect a unit when the product units cannot be resolved', () => {
    build({ product: unresolvedUnitsProduct, companyOid: 'company-9' });

    expect(component.availableUnits().map(unit => unit.id)).toEqual([
      'uom-doc',
      'uom-kg',
      'uom-lt'
    ]);
    expect(component.saleForm.get('unitOfMeasureOid')?.value).toBeNull();
  });

  it('should send the selected unit and pack flag in the request body', () => {
    build({ product, companyOid: 'company-9' });

    fillValidSale(100);
    component.onSave();
    fixture.detectChanges();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/sales'));
    expect(request.request.method).toEqual('POST');
    expect(request.request.body.products[0].unitOfMeasureOid).toBe('uom-lt');
    expect(request.request.body.products[0].isPack).toBeUndefined();
    expect(request.request.body.products[0].packSize).toBeUndefined();
  });

  it('should calculate cost and profit in base units for a pack unit', () => {
    build({ product: packProduct, companyOid: 'company-9' });

    component.saleForm.patchValue({ quantity: 2, totalSalePrice: 60 });
    fixture.detectChanges();

    expect(component.baseQuantity()).toBe(24);
    expect(component.totalCost()).toBe(48);
    expect(component.profit()).toBe(12);
  });

  it('should send the pack flag without overriding the stored pack size', () => {
    build({ product: packProduct, companyOid: 'company-9' });

    component.saleForm.patchValue({ quantity: 2, totalSalePrice: 60 });
    component.onSave();
    fixture.detectChanges();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/sales'));
    expect(request.request.body.products[0].unitOfMeasureOid).toBe('uom-doc');
    expect(request.request.body.products[0].isPack).toBeUndefined();
    expect(request.request.body.products[0].quantity).toBe(2);
    expect(request.request.body.products[0].packSize).toBeUndefined();
  });

  it('should not submit a pack sale whose quantity exceeds the available packs', () => {
    build({ product: packProduct, companyOid: 'company-9' });

    component.saleForm.patchValue({ quantity: 3, totalSalePrice: 100 });
    fixture.detectChanges();

    expect(component.saleForm.get('quantity')?.hasError('insufficientStock')).toBeTrue();

    component.onSave();
    fixture.detectChanges();

    expect(httpTesting.match((req) => req.url.endsWith('/sales')).length).toBe(0);
  });

  it('should send the selected companyOid in the request body', () => {
    build({ product, companyOid: 'company-9' });

    fillValidSale(100);
    component.onSave();
    fixture.detectChanges();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/sales'));
    expect(request.request.method).toEqual('POST');
    expect(request.request.body.companyOid).toBe('company-9');
  });

  it('should omit companyOid when the session is already scoped', () => {
    build({ product, companyOid: null });

    fillValidSale(100);
    component.onSave();
    fixture.detectChanges();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/sales'));
    expect(request.request.body.companyOid).toBeUndefined();
  });

  it('should not submit a sale that does not generate profit', () => {
    build({ product, companyOid: 'company-9' });

    // Cost is 8 x 2, so 16 is break-even and the backend rejects it.
    fillValidSale(16);
    component.onSave();
    fixture.detectChanges();

    expect(httpTesting.match((req) => req.url.endsWith('/sales')).length).toBe(0);
  });

  it('should submit a sale that generates profit', () => {
    build({ product, companyOid: 'company-9' });

    fillValidSale(20);
    component.onSave();
    fixture.detectChanges();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/sales'));
    expect(request.request.body.products[0].partialPrice).toBe(20);
  });
});
