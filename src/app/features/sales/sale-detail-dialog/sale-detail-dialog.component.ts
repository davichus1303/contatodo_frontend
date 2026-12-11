import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { Sale, SaleProduct } from '@core/domain/models/sale.model';
import { I18nService } from '@core/i18n/i18n.service';
import { formatCurrency as formatCurrencyUtil } from '@shared/utils/format.utils';
import { formatMoneyValue, formatNumber } from '../sale-pricing.utils';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';

/**
 * Data handed to the sale detail dialog.
 */
export interface SaleDetailData {
  readonly sale: Sale;
}

/**
 * Read-only dialog that renders a sale with the new sale page layout.
 *
 * <p>The add controls are hidden and there is no save action; the cancel
 * action is renamed to "Close".</p>
 */
@Component({
  selector: 'app-sale-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule
  ],
  templateUrl: './sale-detail-dialog.component.html',
  styleUrls: ['./sale-detail-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SaleDetailDialogComponent {
  readonly data = inject<SaleDetailData>(MAT_DIALOG_DATA);
  readonly i18nService = inject(I18nService);

  readonly displayedColumns = GENERAL_CONSTANTS.TABLE_COLUMNS.SALE;

  /**
   * Formats a number as currency.
   *
   * @param value Number to format.
   * @returns Formatted currency string.
   */
  formatCurrency(value: number): string {
    return formatCurrencyUtil(value);
  }

  /**
   * Returns the promotion label of a product line, when offers apply.
   *
   * @param line Sale product line.
   * @returns Promotion label or an em dash when the product has none.
   */
  promotionLabel(line: SaleProduct): string {
    if (line.promotions.length === 0) {
      return '—';
    }
    return line.promotions
      .map((promotion) => `${formatNumber(promotion.quantity)} x $${formatMoneyValue(promotion.price)}`)
      .join(', ');
  }
}
