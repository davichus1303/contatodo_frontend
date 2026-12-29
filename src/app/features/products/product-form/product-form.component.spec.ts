import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { By } from '@angular/platform-browser';
import { MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { ProductFormComponent } from './product-form.component';
import { BranchAssignmentComponent } from '@shared/components/branch-assignment/branch-assignment.component';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { I18nService } from '@core/i18n/i18n.service';
import { Product } from '@core/domain/models/product.model';
import { Branch } from '@core/domain/models/branch.model';
import { ProductFormPayload } from '@core/application/dto/product-request.dto';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';

describe('ProductFormComponent', () => {
  let fixture: ComponentFixture<ProductFormComponent>;
  let component: ProductFormComponent;

  const units: UnitOfMeasure[] = [
    { id: 'uom-lt', name: 'Litro', abrev: 'lt', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false },
    { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false }
  ];

  const packUnit: UnitOfMeasure = {
    id: 'uom-doc',
    name: 'Docena',
    abrev: 'doc',
    isActive: true,
    isDeleted: false,
    isDivisible: false,
    isPack: true,
    isDefault: false
  };

  const product: Product = {
    id: 'p1',
    name: 'Ceviche',
    description: 'Fish dish',
    unitOfMeasures: ['uom-lt'],
    stock: 10,
    code: 'P001',
    realCost: 8,
    unitRealCost: 8,
    unitPublicCost: 15,
    isActive: true
  };

  const branches: Branch[] = [
    { id: 'b1', name: 'Bodega', isDelete: false, isActive: true },
    { id: 'b2', name: 'Tienda', isDelete: false, isActive: true }
  ];

  const catalogMock = {
    getActiveUnits: jasmine.createSpy('getActiveUnits').and.returnValue(of(units))
  };
  const i18nMock = {
    translate: jasmine.createSpy('translate').and.callFake((key: string) => key)
  };
  const dialogRefMock = {
    close: jasmine.createSpy('close')
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductFormComponent],
      providers: [
        provideAnimationsAsync(),
        { provide: UnitOfMeasureCatalogService, useValue: catalogMock },
        { provide: I18nService, useValue: i18nMock },
        { provide: MatDialogRef, useValue: dialogRefMock }
      ]
    }).compileComponents();

    catalogMock.getActiveUnits.calls.reset();
    catalogMock.getActiveUnits.and.returnValue(of(units));
  });

  /**
   * Creates the form with the supplied product and edition state.
   *
   * @param currentProduct Product loaded in the dialog, if any.
   * @param isEdit Whether the form edits an existing product.
   */
  function createForm(
    currentProduct: Product | null,
    isEdit: boolean,
    availableBranches: Branch[] = []
  ): void {
    fixture = TestBed.createComponent(ProductFormComponent);
    component = fixture.componentInstance;
    component.product = currentProduct;
    component.isEdit = isEdit;
    component.companyOid = 'company-1';
    component.availableBranches = availableBranches;
    fixture.detectChanges();
  }

  /**
   * Returns the shared branch assignment child component.
   *
   * @returns Rendered branch assignment component instance.
   */
  function branchComponent(): BranchAssignmentComponent {
    return fixture.debugElement
      .query(By.directive(BranchAssignmentComponent))
      .componentInstance as BranchAssignmentComponent;
  }

  /**
   * Assigns a branch quantity through the shared child component.
   *
   * @param branchOid Branch to assign.
   * @param quantity Quantity to assign.
   */
  function assignBranch(branchOid: string, quantity: number): void {
    const child = branchComponent();
    child.onBranchSelected(branchOid);
    child.onBranchQuantityInput({ target: { value: String(quantity) } } as unknown as Event);
    child.addBranchAssignment();
    fixture.detectChanges();
  }

  it('should load the active units for the company', () => {
    createForm(product, true);

    expect(catalogMock.getActiveUnits).toHaveBeenCalledWith('company-1');
    expect(component.units().map((unit) => unit.name)).toEqual(['Litro', 'Kilogramo']);
  });

  it('should initialize the selection with the units of the product', () => {
    createForm(product, true);

    expect(component.form()?.value.unitOfMeasures).toEqual(['uom-lt']);
  });

  it('should emit the selected units in the payload', () => {
    createForm(null, false);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      unitOfMeasures: ['uom-lt', 'uom-kg'],
      stock: 5,
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });

    spyOn(component.formSubmit, 'emit');
    component.submit();

    expect(component.formSubmit.emit).toHaveBeenCalledWith(
      jasmine.objectContaining({ unitOfMeasures: ['uom-lt', 'uom-kg'] })
    );
  });

  it('should not emit when the create form has no unit selected', () => {
    createForm(null, false);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      unitOfMeasures: [],
      stock: 5,
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });

    spyOn(component.formSubmit, 'emit');
    component.submit();

    expect(component.formSubmit.emit).not.toHaveBeenCalled();
    expect(form?.controls['unitOfMeasures'].invalid).toBeTrue();
  });

  it('should require the pack size when a pack unit is selected', () => {
    catalogMock.getActiveUnits.and.returnValue(of([...units, packUnit]));
    createForm(null, false);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      unitOfMeasures: ['uom-doc'],
      stock: 5,
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });

    expect(component.hasPackUnitSelected()).toBeTrue();
    expect(form?.controls['packSize'].invalid).toBeTrue();

    form?.patchValue({ packSize: 12 });

    expect(form?.controls['packSize'].valid).toBeTrue();
  });

  it('should emit the pack size when a pack unit is selected', () => {
    catalogMock.getActiveUnits.and.returnValue(of([...units, packUnit]));
    createForm(null, false);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      unitOfMeasures: ['uom-doc'],
      packSize: 12,
      stock: 5,
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });

    let emitted: ProductFormPayload | undefined;
    component.formSubmit.subscribe((payload) => (emitted = payload));
    component.submit();

    expect(emitted?.packSize).toBe(12);
  });

  it('should omit the pack size when no pack unit is selected', () => {
    createForm(null, false);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      unitOfMeasures: ['uom-lt'],
      packSize: 12,
      stock: 5,
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });

    let emitted: ProductFormPayload | undefined;
    component.formSubmit.subscribe((payload) => (emitted = payload));
    component.submit();

    expect(emitted?.packSize).toBeUndefined();
  });

  it('should initialize the pack size from the edited product', () => {
    catalogMock.getActiveUnits.and.returnValue(of([...units, packUnit]));
    createForm({ ...product, unitOfMeasures: ['uom-doc'], packSize: 12 }, true);

    expect(component.form()?.value.packSize).toBe(12);
    expect(component.hasPackUnitSelected()).toBeTrue();
  });

  it('should emit the trimmed barcode in the payload', () => {
    createForm(null, false);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      barcode: '  7501234567890  ',
      unitOfMeasures: ['uom-lt'],
      stock: 5,
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });

    let emitted: ProductFormPayload | undefined;
    component.formSubmit.subscribe((payload) => (emitted = payload));
    component.submit();

    expect(emitted?.barcode).toBe('7501234567890');
  });

  it('should emit an empty barcode when the field is cleared', () => {
    createForm({ ...product, barcode: '7501234567890' }, true);
    component.form()?.patchValue({ barcode: '' });

    let emitted: ProductFormPayload | undefined;
    component.formSubmit.subscribe((payload) => (emitted = payload));
    component.submit();

    expect(emitted?.barcode).toBe('');
  });

  it('should initialize the barcode from the edited product', () => {
    createForm({ ...product, barcode: '7501234567890' }, true);

    expect(component.form()?.value.barcode).toBe('7501234567890');
  });

  it('should reject a barcode longer than the backend limit', () => {
    createForm(null, false);
    const form = component.form();

    form?.patchValue({ barcode: 'x'.repeat(65) });
    expect(form?.controls['barcode'].invalid).toBeTrue();

    form?.patchValue({ barcode: 'x'.repeat(64) });
    expect(form?.controls['barcode'].valid).toBeTrue();
  });

  it('should initialize the branch assignments from the edited product', () => {
    createForm(
      {
        ...product,
        stock: 500,
        branches: [
          { branchOid: 'b1', branchName: 'Bodega', quantity: 450 },
          { branchOid: 'b2', branchName: 'Tienda', quantity: 50 }
        ]
      },
      true,
      branches
    );

    expect(component.branchAssignments().map((branch) => branch.branchName)).toEqual([
      'Bodega',
      'Tienda'
    ]);
    expect(component.form()?.value.stock).toBe(500);
  });

  it('should assign a branch quantity and derive the total stock', () => {
    createForm(null, false, branches);

    assignBranch('b1', 450);
    assignBranch('b2', 50);

    expect(component.branchAssignments().map((branch) => branch.quantity)).toEqual([450, 50]);
    expect(component.form()?.value.stock).toBe(500);
    expect(branchComponent().selectableBranches().length).toBe(0);
  });

  it('should emit the branch assignments on submit', () => {
    createForm(null, false, branches);
    const form = component.form();
    form?.patchValue({
      name: 'Empanada',
      description: 'Baked pastry',
      unitOfMeasures: ['uom-lt'],
      realCost: 2,
      unitRealCost: 2,
      unitPublicCost: 6
    });
    assignBranch('b1', 450);

    let emitted: ProductFormPayload | undefined;
    component.formSubmit.subscribe((payload) => (emitted = payload));
    component.submit();

    expect(emitted?.branches).toEqual([{ branchOid: 'b1', quantity: 450 }]);
    expect(emitted?.stock).toBe(450);
  });

  it('should clear the branch assignments and stock when the last branch is removed', () => {
    createForm(
      {
        ...product,
        stock: 450,
        branches: [{ branchOid: 'b1', branchName: 'Bodega', quantity: 450 }]
      },
      true,
      branches
    );

    branchComponent().removeBranchAssignment('b1');
    fixture.detectChanges();

    let emitted: ProductFormPayload | undefined;
    component.formSubmit.subscribe((payload) => (emitted = payload));
    component.submit();

    expect(component.form()?.value.stock).toBe(0);
    expect(emitted?.branches).toEqual([]);
  });
});
