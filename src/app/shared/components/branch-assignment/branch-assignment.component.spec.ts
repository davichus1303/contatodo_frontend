import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { BranchAssignmentComponent } from './branch-assignment.component';
import { Branch } from '@core/domain/models/branch.model';
import { I18nService } from '@core/i18n/i18n.service';

/**
 * Coverage for the shared branch assignment table used by the product and
 * acquisition forms.
 */
describe('BranchAssignmentComponent', () => {
  let fixture: ComponentFixture<BranchAssignmentComponent>;
  let component: BranchAssignmentComponent;

  const branches: Branch[] = [
    { id: 'b1', name: 'Bodega', isDelete: false, isActive: true },
    { id: 'b2', name: 'Tienda', isDelete: false, isActive: true },
    { id: 'b3', name: 'Inactiva', isDelete: false, isActive: false }
  ];

  const i18nMock = {
    translate: jasmine.createSpy('translate').and.callFake((key: string) => key)
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BranchAssignmentComponent],
      providers: [
        provideAnimationsAsync(),
        { provide: I18nService, useValue: i18nMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BranchAssignmentComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('branches', branches);
    fixture.detectChanges();
  });

  function selectBranch(branchOid: string): void {
    component.onBranchSelected(branchOid);
  }

  function typeQuantity(value: string): void {
    component.onBranchQuantityInput({ target: { value } } as unknown as Event);
  }

  it('should render nothing when the branch catalog is empty', () => {
    fixture.componentRef.setInput('branches', []);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.branch-assignment-section')).toBeNull();
  });

  it('should offer every catalog branch before any assignment', () => {
    expect(component.selectableBranches().map(branch => branch.id)).toEqual(['b1', 'b2', 'b3']);
  });

  it('should add a branch assignment and reset the draft selection', () => {
    selectBranch('b1');
    typeQuantity('10');
    component.addBranchAssignment();

    expect(component.assignments()).toEqual([
      { branchOid: 'b1', branchName: 'Bodega', quantity: 10 }
    ]);
    expect(component.selectedBranchOid()).toBeNull();
    expect(component.branchQuantity()).toBeNull();
  });

  it('should remove an assigned branch from the selector', () => {
    selectBranch('b1');
    typeQuantity('10');
    component.addBranchAssignment();

    expect(component.selectableBranches().map(branch => branch.id)).toEqual(['b2', 'b3']);
  });

  it('should not add without a selected branch or a valid quantity', () => {
    selectBranch('b1');
    component.addBranchAssignment();
    expect(component.assignments()).toEqual([]);

    typeQuantity('2.5');
    component.addBranchAssignment();
    expect(component.assignments()).toEqual([]);

    typeQuantity('abc');
    component.addBranchAssignment();
    expect(component.assignments()).toEqual([]);
  });

  it('should reject quantities below the configured minimum', () => {
    fixture.componentRef.setInput('minQuantity', 1);
    selectBranch('b1');
    typeQuantity('0');

    expect(component.canAddBranch()).toBeFalse();
    component.addBranchAssignment();
    expect(component.assignments()).toEqual([]);

    typeQuantity('1');
    expect(component.canAddBranch()).toBeTrue();
  });

  it('should ignore invalid quantity edits in the table', () => {
    component.assignments.set([{ branchOid: 'b1', branchName: 'Bodega', quantity: 10 }]);
    fixture.detectChanges();

    component.onAssignmentQuantityChanged('b1', { target: { value: '' } } as unknown as Event);
    component.onAssignmentQuantityChanged('b1', { target: { value: '1.5' } } as unknown as Event);

    expect(component.assignments()[0].quantity).toBe(10);

    component.onAssignmentQuantityChanged('b1', { target: { value: '7' } } as unknown as Event);

    expect(component.assignments()[0].quantity).toBe(7);
  });

  it('should ignore table quantity edits below the configured minimum', () => {
    fixture.componentRef.setInput('minQuantity', 1);
    component.assignments.set([{ branchOid: 'b1', branchName: 'Bodega', quantity: 10 }]);
    fixture.detectChanges();

    component.onAssignmentQuantityChanged('b1', { target: { value: '0' } } as unknown as Event);

    expect(component.assignments()[0].quantity).toBe(10);
  });

  it('should emit the branch total on every table change', () => {
    const totals: number[] = [];
    component.totalQuantity.subscribe(total => totals.push(total));

    selectBranch('b1');
    typeQuantity('10');
    component.addBranchAssignment();
    selectBranch('b2');
    typeQuantity('5');
    component.addBranchAssignment();

    component.onAssignmentQuantityChanged('b2', { target: { value: '7' } } as unknown as Event);
    component.removeBranchAssignment('b1');

    expect(totals).toEqual([10, 15, 17, 7]);
  });

  it('should emit a zero total when the last assignment is removed', () => {
    const totals: number[] = [];
    component.totalQuantity.subscribe(total => totals.push(total));
    component.assignments.set([{ branchOid: 'b1', branchName: 'Bodega', quantity: 10 }]);

    component.removeBranchAssignment('b1');

    expect(totals).toEqual([0]);
  });

  it('should remove a branch assignment', () => {
    component.assignments.set([
      { branchOid: 'b1', branchName: 'Bodega', quantity: 10 },
      { branchOid: 'b2', branchName: 'Tienda', quantity: 5 }
    ]);

    component.removeBranchAssignment('b1');

    expect(component.assignments().map(assignment => assignment.branchOid)).toEqual(['b2']);
  });
});
