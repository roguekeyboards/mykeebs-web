import type {
	BulkPurchase,
	BulkPurchaseInput,
	Purchase,
	PurchaseInput
} from '@roguekeyboards/mykeebs-api-client';
import { awaitingDelivery } from '#lib/estimated-delivery.js';
import {
	purchaseDateError,
	purchaseDraft,
	purchaseInput,
	purchaseSummary,
	type PurchaseDraft
} from '#lib/keyboard-parts.js';

type WithPurchases = { purchases?: Purchase[] };

const isCancelled = (p: Purchase) => p.orderStatus?.toLowerCase() === 'cancelled';

export function earliestDate(
	item: WithPurchases,
	field: 'orderDate' | 'deliveryDate' | 'estimatedDeliveryDate'
): number | undefined {
	const purchases = item.purchases ?? [];
	if (field === 'estimatedDeliveryDate') {
		return earliest(
			purchases.filter((p) => awaitingDelivery(p.orderStatus)),
			field
		);
	}
	const live = purchases.filter((p) => !isCancelled(p));
	return earliest(live.length > 0 ? live : purchases, field);
}

function earliest(
	purchases: Purchase[],
	field: 'orderDate' | 'deliveryDate' | 'estimatedDeliveryDate'
): number | undefined {
	const times = purchases.flatMap((p) => {
		const date = p[field];
		return date ? [date.getTime()] : [];
	});
	return times.length > 0 ? Math.min(...times) : undefined;
}

export type BulkPurchaseDraft = PurchaseDraft & { key: string; quantity: number | undefined };

let nextKey = 0;

export function bulkPurchaseDraft(purchase?: BulkPurchase): BulkPurchaseDraft {
	return {
		key: `purchase-${nextKey++}`,
		...purchaseDraft(purchase),
		quantity: purchase?.quantity
	};
}

export function bulkPurchaseDrafts(purchases: BulkPurchase[] | undefined): BulkPurchaseDraft[] {
	return purchases?.length ? purchases.map(bulkPurchaseDraft) : [bulkPurchaseDraft()];
}

const isFilled = (draft: BulkPurchaseDraft) =>
	purchaseInput(draft) !== undefined || draft.quantity != null;

function filledPurchases(
	drafts: BulkPurchaseDraft[]
): (PurchaseInput & { quantity: number | undefined })[] {
	return drafts
		.filter(isFilled)
		.map((draft) => ({ ...purchaseInput(draft), quantity: draft.quantity ?? undefined }));
}

export function bulkPurchaseInputs(drafts: BulkPurchaseDraft[]): BulkPurchaseInput[] {
	return filledPurchases(drafts).flatMap(({ quantity, ...purchase }) =>
		quantity != null ? [{ ...purchase, quantity }] : []
	);
}

export function bulkPurchasesKey(drafts: BulkPurchaseDraft[]): string {
	return JSON.stringify(filledPurchases(drafts));
}

function bulkPurchaseDraftError(draft: BulkPurchaseDraft): string | undefined {
	if (isFilled(draft) && draft.quantity == null) return 'Quantity is required.';
	return purchaseDateError(draft);
}

export function bulkPurchaseError(drafts: BulkPurchaseDraft[]): string | undefined {
	const index = drafts.findIndex((draft) => bulkPurchaseDraftError(draft));
	if (index === -1) return undefined;
	const error = bulkPurchaseDraftError(drafts[index]);
	return drafts.length > 1 ? `Purchase ${index + 1}: ${error}` : error;
}

export function bulkPurchasesSummary(drafts: BulkPurchaseDraft[]): string | undefined {
	const filled = drafts.filter(isFilled);
	if (filled.length > 1) return `${filled.length} purchases`;
	return filled.length === 1 ? purchaseSummary(filled[0]) : undefined;
}
