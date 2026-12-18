import { CompanySelectionService } from './company-selection.service';
import { applyCompanySelection } from './company-selection.utils';

describe('applyCompanySelection', () => {
  let current: string | null;
  let selection: CompanySelectionService;

  beforeEach(() => {
    current = null;
    selection = {
      companyOid: () => current,
      select: jasmine.createSpy('select').and.callFake((companyOid: string | null) => {
        current = companyOid;
      })
    } as unknown as CompanySelectionService;
  });

  it('should store the selected company and notify the change', () => {
    const onChanged = jasmine.createSpy('onChanged');

    applyCompanySelection(selection, 'company-1', onChanged);

    expect(selection.select).toHaveBeenCalledWith('company-1');
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('should do nothing when the company is already selected', () => {
    current = 'company-1';
    const onChanged = jasmine.createSpy('onChanged');

    applyCompanySelection(selection, 'company-1', onChanged);

    expect(selection.select).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('should clear the selection and notify the change', () => {
    current = 'company-1';
    const onChanged = jasmine.createSpy('onChanged');

    applyCompanySelection(selection, null, onChanged);

    expect(selection.select).toHaveBeenCalledWith(null);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
});
