import { describe, expect, it } from 'vitest';
import type { KeycapSet } from '@roguekeyboards/mykeebs-api-client';
import { anyDelivered, deliveredKits, hasDeliveredKit, isDelivered } from './delivered';

const set = (...statuses: (string | undefined)[]): KeycapSet => ({
	id: 'set',
	brand: 'GMK',
	name: 'Fremen',
	available: false,
	kits: statuses.map((orderStatus, i) => ({
		kitId: `k${i}`,
		name: `Kit ${i}`,
		purchase: orderStatus === undefined ? undefined : { orderStatus }
	}))
});

describe('isDelivered', () => {
	it.each(['Planned', 'Ordered', 'Shipped', 'Cancelled'])('is false for %s', (orderStatus) => {
		expect(isDelivered({ orderStatus })).toBe(false);
	});

	it('is true for a delivered purchase, or one with no order status', () => {
		expect(isDelivered({ orderStatus: 'Delivered' })).toBe(true);
		expect(isDelivered({})).toBe(true);
		expect(isDelivered(undefined)).toBe(true);
	});
});

describe('anyDelivered', () => {
	it('needs one delivered purchase, if there are any', () => {
		expect(anyDelivered([{ orderStatus: 'Ordered' }, { orderStatus: 'Delivered' }])).toBe(true);
		expect(anyDelivered([{ orderStatus: 'Ordered' }])).toBe(false);
		expect(anyDelivered([])).toBe(true);
		expect(anyDelivered(undefined)).toBe(true);
	});
});

describe('keycap sets', () => {
	it('keeps the kits that were delivered or have no order status', () => {
		const kits = deliveredKits(set('Delivered', 'Shipped', undefined));

		expect(kits.map((kit) => kit.kitId)).toEqual(['k0', 'k2']);
	});

	it('has a delivered kit when any kit was delivered, or it has no kits', () => {
		expect(hasDeliveredKit(set('Ordered', 'Delivered'))).toBe(true);
		expect(hasDeliveredKit(set('Ordered', 'Planned'))).toBe(false);
		expect(hasDeliveredKit(set())).toBe(true);
	});
});
