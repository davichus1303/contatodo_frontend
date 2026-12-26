import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { By } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { ADAPTER_PROVIDERS } from '@core/adapters/adapters.providers';
import { AcquisitionFormComponent } from './acquisition-form.component';
import { BranchAssignmentComponent } from '@shared/components/branch-assignment/branch-assignment.component';
import { AcquisitionFormModel } from './acquisition-form.model';
import { Product } from '@core/domain/models/product.model';
import { AcquisitionType } from '@core/domain/models/acquisition-type.model';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { Branch } from '@core/domain/models/branch.model';

/**
 * Regression coverage for the product autocomplete in the acquisition form.
 *
 * Guards the split from `49adf81`: the container now owns product loading and
 * passes them down as inputs, but the form originally stopped populating its
 * autocomplete list, so existing products never showed up while typing.
 */
describe('AcquisitionFormComponent', () => {
  let component: AcquisitionFormComponent;
  let fixture: ComponentFixture<AcquisitionFormComponent>;
  let httpTesting: HttpTestingController;

  const sampleProducts: Product[] = [
    {
      id: '1',
      name: 'Ceviche',
      description: 'Fish dish',
      barcode: '7501234567890',
      unitOfMeasures: ['uom-lt'],
      stock: 10,
      code: 'P001',
      realCost: 8,
      unitRealCost: 8,
      unitPublicCost: 15,
      urlPhoto: '',
      isActive: true, },
    {
      id: '2',
      name: 'Arroz con pollo',
      description: 'Rice with chicken',
      unitOfMeasures: ['uom-kg'],
      stock: 5,
      code: 'P002',
      realCost: 6,
      unitRealCost: 6,
      unitPublicCost: 12,
      urlPhoto: '',
      isActive: true, },
    {
      id: '3',
      name: 'Docena de empanadas',
      description: 'Pack of empanadas',
      unitOfMeasures: ['uom-doc'],
      packSize: 12,
      stock: 4,
      code: 'P003',
      realCost: 24,
      unitRealCost: 2,
      unitPublicCost: 3,
      urlPhoto: '',
      isActive: true, },
    {
      id: '4',
      name: 'Agua',
      description: 'Bottled water',
      unitOfMeasures: [],
      stock: 20,
      code: 'P004',
      realCost: 10,
      unitRealCost: 10,
      unitPublicCost: 15,
      urlPhoto: '',
      isActive: true, }
  ];

  const sampleUnits: UnitOfMeasure[] = [
    { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false },
    { id: 'uom-lt', name: 'Litro', abrev: 'lt', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false },
    { id: 'uom-doc', name: 'Docena', abrev: 'doc', isActive: true, isDeleted: false, isDivisible: false, isPack: true, isDefault: false }
  ];

  const sampleBranches: Branch[] = [
    { id: 'branch-1', name: 'Centro', isActive: true, isDelete: false },
    { id: 'branch-2', name: 'Norte', isActive: true, isDelete: false },
    { id: 'branch-3', name: 'Sur', isActive: false, isDelete: false }
  ];

  const sampleAcquisitionTypes: AcquisitionType[] = [
    {
      id: 'mercancia',
      name: 'Mercancía',
      isActive: true,
      isDeleted: false,
      affectsInventory: true
    },
    {
      id: 'gasto',
      name: 'Gasto',
      isActive: true,
      isDeleted: false,
      affectsInventory: false
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcquisitionFormComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideAnimationsAsync(),
        ...ADAPTER_PROVIDERS
      ]
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AcquisitionFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('acquisitionTypes', sampleAcquisitionTypes);
    fixture.componentRef.setInput('productOptions', sampleProducts);
    fixture.componentRef.setInput('units', sampleUnits);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTesting.match(() => true).forEach((request) => request.flush({}));
    httpTesting.verify();
  });

  /**
   * Selects an inventory-affecting acquisition type.
   */
  function selectInventoryType(): void {
    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('mercancia');
    component.onAcquisitionTypeChange();
    fixture.detectChanges();
  }

  it('should default the quantity to zero', () => {
    expect(component.acquisitionForm.get('quantity')?.value).toBe(0);
    expect(component.canSaveAcquisition()).toBeFalse();
  });

  it('should expose the product options provided by the container', () => {
    expect(component.productOptions().map((p: Product) => p.name)).toEqual([
      'Ceviche',
      'Arroz con pollo',
      'Docena de empanadas',
      'Agua'
    ]);
  });

  it('should emit the typed term so the container can search products', () => {
    selectInventoryType();

    const terms: string[] = [];
    component.productSearch.subscribe(term => terms.push(term));

    component.acquisitionForm.get('productSearch')?.setValue('cevi');
    fixture.detectChanges();

    expect(terms).toEqual(['cevi']);
  });

  it('should emit an empty term for non-inventory acquisitions', () => {
    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
    component.onAcquisitionTypeChange();

    const terms: string[] = [];
    component.productSearch.subscribe(term => terms.push(term));

    component.acquisitionForm.get('productSearch')?.setValue('Renta');
    fixture.detectChanges();

    expect(terms.every(term => term === '')).toBeTrue();
  });

  it('should emit an empty term once a product option is selected', () => {
    selectInventoryType();

    const terms: string[] = [];
    component.productSearch.subscribe(term => terms.push(term));

    component.selectProduct(sampleProducts[0]);
    fixture.detectChanges();

    expect(terms).toEqual(['']);
    expect(component.canCreateNewProduct()).toBeFalse();
  });

  it('should not flag an existing product as brand-new', () => {
    component.acquisitionForm.get('productSearch')?.setValue('ceviche');
    fixture.detectChanges();

    expect(component.isNewProduct()).toBeFalse();
  });

  it('should flag an unknown product as brand-new', () => {
    component.acquisitionForm.get('productSearch')?.setValue('producto inexistente');
    fixture.detectChanges();

    expect(component.isNewProduct()).toBeTrue();
  });

  it('should not flag a product as brand-new while the search is in flight', () => {
    fixture.componentRef.setInput('isSearchingProducts', true);
    fixture.detectChanges();

    component.acquisitionForm.get('productSearch')?.setValue('producto inexistente');
    fixture.detectChanges();

    expect(component.isNewProduct()).toBeFalse();
  });

  it('should prefill the barcode with a scanned code that matches no product', () => {
    component.acquisitionForm.get('productSearch')?.setValue('7501234567890');
    fixture.detectChanges();

    expect(component.isNewProduct()).toBeTrue();
    expect(component.acquisitionForm.get('barcode')?.value).toBe('7501234567890');
  });

  it('should not prefill the barcode with a non-numeric term', () => {
    component.acquisitionForm.get('productSearch')?.setValue('producto inexistente');
    fixture.detectChanges();

    expect(component.isNewProduct()).toBeTrue();
    expect(component.acquisitionForm.get('barcode')?.value).toBe('');
  });

  it('should not overwrite a barcode already captured for the new product', () => {
    component.acquisitionForm.get('productSearch')?.setValue('7501234567890');
    fixture.detectChanges();
    component.acquisitionForm.get('barcode')?.setValue('999000111222');
    fixture.detectChanges();

    expect(component.acquisitionForm.get('barcode')?.value).toBe('999000111222');
  });

  it('should show the barcode of the selected existing product', () => {
    component.selectProduct(sampleProducts[0]);
    fixture.detectChanges();

    expect(component.acquisitionForm.get('barcode')?.value).toBe('7501234567890');
  });

  it('should emit the barcode captured for a new product', () => {
    selectInventoryType();
    component.acquisitionForm.patchValue({
      productSearch: 'Empanada nueva',
      newProductStock: 10,
      realCost: 120,
      unitPublicCost: 5,
      unitOfMeasure: 'uom-doc',
      packSize: 12,
      barcode: '  7509998887776  '
    });
    fixture.detectChanges();

    let emitted: AcquisitionFormModel | undefined;
    component.save.subscribe(model => (emitted = model));
    component.onSave();

    expect(emitted?.barcode).toBe('  7509998887776  ');
  });

  it('should clear a selected product when switching to a non-inventory type', () => {
    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('mercancia');
    component.onAcquisitionTypeChange();
    component.selectProduct(sampleProducts[0]);
    fixture.detectChanges();

    expect(component.acquisitionForm.get('productSearch')?.value).toBe('Ceviche');

    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
    component.onAcquisitionTypeChange();
    fixture.detectChanges();

    expect(component.acquisitionForm.get('productSearch')?.value).toBe('');
    expect(component.selectedProduct()).toBeNull();
  });

  it('should reset the real cost and product when switching between inventory types', () => {
    const anotherInventoryType: AcquisitionType = {
      id: 'stock',
      name: 'Stock',
      isActive: true,
      isDeleted: false,
      affectsInventory: true
    };
    fixture.componentRef.setInput('acquisitionTypes', [...sampleAcquisitionTypes, anotherInventoryType]);
    fixture.detectChanges();

    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('mercancia');
    component.onAcquisitionTypeChange();
    component.selectProduct(sampleProducts[0]);
    component.acquisitionForm.get('realCost')?.setValue(120);
    fixture.detectChanges();

    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('stock');
    component.onAcquisitionTypeChange();
    fixture.detectChanges();

    expect(component.acquisitionForm.get('productSearch')?.value).toBe('');
    expect(component.selectedProduct()).toBeNull();
    expect(component.acquisitionForm.get('realCost')?.value).toBe(0);
    expect(component.acquisitionForm.get('unitPublicCost')?.value).toBe(0);
    expect(component.acquisitionForm.get('quantity')?.value).toBe(0);
  });

  it('should offer only the units declared by the selected existing product', () => {
    selectInventoryType();
    component.selectProduct(sampleProducts[0]);
    fixture.detectChanges();

    expect(component.availableAcquisitionUnits().map(unit => unit.id)).toEqual(['uom-lt']);
    expect(component.acquisitionForm.get('unitOfMeasure')?.value).toBe('uom-lt');
  });

  it('should fall back to the default catalog unit when the declared units are not loaded', () => {
    fixture.componentRef.setInput('units', [
      { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: true },
      { id: 'uom-lt', name: 'Litro', abrev: 'lt', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false }
    ]);
    fixture.detectChanges();
    selectInventoryType();
    component.selectProduct({ ...sampleProducts[0], unitOfMeasures: ['uom-missing'] });
    fixture.detectChanges();

    expect(component.availableAcquisitionUnits().map(unit => unit.id)).toEqual(['uom-kg', 'uom-lt']);
    expect(component.acquisitionForm.get('unitOfMeasure')?.value).toBe('uom-kg');
  });

  it('should preselect the default unit when the catalog arrives after selecting a product without units', () => {
    fixture.componentRef.setInput('units', []);
    fixture.detectChanges();
    selectInventoryType();
    component.selectProduct(sampleProducts[3]);
    fixture.detectChanges();

    expect(component.acquisitionForm.get('unitOfMeasure')?.value).toBeNull();

    fixture.componentRef.setInput('units', [
      { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: true },
      { id: 'uom-lt', name: 'Litro', abrev: 'lt', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false }
    ]);
    fixture.detectChanges();

    expect(component.acquisitionForm.get('unitOfMeasure')?.value).toBe('uom-kg');
  });

  it('should preselect the company default unit when several units are offered', () => {
    fixture.componentRef.setInput('units', [
      { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false },
      { id: 'uom-lt', name: 'Litro', abrev: 'lt', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: true },
      { id: 'uom-doc', name: 'Docena', abrev: 'doc', isActive: true, isDeleted: false, isDivisible: false, isPack: true, isDefault: false }
    ]);
    fixture.detectChanges();

    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
    component.onAcquisitionTypeChange();
    fixture.detectChanges();

    expect(component.availableAcquisitionUnits().length).toBeGreaterThan(1);
    expect(component.acquisitionForm.get('unitOfMeasure')?.value).toBe('uom-lt');
  });

  it('should not expose the pack size for an existing product', () => {
    selectInventoryType();
    component.selectProduct(sampleProducts[2]);
    fixture.detectChanges();

    expect(component.availableAcquisitionUnits().map(unit => unit.id)).toEqual(['uom-doc']);
    expect(component.hasPackUnitSelected()).toBeFalse();
    expect(component.acquisitionForm.get('packSize')?.value).toBeNull();
  });

  it('should emit only the acquisition unit for an existing product', () => {
    selectInventoryType();
    component.selectProduct(sampleProducts[0]);
    component.acquisitionForm.get('quantity')?.setValue(5);
    fixture.detectChanges();

    let emitted: AcquisitionFormModel | undefined;
    component.save.subscribe(model => (emitted = model));
    component.onSave();

    expect(emitted?.unitOfMeasures).toEqual([]);
    expect(emitted?.unitOfMeasure).toBe('uom-lt');
    expect(emitted?.packSize).toBeNull();
  });

  it('should backfill the selected unit for an existing product without units', () => {
    selectInventoryType();
    component.selectProduct(sampleProducts[3]);
    fixture.detectChanges();

    expect(component.availableAcquisitionUnits().map(unit => unit.id)).toEqual([
      'uom-doc',
      'uom-kg',
      'uom-lt'
    ]);

    component.acquisitionForm.get('unitOfMeasure')?.setValue('uom-kg');
    component.acquisitionForm.get('quantity')?.setValue(5);
    fixture.detectChanges();

    let emitted: AcquisitionFormModel | undefined;
    component.save.subscribe(model => (emitted = model));
    component.onSave();

    expect(emitted?.unitOfMeasures).toEqual(['uom-kg']);
    expect(emitted?.unitOfMeasure).toBe('uom-kg');
    expect(emitted?.packSize).toBeNull();
  });

  it('should offer the full active catalog as acquisition units for a new product', () => {
    selectInventoryType();
    component.acquisitionForm.get('productSearch')?.setValue('Empanada nueva');
    fixture.detectChanges();

    expect(component.isNewProduct()).toBeTrue();
    expect(component.availableAcquisitionUnits().map(unit => unit.id)).toEqual([
      'uom-doc',
      'uom-kg',
      'uom-lt'
    ]);

    component.acquisitionForm.get('unitOfMeasure')?.setValue('uom-doc');
    fixture.detectChanges();

    expect(component.hasPackUnitSelected()).toBeTrue();
    expect(component.acquisitionForm.get('packSize')?.invalid).toBeTrue();

    component.acquisitionForm.get('packSize')?.setValue(12);
    expect(component.acquisitionForm.get('packSize')?.valid).toBeTrue();
  });

  it('should emit the acquisition unit as the new-product unit and pack size', () => {
    selectInventoryType();
    component.acquisitionForm.patchValue({
      productSearch: 'Empanada nueva',
      newProductStock: 10,
      realCost: 120,
      unitPublicCost: 5,
      unitOfMeasure: 'uom-doc',
      packSize: 12
    });
    fixture.detectChanges();

    let emitted: AcquisitionFormModel | undefined;
    component.save.subscribe(model => (emitted = model));
    component.onSave();

    expect(emitted?.isNewProduct).toBeTrue();
    expect(emitted?.unitOfMeasures).toEqual(['uom-doc']);
    expect(emitted?.unitOfMeasure).toBe('uom-doc');
    expect(emitted?.packSize).toBe(12);
  });

  it('should clear the pack size when the acquisition unit is not a pack', () => {
    selectInventoryType();
    component.acquisitionForm.patchValue({
      productSearch: 'Empanada nueva',
      unitOfMeasure: 'uom-doc',
      packSize: 12
    });
    fixture.detectChanges();

    expect(component.hasPackUnitSelected()).toBeTrue();

    component.acquisitionForm.get('unitOfMeasure')?.setValue('uom-kg');
    fixture.detectChanges();

    expect(component.hasPackUnitSelected()).toBeFalse();
    expect(component.acquisitionForm.get('packSize')?.value).toBeNull();
  });

  it('should offer the full active catalog for non-inventory acquisitions', () => {
    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
    component.onAcquisitionTypeChange();
    fixture.detectChanges();

    expect(component.availableAcquisitionUnits().map(unit => unit.id)).toEqual([
      'uom-doc',
      'uom-kg',
      'uom-lt'
    ]);
    expect(component.acquisitionForm.get('unitOfMeasure')?.invalid).toBeTrue();
  });

  it('should require the acquisition unit for non-inventory acquisitions', () => {
    component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
    component.onAcquisitionTypeChange();
    component.acquisitionForm.patchValue({ productSearch: 'Renta', realCost: 100 });
    fixture.detectChanges();

    expect(component.canSaveAcquisition()).toBeFalse();

    component.acquisitionForm.get('unitOfMeasure')?.setValue('uom-kg');

    expect(component.canSaveAcquisition()).toBeTrue();
  });

  describe('branch assignments', () => {
    /**
     * Prepares a valid inventory acquisition of 5 units with branches loaded.
     */
    function setupInventoryFormWithBranches(branches: Branch[]): void {
      fixture.componentRef.setInput('branches', branches);
      fixture.detectChanges();
      selectInventoryType();
      component.selectProduct(sampleProducts[0]);
      component.acquisitionForm.get('quantity')?.setValue(5);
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

    function assignBranch(branchOid: string, quantity: number): void {
      const child = branchComponent();
      child.onBranchSelected(branchOid);
      child.onBranchQuantityInput({ target: { value: String(quantity) } } as unknown as Event);
      child.addBranchAssignment();
      fixture.detectChanges();
    }

    it('should hide the branch section when no branches are loaded', () => {
      selectInventoryType();
      component.selectProduct(sampleProducts[0]);
      fixture.detectChanges();

      expect(component.showBranchSection()).toBeFalse();
      expect(component.branchAssignmentsValid()).toBeTrue();
    });

    it('should hide the branch section for non-inventory acquisitions', () => {
      fixture.componentRef.setInput('branches', sampleBranches);
      fixture.detectChanges();
      component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
      component.onAcquisitionTypeChange();
      fixture.detectChanges();

      expect(component.showBranchSection()).toBeFalse();
      expect(component.branchAssignmentsValid()).toBeTrue();
    });

    it('should offer only active branches that are not yet assigned', () => {
      setupInventoryFormWithBranches(sampleBranches);

      expect(branchComponent().selectableBranches().map(branch => branch.id)).toEqual(['branch-1', 'branch-2']);

      assignBranch('branch-1', 5);

      expect(branchComponent().selectableBranches().map(branch => branch.id)).toEqual(['branch-2']);
    });

    it('should require at least one branch assignment when branches exist', () => {
      setupInventoryFormWithBranches(sampleBranches);

      expect(component.canSaveAcquisition()).toBeFalse();

      assignBranch('branch-1', 5);

      expect(component.canSaveAcquisition()).toBeTrue();
    });

    it('should derive the acquired quantity from the branch total', () => {
      setupInventoryFormWithBranches(sampleBranches);

      assignBranch('branch-1', 3);
      expect(component.acquisitionForm.get('quantity')?.value).toBe(3);

      assignBranch('branch-2', 2);
      expect(component.acquisitionForm.get('quantity')?.value).toBe(5);

      branchComponent().onAssignmentQuantityChanged('branch-2', { target: { value: '4' } } as unknown as Event);
      fixture.detectChanges();

      expect(component.acquisitionForm.get('quantity')?.value).toBe(7);
      expect(component.canSaveAcquisition()).toBeTrue();
    });

    it('should derive the initial stock from the branch total for new products', () => {
      fixture.componentRef.setInput('branches', sampleBranches);
      fixture.detectChanges();
      selectInventoryType();
      component.acquisitionForm.get('productSearch')?.setValue('Producto nuevo');
      fixture.detectChanges();

      assignBranch('branch-1', 4);
      assignBranch('branch-2', 3);

      expect(component.acquisitionForm.get('newProductStock')?.value).toBe(7);
      expect(component.acquisitionForm.get('quantity')?.value).toBe(0);
    });

    it('should default the real cost from the unit real cost and branch total', () => {
      setupInventoryFormWithBranches(sampleBranches);

      expect(component.isUnitRealCostEditable()).toBeTrue();
      expect(component.manualUnitRealCost()).toBe(8);

      assignBranch('branch-1', 3);
      expect(component.acquisitionForm.get('realCost')?.value).toBe(24);

      assignBranch('branch-2', 2);
      expect(component.acquisitionForm.get('realCost')?.value).toBe(40);
    });

    it('should recompute the real cost when the unit real cost is edited', () => {
      setupInventoryFormWithBranches(sampleBranches);
      assignBranch('branch-1', 3);
      assignBranch('branch-2', 2);

      component.onUnitRealCostInput({ target: { value: '10' } } as unknown as Event);

      expect(component.acquisitionForm.get('realCost')?.value).toBe(50);
    });

    it('should multiply the pack size into the real cost default for pack acquisitions', () => {
      setupInventoryFormWithBranches(sampleBranches);
      component.selectProduct(sampleProducts[2]);
      fixture.detectChanges();

      assignBranch('branch-1', 2);

      expect(component.manualUnitRealCost()).toBe(2);
      expect(component.acquisitionForm.get('realCost')?.value).toBe(48);
    });

    it('should keep the unit real cost read-only for new products', () => {
      fixture.componentRef.setInput('branches', sampleBranches);
      fixture.detectChanges();
      selectInventoryType();
      component.acquisitionForm.get('productSearch')?.setValue('Producto nuevo');
      fixture.detectChanges();

      expect(component.isUnitRealCostEditable()).toBeFalse();
      expect(component.manualUnitRealCost()).toBeNull();
    });

    it('should emit the branch assignments in the save model', () => {
      setupInventoryFormWithBranches(sampleBranches);
      assignBranch('branch-1', 3);
      assignBranch('branch-2', 2);

      let emitted: AcquisitionFormModel | undefined;
      component.save.subscribe(model => (emitted = model));
      component.onSave();

      expect(emitted?.branches).toEqual([
        { branchOid: 'branch-1', branchName: 'Centro', quantity: 3 },
        { branchOid: 'branch-2', branchName: 'Norte', quantity: 2 }
      ]);
      expect(emitted?.quantity).toBe(5);
    });

    it('should not emit branch assignments for non-inventory acquisitions', () => {
      fixture.componentRef.setInput('branches', sampleBranches);
      fixture.detectChanges();
      component.acquisitionForm.get('acquisitionTypeOid')?.setValue('gasto');
      component.onAcquisitionTypeChange();
      component.branchAssignments.set([{ branchOid: 'branch-1', branchName: 'Centro', quantity: 5 }]);
      component.acquisitionForm.patchValue({ productSearch: 'Renta', realCost: 100 });
      component.acquisitionForm.get('unitOfMeasure')?.setValue('uom-kg');
      fixture.detectChanges();

      let emitted: AcquisitionFormModel | undefined;
      component.save.subscribe(model => (emitted = model));
      component.onSave();

      expect(emitted?.branches).toEqual([]);
    });
  });
});