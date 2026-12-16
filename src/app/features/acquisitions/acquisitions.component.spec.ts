import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { of, throwError } from 'rxjs';
import { AcquisitionsComponent } from './acquisitions.component';
import { AcquisitionsService } from '@core/application/acquisitions/acquisitions.service';
import { CompaniesService } from '@core/application/companies/companies.service';
import { UnitOfMeasureCatalogService } from '@core/application/unit-of-measures/unit-of-measure-catalog.service';
import { CompanySelectionService } from '@core/application/companies/company-selection.service';
import { PermissionService } from '@core/application/permissions/permission.service';
import { NotificationService } from '@core/application/notifications/notification.service';
import { I18nService } from '@core/i18n/i18n.service';
import { Company } from '@core/domain/models/company.model';
import { Acquisition, AcquisitionSummary } from '@core/domain/models/acquisition.model';
import { AcquisitionPage } from '@core/application/dto/acquisition-page.dto';
import { UnitOfMeasure } from '@core/domain/models/unit-of-measure.model';
import { ApiResponse } from '@core/application/ports/api-response.interface';
import { Router } from '@angular/router';
import { ACQUISITIONS_CONSTANTS } from '@shared/constants/acquisitions.constants';
import { STORAGE_PORT_STUB_PROVIDER } from '@shared/testing/ports.stub';

const companiesData: Company[] = [
  { id: 'company-1', name: 'VichoBox', isActive: true, isDeleted: false },
  { id: 'company-2', name: 'DISTR', isActive: true, isDeleted: false }
];

const acquisitionsData: Acquisition[] = [
  {
    id: 'a1',
    productName: 'Arroz',
    acquisitionType: 'Mercancia',
    unitOfMeasure: 'uom-kg',
    unitOfMeasureOid: 'uom-kg',
    packSize: 12,
    quantity: 5,
    realCost: 50,
    unitRealCost: 10,
    unitPublicCost: 15,
    acquisitionDate: '2026-08-21T10:00:00'
  }
];

const summaryData: AcquisitionSummary = {
  totalInvestment: 20,
  totalExpenses: 50
};

const unitsData: UnitOfMeasure[] = [
  { id: 'uom-kg', name: 'Kilogramo', abrev: 'kg', isActive: true, isDeleted: false, isDivisible: true, isPack: false, isDefault: false }
];

/**
 * Builds a cursor page response around the given acquisitions.
 *
 * @param content Acquisitions of the page.
 * @param overrides Navigation metadata overrides.
 * @returns API response with the page.
 */
function pageResponse(
  content: Acquisition[],
  overrides: Partial<AcquisitionPage> = {}
): ApiResponse<AcquisitionPage> {
  const page: AcquisitionPage = {
    content,
    size: 10,
    hasNext: true,
    hasPrevious: false,
    nextCursor: 'cursor-next',
    previousCursor: null,
    ...overrides
  };
  return { status: 200, message: 'OK', data: page };
}

/**
 * Builds a summary response.
 *
 * @param summary Summary payload.
 * @returns API response with the summary.
 */
function summaryResponse(summary: AcquisitionSummary): ApiResponse<AcquisitionSummary> {
  return { status: 200, message: 'OK', data: summary };
}

