import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { ProductTransfer } from '@core/domain/models/product-transfer.model';
import { I18nService } from '@core/i18n/i18n.service';
import { GENERAL_CONSTANTS } from '@shared/constants/general.constants';
import { PRODUCT_TRANSFERS_CONSTANTS } from '@shared/constants/product-transfers.constants';

/**
 * Data handed to the product transfer detail dialog.
 */
export interface ProductTransferDetailData {
  readonly transfer: ProductTransfer;
}

/**
 * Read-only dialog showing every line of a product transfer.
 */
@Component({
  selector: 'app-product-transfer-detail-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatButtonModule, MatTableModule],
  templateUrl: './product-transfer-detail-dialog.component.html',
  styleUrls: ['./product-transfer-detail-dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductTransferDetailDialogComponent {
  readonly data = inject<ProductTransferDetailData>(MAT_DIALOG_DATA);
  readonly i18nService = inject(I18nService);

  readonly displayedColumns = GENERAL_CONSTANTS.TABLE_COLUMNS.PRODUCT_TRANSFER;
  readonly emptyValue = PRODUCT_TRANSFERS_CONSTANTS.DISPLAY.EMPTY_VALUE;

  /**
   * Formats the creation date for display, or a dash when absent.
   *
   * @returns Localized date and time, or an em dash.
   */
  createdDate(): string {
    if (!this.data.transfer.createdDate) {
      return PRODUCT_TRANSFERS_CONSTANTS.DISPLAY.EMPTY_VALUE;
    }
    return new Date(this.data.transfer.createdDate).toLocaleString(GENERAL_CONSTANTS.CURRENCY.LOCALE);
  }
}
