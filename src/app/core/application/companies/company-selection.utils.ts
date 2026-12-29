import { CompanySelectionService } from './company-selection.service';

/**
 * Applies a company selection through the shared session signal.
 *
 * <p>The selected company lives in {@link CompanySelectionService}, so every
 * screen observes the same value. Re-selecting the active company is a no-op
 * and does not reload the screen.</p>
 *
 * @param selection Shared company selection service.
 * @param companyOid Newly selected company, or null to clear it.
 * @param onChanged Work to run only when the selection actually changes.
 */
export function applyCompanySelection(
  selection: CompanySelectionService,
  companyOid: string | null,
  onChanged: () => void
): void {
  if (selection.companyOid() === companyOid) {
    return;
  }

  selection.select(companyOid);
  onChanged();
}
