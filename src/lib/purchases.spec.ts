import { describe, expect, it } from 'vitest';
import type { Purchase } from '@roguekeyboards/mykeebs-api-client';
import {
	bulkPurchaseDraft,
	bulkPurchaseDrafts,
	bulkPurchaseError,
	bulkPurchaseInputs,
	filledPurchases,
	bulkPurchasesSummary,
	earliestDate,
	purchaseDateError,
	purchaseDraft,
	purchaseInput,
	purchaseSummary
} from './purchases.js';

const of = (...purchases: Purchase[]) => ({ purchases });

describe('earliestDate', () => {
	const jan = new Date('2026-01-05');
	const mar = new Date('2026-03-01');

	it('is the earliest date among purchases that are not cancelled', () => {
		expect(
			earliestDate(
				of({ orderDate: mar }, { orderDate: jan, orderStatus: 'Cancelled' }, {}),
				'orderDate'
			)
		).toBe(mar.getTime());
	});

	it('falls back to cancelled purchases when every purchase is', () => {
		expect(earliestDate(of({ deliveryDate: jan, orderStatus: 'Cancelled' }), 'deliveryDate')).toBe(
			jan.getTime()
		);
	});

	it('only counts estimates on purchases still awaiting delivery', () => {
		const items = of(
			{ estimatedDeliveryDate: jan, orderStatus: 'Delivered' },
			{ estimatedDeliveryDate: jan, orderStatus: 'Cancelled' },
			{ estimatedDeliveryDate: mar, orderStatus: 'Shipped' }
		);
		expect(earliestDate(items, 'estimatedDeliveryDate')).toBe(mar.getTime());
		expect(
			earliestDate(
				of({ estimatedDeliveryDate: jan, orderStatus: 'Delivered' }),
				'estimatedDeliveryDate'
			)
		).toBeUndefined();
	});
});

describe('bulkPurchaseError', () => {
	const draft = (deliveryDate: string) => ({
		...bulkPurchaseDraft(),
		quantity: 70,
		orderDate: '2026-03-01',
		deliveryDate
	});

	it('names which purchase is wrong when there are several', () => {
		expect(bulkPurchaseError([draft('2026-04-01'), draft('2026-02-01')])).toBe(
			"Purchase 2: Delivery date can't be before the order date."
		);
	});

	it('leaves the number off a single purchase, and is undefined when all are fine', () => {
		expect(bulkPurchaseError([draft('2026-02-01')])).toBe(
			"Delivery date can't be before the order date."
		);
		expect(bulkPurchaseError([draft('2026-04-01')])).toBeUndefined();
	});

	it('requires a quantity on any purchase with something set, but not on a blank one', () => {
		expect(bulkPurchaseError([{ ...bulkPurchaseDraft(), vendor: 'NovelKeys' }])).toBe(
			'Quantity is required.'
		);
		expect(
			bulkPurchaseError([draft('2026-04-01'), { ...bulkPurchaseDraft(), orderStatus: 'Ordered' }])
		).toBe('Purchase 2: Quantity is required.');
		expect(bulkPurchaseError([bulkPurchaseDraft()])).toBeUndefined();
	});
});

