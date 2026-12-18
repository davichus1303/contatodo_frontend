import {
  CreateProductTransferRequest,
  ProductTransferItemRequest,
  UpdateProductTransferRequest
} from '../dto/product-transfer-request.dto';
import { ProductTransferFormModel, ProductTransferLineDraft } from '../dto/product-transfer-form.model';

/**
 * Maps one form line to the transport item accepted by the backend.
 *
 * @param line Product line assembled on the form.
 * @returns Item with the identifiers required by the backend and the names snapshotted by the client.
 */
function toItemRequest(line: ProductTransferLineDraft): ProductTransferItemRequest {
  return {
    productOid: line.product.id,
    productName: line.product.name,
    quantity: line.quantity,
    unitOfMeasureOid: line.unitOfMeasureOid,
    unitName: line.unitOfMeasureName,
    originBranchOid: line.originBranchOid,
    originBranchName: line.originBranchName,
    destinationBranchOid: line.destinationBranchOid,
    destinationBranchName: line.destinationBranchName
  };
}

/**
 * Maps the product transfer form state to a `POST /product-transfer` request.
 *
 * The company is only sent when a root session selected one; a session scoped
 * to a company resolves it from its token on the backend.
 *
 * @param model Raw form state emitted by the form component.
 * @returns Request payload accepted by the backend.
 */
export function toCreateProductTransferRequest(model: ProductTransferFormModel): CreateProductTransferRequest {
  const request: CreateProductTransferRequest = {
    products: model.lines.map(toItemRequest)
  };

  if (model.companyOid) {
    request.companyOid = model.companyOid;
  }

  return request;
}

/**
 * Maps the product transfer form state to a `PUT /product-transfer/{oid}` request.
 *
 * The backend replaces every stored line with the supplied list, so a line
 * removed on the form is reverted from the branch stock.
 *
 * @param model Raw form state emitted by the form component.
 * @returns Request payload accepted by the backend.
 */
export function toUpdateProductTransferRequest(model: ProductTransferFormModel): UpdateProductTransferRequest {
  return { products: model.lines.map(toItemRequest) };
}
