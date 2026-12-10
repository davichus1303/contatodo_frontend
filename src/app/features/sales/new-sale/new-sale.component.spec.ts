import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ADAPTER_PROVIDERS } from '@core/adapters/adapters.providers';
import { NewSaleComponent } from './new-sale.component';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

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