describe('drafts', () => {
	it('starts an item with no purchases on one blank draft', () => {
		const drafts = bulkPurchaseDrafts(undefined);
		expect(drafts).toHaveLength(1);
		expect(bulkPurchaseInputs(drafts)).toEqual([]);
	});

	it('gives every draft its own key', () => {
		const [a, b] = bulkPurchaseDrafts([
			{ vendor: 'A', quantity: 1 },
			{ vendor: 'B', quantity: 1 }
		]);
		expect(a.key).not.toBe(b.key);
	});

	it('round-trips purchases, dropping blank drafts and keeping quantity-only ones', () => {
		const purchase = {
			vendor: 'NovelKeys',
			price: 30,
			quantity: 70,
			orderDate: new Date('2026-02-01'),
			deliveryDate: new Date('2026-03-10'),
			orderStatus: 'Delivered'
		};
		const drafts = [
			...bulkPurchaseDrafts([purchase]),
			bulkPurchaseDraft(),
			{ ...bulkPurchaseDraft(), quantity: 20 }
		];

		expect(bulkPurchaseInputs(drafts)).toEqual([
			purchase,
			{
				vendor: undefined,
				price: undefined,
				orderDate: undefined,
				deliveryDate: undefined,
				orderStatus: undefined,
				quantity: 20
			}
		]);
	});

	it('leaves out a purchase with no quantity, but still notices it changed', () => {
		const drafts = [{ ...bulkPurchaseDraft(), vendor: 'NovelKeys' }];
		expect(bulkPurchaseInputs(drafts)).toEqual([]);
		expect(filledPurchases(drafts)).not.toEqual(filledPurchases([bulkPurchaseDraft()]));
	});

	it('summarizes one purchase by its vendor and status, and several by count', () => {
		const one = bulkPurchaseDrafts([{ vendor: 'NovelKeys', orderStatus: 'Ordered', quantity: 70 }]);
		expect(bulkPurchasesSummary([...one, bulkPurchaseDraft()])).toBe('NovelKeys · Ordered');
		expect(
			bulkPurchasesSummary(bulkPurchaseDrafts([{ vendor: 'A', quantity: 1 }, { quantity: 5 }]))
		).toBe('2 purchases');
		expect(bulkPurchasesSummary([bulkPurchaseDraft()])).toBeUndefined();
	});
});

const purchase = {
	vendor: 'CannonKeys',
	price: 40,
	currency: 'USD',
	orderDate: new Date('2026-03-01'),
	deliveryDate: new Date('2026-04-02'),
	orderStatus: 'Delivered'
};

describe('purchaseSummary', () => {
	it('names the vendor and status, or nothing when neither is set', () => {
		expect(purchaseSummary(purchaseDraft(purchase))).toBe('CannonKeys · Delivered');
		expect(purchaseSummary(purchaseDraft({ price: 10 }))).toBeUndefined();
	});
});

describe('purchaseInput', () => {
	it('round-trips a purchase, leaving out the read-only currency', () => {
		expect(purchaseInput(purchaseDraft(purchase))).toEqual({
			vendor: 'CannonKeys',
			price: 40,
			orderDate: new Date('2026-03-01'),
			deliveryDate: new Date('2026-04-02'),
			orderStatus: 'Delivered'
		});
	});

	it('carries an estimated delivery date', () => {
		const estimate = { orderStatus: 'Ordered', estimatedDeliveryDate: new Date('2027-03-31') };
		expect(purchaseInput(purchaseDraft(estimate))).toEqual(estimate);
		expect(purchaseInput(purchaseDraft({ estimatedDeliveryDate: new Date('2027-03-31') }))).toEqual(
			{ estimatedDeliveryDate: new Date('2027-03-31') }
		);
	});

	it('is undefined when nothing is filled in', () => {
		expect(purchaseInput(purchaseDraft())).toBeUndefined();
		expect(
			purchaseInput({ ...purchaseDraft(), vendor: '  ', price: null as never })
		).toBeUndefined();
	});
});

describe('purchaseDateError', () => {
	const draft = (dates: Partial<ReturnType<typeof purchaseDraft>>) => ({
		...purchaseDraft(),
		orderDate: '2026-03-01',
		...dates
	});

	it('rejects a delivery or estimated delivery before the order date', () => {
		expect(purchaseDateError(draft({ deliveryDate: '2026-02-28' }))).toBe(
			"Delivery date can't be before the order date."
		);
		expect(purchaseDateError(draft({ estimatedDeliveryDate: '2025-12-31' }))).toBe(
			"Estimated delivery can't be before the order date."
		);
	});

	it('allows the same day, a later day, or no order date to compare against', () => {
		expect(purchaseDateError(draft({ deliveryDate: '2026-03-01' }))).toBeUndefined();
		expect(purchaseDateError(draft({ estimatedDeliveryDate: '2026-06-30' }))).toBeUndefined();
		expect(purchaseDateError(draft({ orderDate: '', deliveryDate: '2020-01-01' }))).toBeUndefined();
	});
});
