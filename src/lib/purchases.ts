import type {
	BulkPurchase,
	BulkPurchaseInput,
	Purchase,
	PurchaseInput
} from '@roguekeyboards/mykeebs-api-client';
import { awaitingDelivery } from '#lib/estimated-delivery.js';
import { toDateInput } from '#lib/format.js';

export type PurchaseDraft = {
	vendor: string;
	price: number | undefined;
	orderDate: string;
	deliveryDate: string;
	estimatedDeliveryDate: string;
	orderStatus: string;
};

export function purchaseDraft(purchase?: Purchase): PurchaseDraft {
	return {
		vendor: purchase?.vendor ?? '',
		price: purchase?.price,
		orderDate: toDateInput(purchase?.orderDate),
		deliveryDate: toDateInput(purchase?.deliveryDate),
		estimatedDeliveryDate: toDateInput(purchase?.estimatedDeliveryDate),
		orderStatus: purchase?.orderStatus ?? ''
	};
}

export function purchaseInput(draft: PurchaseDraft): PurchaseInput | undefined {
	const input: PurchaseInput = {
		vendor: draft.vendor.trim() || undefined,
		price: draft.price ?? undefined,
		orderDate: toDate(draft.orderDate),
		deliveryDate: toDate(draft.deliveryDate),
		estimatedDeliveryDate: toDate(draft.estimatedDeliveryDate),
		orderStatus: draft.orderStatus.trim() || undefined
	};
	return Object.values(input).some((v) => v !== undefined) ? input : undefined;
}

function toDate(input: string): Date | undefined {
	return input.trim() ? new Date(input.trim()) : undefined;
}

export function purchaseDateError(draft: PurchaseDraft): string | undefined {
	const orderDate = draft.orderDate.trim();
	const before = (date: string) =>
		orderDate !== '' && date.trim() !== '' && date.trim() < orderDate;
	if (before(draft.deliveryDate)) return "Delivery date can't be before the order date.";
	if (before(draft.estimatedDeliveryDate))
		return "Estimated delivery can't be before the order date.";
	return undefined;
}

export function purchaseSummary(draft: PurchaseDraft): string | undefined {
	return [draft.vendor.trim(), draft.orderStatus.trim()].filter(Boolean).join(' · ') || undefined;
}

export type PurchaseDateField = 'orderDate' | 'deliveryDate' | 'estimatedDeliveryDate';

type WithPurchases = { purchases?: Purchase[] };

const isCancelled = (p: Purchase) => p.orderStatus?.toLowerCase() === 'cancelled';

export function earliestDate(item: WithPurchases, field: PurchaseDateField): number | undefined {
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

function earliest(purchases: Purchase[], field: PurchaseDateField): number | undefined {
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

export function filledPurchases(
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
