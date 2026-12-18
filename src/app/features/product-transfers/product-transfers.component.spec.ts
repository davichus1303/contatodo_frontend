import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { ProductTransfersComponent } from './product-transfers.component';
import { ProductTransferDetailDialogComponent } from './product-transfer-detail-dialog/product-transfer-detail-dialog.component';
import { ProductTransfersService } from '@core/application/product-transfers/product-transfers.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { I18nService } from '@core/i18n/i18n.service';
import { ProductTransferPage } from '@core/application/dto/product-transfer-page.dto';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { ConfirmationDialogData } from '@shared/interfaces/confirmation-dialog.interfaces';
import { ConfirmationDialogComponent } from '@shared/components/confirmation-dialog/confirmation-dialog.component';
import { STORAGE_PORT_STUB_PROVIDER } from '@shared/testing/ports.stub';
import { formatDateISO } from '@shared/utils/format.utils';
import { ProductTransfer, ProductTransferItem } from '@core/domain/models/product-transfer.model';

/**
 * Builds one transfer line with the branch snapshots shown on the cards.
 *
 * @param productOid Product identifier.
 * @param productName Product name.
 * @param quantity Transferred quantity.
 * @returns Transfer line accepted by the domain model.
 */
function line(productOid: string, productName: string, quantity: number): ProductTransferItem {
  return {
    productOid,
    productName,
    quantity,
    unitOfMeasureOid: 'uom-kg',
    unitName: 'Kilogramo',
    originBranchOid: 'b1',
    originBranchName: 'Norte',
    destinationBranchOid: 'b2',
    destinationBranchName: 'Centro'
  };
}

/**
 * Coverage for the product transfer list cards and their actions.
 */