describe('AcquisitionsComponent', () => {
  let component: AcquisitionsComponent;
  let fixture: ComponentFixture<AcquisitionsComponent>;
  let getAcquisitionsPageSpy: jasmine.Spy;
  let getAcquisitionsSummarySpy: jasmine.Spy;
  let getActiveCompaniesSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;

  beforeEach(() => {
    getAcquisitionsPageSpy = jasmine
      .createSpy('getAcquisitionsPage')
      .and.returnValue(of(pageResponse(acquisitionsData)));
    getAcquisitionsSummarySpy = jasmine
      .createSpy('getAcquisitionsSummary')
      .and.returnValue(of(summaryResponse(summaryData)));
    getActiveCompaniesSpy = jasmine
      .createSpy('getActiveCompanies')
      .and.returnValue(of({ status: 200, message: 'OK', data: companiesData } as ApiResponse<Company[]>));
    errorSpy = jasmine.createSpy('error');

    TestBed.configureTestingModule({
      imports: [AcquisitionsComponent],
      providers: [
        {
          provide: AcquisitionsService,
          useValue: {
            getAcquisitionsPage: getAcquisitionsPageSpy,
            getAcquisitionsSummary: getAcquisitionsSummarySpy
          }
        },
        { provide: CompaniesService, useValue: { getActiveCompanies: getActiveCompaniesSpy } },
        {
          provide: UnitOfMeasureCatalogService,
          useValue: {
            getHistoricalUnits: jasmine.createSpy('getHistoricalUnits').and.returnValue(of(unitsData))
          }
        },
        { provide: PermissionService, useValue: { isRoot: () => false, hasAccessByLink: () => of(true) } },
        { provide: NotificationService, useValue: { success: jasmine.createSpy('success'), error: errorSpy } },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        STORAGE_PORT_STUB_PROVIDER,
        provideAnimationsAsync()
      ]
    });

    fixture = TestBed.createComponent(AcquisitionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.inject(CompanySelectionService).select(null);
  });

  it('should read the acquisitions of the session company without a company parameter', () => {
    expect(component.canSelectCompany).toBeFalse();
    expect(getActiveCompaniesSpy).not.toHaveBeenCalled();
    expect(getAcquisitionsPageSpy).toHaveBeenCalledTimes(1);
    expect(getAcquisitionsPageSpy.calls.mostRecent().args[0].companyOid).toBeUndefined();
    expect(component.acquisitions().length).toBe(1);
    expect(component.hasNext()).toBeTrue();
  });

  it('should read the totals of the range independently from the page', () => {
    expect(getAcquisitionsSummarySpy).toHaveBeenCalledTimes(1);
    expect(component.summary()).toEqual(summaryData);
  });

  it('should keep the subtitle and hide the company selector for a company session', () => {
    expect(fixture.nativeElement.querySelector('.company-selector')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('ACQUISITIONS.SUBTITLE');
  });

  it('should resolve and render the acquisition unit and pack size', () => {
    expect(component.getUnitName(acquisitionsData[0])).toBe('Kilogramo');
    expect(fixture.nativeElement.textContent).toContain('ACQUISITIONS.UNIT_OF_MEASURE');
    expect(fixture.nativeElement.textContent).toContain('ACQUISITIONS.PACK_SIZE');
  });

  it('should leave the date range enabled for a company session', () => {
    expect(component.startDateControl.disabled).toBeFalse();
    expect(component.endDateControl.disabled).toBeFalse();
    const inputs = fixture.nativeElement.querySelectorAll('.filters input');
    inputs.forEach((input: HTMLInputElement) => expect(input.disabled).toBeFalse());
  });

  it('should reload the acquisitions when the date range changes and restart from the first page', () => {
    component.goToNextPage();
    expect(getAcquisitionsPageSpy.calls.mostRecent().args[0].cursor).toBe('cursor-next');

    const startDate = new Date('2026-09-01T07:00:00.000Z');
    const endDate = new Date('2026-09-30T23:59:59.000Z');
    component.startDateControl.setValue(startDate);
    component.endDateControl.setValue(endDate);

    expect(getAcquisitionsPageSpy).toHaveBeenCalledTimes(4);
    const query = getAcquisitionsPageSpy.calls.mostRecent().args[0];
    expect(query.startDate?.toISOString()).toBe(startDate.toISOString());
    expect(query.endDate?.toISOString()).toBe(endDate.toISOString());
    expect(query.cursor).toBeUndefined();
    expect(query.direction).toBe('next');
    expect(query.companyOid).toBeUndefined();
  });

  it('should send the next cursor and direction when moving forward', () => {
    component.goToNextPage();

    const query = getAcquisitionsPageSpy.calls.mostRecent().args[0];
    expect(query.cursor).toBe('cursor-next');
    expect(query.direction).toBe('next');
    expect(query.size).toBe(10);
  });

  it('should send the previous cursor and direction when moving backward', () => {
    getAcquisitionsPageSpy.and.returnValue(
      of(pageResponse(acquisitionsData, { hasPrevious: true, previousCursor: 'cursor-prev' }))
    );
    component.loadAcquisitions();

    component.goToPreviousPage();

    const query = getAcquisitionsPageSpy.calls.mostRecent().args[0];
    expect(query.cursor).toBe('cursor-prev');
    expect(query.direction).toBe('previous');
  });

  it('should restart from the first page when the page size changes', () => {
    component.goToNextPage();
    component.onPageSizeChange(20);

    expect(component.pageSize()).toBe(20);
    const query = getAcquisitionsPageSpy.calls.mostRecent().args[0];
    expect(query.cursor).toBeUndefined();
    expect(query.direction).toBe('next');
    expect(query.size).toBe(20);
  });

  it('should render the pagination bar when the range has acquisitions', () => {
    expect(fixture.nativeElement.querySelector('.pagination-bar')).toBeTruthy();
    const nextButton: HTMLButtonElement = fixture.nativeElement.querySelector('.pagination-actions button:last-child');
    const previousButton: HTMLButtonElement = fixture.nativeElement.querySelector('.pagination-actions button:first-child');
    expect(nextButton.disabled).toBeFalse();
    expect(previousButton.disabled).toBeTrue();
  });

  it('should notify the error and clear the loading state when the read fails', () => {
    getAcquisitionsPageSpy.and.returnValue(throwError(() => ({ status: 500 })));
    component.loadAcquisitions();

    expect(errorSpy).toHaveBeenCalledWith(ACQUISITIONS_CONSTANTS.MESSAGES.ERROR_LOADING_ACQUISITIONS);
    expect(component.isLoading()).toBeFalse();
  });
});

describe('AcquisitionsComponent (root session)', () => {
  let component: AcquisitionsComponent;
  let fixture: ComponentFixture<AcquisitionsComponent>;
  let getAcquisitionsPageSpy: jasmine.Spy;
  let getAcquisitionsSummarySpy: jasmine.Spy;
  let getActiveCompaniesSpy: jasmine.Spy;
  let errorSpy: jasmine.Spy;

  /**
   * Builds the component for a root session.
   *
   * @param selectedCompanyOid Company already selected on a previous page of the session.
   * @param companiesError When true the companies request fails.
   */
  function setup(selectedCompanyOid: string | null = null, companiesError = false): void {
    getAcquisitionsPageSpy = jasmine
      .createSpy('getAcquisitionsPage')
      .and.returnValue(of(pageResponse(acquisitionsData)));
    getAcquisitionsSummarySpy = jasmine
      .createSpy('getAcquisitionsSummary')
      .and.returnValue(of(summaryResponse(summaryData)));
    getActiveCompaniesSpy = jasmine
      .createSpy('getActiveCompanies')
      .and.returnValue(
        companiesError
          ? throwError(() => ({ status: 500 }))
          : of({ status: 200, message: 'OK', data: companiesData } as ApiResponse<Company[]>)
      );
    errorSpy = jasmine.createSpy('error');

    TestBed.configureTestingModule({
      imports: [AcquisitionsComponent],
      providers: [
        {
          provide: AcquisitionsService,
          useValue: {
            getAcquisitionsPage: getAcquisitionsPageSpy,
            getAcquisitionsSummary: getAcquisitionsSummarySpy
          }
        },
        { provide: CompaniesService, useValue: { getActiveCompanies: getActiveCompaniesSpy } },
        {
          provide: UnitOfMeasureCatalogService,
          useValue: {
            getHistoricalUnits: jasmine.createSpy('getHistoricalUnits').and.returnValue(of(unitsData))
          }
        },
        { provide: PermissionService, useValue: { isRoot: () => true, hasAccessByLink: () => of(true) } },
        { provide: NotificationService, useValue: { success: jasmine.createSpy('success'), error: errorSpy } },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        STORAGE_PORT_STUB_PROVIDER,
        provideAnimationsAsync()
      ]
    });

    TestBed.inject(CompanySelectionService).select(selectedCompanyOid);

    fixture = TestBed.createComponent(AcquisitionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.inject(CompanySelectionService).select(null);
  });

  it('should offer the company selector instead of the subtitle and load the companies', () => {
    setup();

    expect(component.canSelectCompany).toBeTrue();
    expect(getActiveCompaniesSpy).toHaveBeenCalled();
    expect(component.companies().length).toBe(2);
    expect(fixture.nativeElement.querySelector('.company-selector mat-select')).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('ACQUISITIONS.SUBTITLE');
  });

  it('should not read the acquisitions until a company is selected', () => {
    setup();

    expect(getAcquisitionsPageSpy).not.toHaveBeenCalled();
    expect(getAcquisitionsSummarySpy).not.toHaveBeenCalled();
    expect(component.acquisitions()).toEqual([]);
  });

  it('should disable the date range and the creation until a company is selected', () => {
    setup();

    expect(component.isCompanyRequired()).toBeTrue();
    expect(component.startDateControl.disabled).toBeTrue();
    expect(component.endDateControl.disabled).toBeTrue();
    const inputs = fixture.nativeElement.querySelectorAll('.filters input');
    expect(inputs.length).toBe(2);
    inputs.forEach((input: HTMLInputElement) => expect(input.disabled).toBeTrue());

    const createButton: HTMLButtonElement = fixture.nativeElement.querySelector('.actions button');
    expect(createButton.disabled).toBeTrue();
  });

  it('should read the acquisitions of the selected company and share the selection', () => {
    setup();

    component.onCompanySelected('company-2');
    fixture.detectChanges();

    expect(getAcquisitionsPageSpy).toHaveBeenCalledTimes(1);
    expect(getAcquisitionsPageSpy.calls.mostRecent().args[0].companyOid).toBe('company-2');
    expect(component.acquisitions().length).toBe(1);
    expect(component.summary()).toEqual(summaryData);
    expect(TestBed.inject(CompanySelectionService).companyOid()).toBe('company-2');
    expect(component.endDateControl.disabled).toBeFalse();

    const createButton: HTMLButtonElement = fixture.nativeElement.querySelector('.actions button');
    expect(createButton.disabled).toBeFalse();
  });

  it('should block the date range again and clear the results when the selection is cleared', () => {
    setup('company-2');

    expect(getAcquisitionsPageSpy).toHaveBeenCalledTimes(1);

    component.onCompanySelected(null);
    fixture.detectChanges();

    expect(component.acquisitions()).toEqual([]);
    expect(component.hasNext()).toBeFalse();
    expect(component.hasPrevious()).toBeFalse();
    expect(component.summary()).toEqual({ totalInvestment: 0, totalExpenses: 0 });
    expect(component.startDateControl.disabled).toBeTrue();
    expect(getAcquisitionsPageSpy).toHaveBeenCalledTimes(1);
  });

  it('should inherit the company selected on another page of the session', () => {
    setup('company-2');

    expect(component.companyOid()).toBe('company-2');
    expect(getAcquisitionsPageSpy.calls.mostRecent().args[0].companyOid).toBe('company-2');
    expect(component.startDateControl.disabled).toBeFalse();
  });

  it('should notify the error when the companies cannot be loaded', () => {
    setup(null, true);

    expect(errorSpy).toHaveBeenCalled();
    expect(component.companies()).toEqual([]);
  });
});