describe('ProductTransfersComponent', () => {
  let component: ProductTransfersComponent;
  let fixture: ComponentFixture<ProductTransfersComponent>;
  let getPageSpy: jasmine.Spy;
  let deleteSpy: jasmine.Spy;
  let dialogOpenSpy: jasmine.Spy;
  let routerNavigateSpy: jasmine.Spy;
  let successSpy: jasmine.Spy;

  const transfer: ProductTransfer = {
    id: 't1',
    products: [
      line('p1', 'Arroz', 2),
      line('p2', 'Azúcar', 3),
      line('p3', 'Aceite', 1),
      line('p4', 'Fideos', 4),
      line('p5', 'Sal', 6)
    ],
    isDeleted: false,
    createdDate: '2026-12-01T10:00:00.000Z'
  };

  const page: ProductTransferPage = {
    content: [transfer],
    size: 10,
    hasNext: false,
    hasPrevious: false,
    nextCursor: null,
    previousCursor: null
  };

  beforeEach(() => {
    getPageSpy = jasmine
      .createSpy('getTransfersPage')
      .and.returnValue(of({ status: 200, message: 'OK', data: page } as ApiResponse<ProductTransferPage>));
    deleteSpy = jasmine
      .createSpy('deleteTransfer')
      .and.returnValue(of({ status: 200, message: 'OK', data: {} }));
    dialogOpenSpy = jasmine
      .createSpy('open')
      .and.returnValue({ afterClosed: () => of(true) });
    routerNavigateSpy = jasmine.createSpy('navigate');
    successSpy = jasmine.createSpy('success');

    TestBed.configureTestingModule({
      imports: [ProductTransfersComponent],
      providers: [
        {
          provide: ProductTransfersService,
          useValue: { getTransfersPage: getPageSpy, deleteTransfer: deleteSpy }
        },
        {
          provide: CompaniesService,
          useValue: {
            getActiveCompanies: jasmine.createSpy('getActiveCompanies').and.returnValue(
              of({ status: 200, message: 'OK', data: [] })
            )
          }
        },
        {
          provide: PermissionService,
          useValue: { isRoot: () => false, hasAccessByLink: () => of(true) }
        },
        { provide: NotificationService, useValue: { success: successSpy, error: jasmine.createSpy('error') } },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: Router, useValue: { navigate: routerNavigateSpy } },
        { provide: MatDialog, useValue: { open: dialogOpenSpy } },
        STORAGE_PORT_STUB_PROVIDER,
        provideAnimationsAsync()
      ]
    });

    fixture = TestBed.createComponent(ProductTransfersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.inject(CompanySelectionService).select(null);
  });

  it('should load one page of ten cards by default', () => {
    expect(component.pageSize()).toBe(10);
    expect(getPageSpy).toHaveBeenCalledTimes(1);

    const query = getPageSpy.calls.mostRecent().args[0];
    expect(query.size).toBe(10);
    expect(query.direction).toBe('next');
    expect(query.cursor).toBeUndefined();
    expect(query.companyOid).toBeUndefined();
    expect(formatDateISO(query.startDate as Date)).toBe(formatDateISO(new Date()));
    expect(formatDateISO(query.endDate as Date)).toBe(formatDateISO(new Date()));
    expect(fixture.nativeElement.querySelectorAll('.transfer-card').length).toBe(1);
  });

  it('should reload the first page with the selected date range', () => {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);
    const endDate = new Date();
    endDate.setDate(endDate.getDate() - 1);

    component.dateRangeForm.patchValue({ startDate, endDate });
    fixture.detectChanges();

    const searchButton: HTMLButtonElement | null = fixture.nativeElement.querySelector('.date-filters .search-btn');
    searchButton?.click();

    expect(getPageSpy).toHaveBeenCalledTimes(2);
    const query = getPageSpy.calls.mostRecent().args[0];
    expect(formatDateISO(query.startDate as Date)).toBe(formatDateISO(startDate));
    expect(formatDateISO(query.endDate as Date)).toBe(formatDateISO(endDate));
    expect(query.cursor).toBeUndefined();
  });

  it('should show the branch names, three product previews and a blurred fourth product', () => {
    expect(component.previewProducts(transfer).length).toBe(3);
    expect(component.blurredProduct(transfer)?.productName).toBe('Fideos');

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Norte');
    expect(text).toContain('Centro');
    expect(text).toContain('Arroz');
    expect(text).toContain('Azúcar');
    expect(text).toContain('Aceite');

    const visibleLines = fixture.nativeElement.querySelectorAll('.product-line:not(.blurred)');
    expect(visibleLines.length).toBe(3);

    const blurredLine: HTMLElement | null = fixture.nativeElement.querySelector('.product-line.blurred');
    expect(blurredLine?.textContent).toContain('Fideos');
    expect(fixture.nativeElement.textContent).toContain('+2');
  });

  it('should navigate to the edit form when the card edit action is clicked', () => {
    const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('.card-actions button');
    buttons[0].click();

    expect(routerNavigateSpy).toHaveBeenCalledWith(['/product-transfer', 'edit', 't1']);
  });

  it('should open the read-only detail dialog from the card action', () => {
    const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('.card-actions button');
    buttons[2].click();

    expect(dialogOpenSpy).toHaveBeenCalled();
    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(ProductTransferDetailDialogComponent);
    expect(dialogOpenSpy.calls.mostRecent().args[1].data.transfer).toBe(transfer);
  });

  it('should confirm a delete and reload the first page', () => {
    const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('.card-actions button');
    buttons[1].click();

    const data = dialogOpenSpy.calls.mostRecent().args[1].data as ConfirmationDialogData;
    expect(dialogOpenSpy.calls.mostRecent().args[0]).toBe(ConfirmationDialogComponent);
    expect(data.messageParams).toEqual({ id: 't1' });
    expect(deleteSpy).toHaveBeenCalledWith('t1', undefined);
    expect(successSpy).toHaveBeenCalledWith('PRODUCT_TRANSFERS.DELETED');
    expect(getPageSpy).toHaveBeenCalledTimes(2);
  });
});
