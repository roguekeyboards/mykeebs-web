import { describe, expect, it } from 'vitest';
import {
	Visibility,
	type Artisan,
	type Build,
	type Deskmat,
	type ECPart,
	type Keyboard,
	type KeycapSet,
	type Switch
} from '@roguekeyboards/mykeebs-api-client';
import { collectionStats, countsFor, totalsFor } from './collection-stats';

type Summary = { orderStatus?: string; price?: number; currency?: string };

function sw({ orderStatus, price, currency }: Summary): Switch {
	return {
		id: 's',
		brand: 'HMX',
		availableQuantity: 0,
		name: 'Aperol',
		type: 'Linear',
		orderStatus,
		totalCost: price,
		currency
	};
}

function ec({ orderStatus, price, currency }: Summary): ECPart {
	return {
		id: 'e',
		brand: 'Deskeys',
		name: 'Domes',
		partType: 'domes',
		orderStatus,
		totalCost: price,
		currency
	};
}

function kb(id: string, fields: Pick<Keyboard, 'purchase' | 'totalCost' | 'currency'>): Keyboard {
	return { id, brand: 'Mode', name: 'Sonnet', ...fields };
}

function set(purchase: Pick<KeycapSet, 'orderStatus' | 'totalCost' | 'currency'>): KeycapSet {
	return { id: 'c', brand: 'GMK', available: false, name: 'Olivia', ...purchase };
}

function artisan(purchase?: Artisan['purchase']): Artisan {
	return {
		id: 'a',
		maker: 'Jelly Key',
		available: false,
		name: 'Koi',
		visibility: Visibility.Public,
		purchase
	};
}

function mat(purchase?: Deskmat['purchase']): Deskmat {
	return { id: 'd', brand: 'GMK', name: 'Olivia', visibility: Visibility.Public, purchase };
}

const empty = {
	keyboards: [],
	switches: [],
	ecParts: [],
	keycapSets: [],
	artisans: [],
	deskmats: [],
	builds: []
};

describe('collectionStats', () => {
	it('reads a switch status and price from its purchase summary', () => {
		const stats = collectionStats({
			...empty,
			switches: [sw({ orderStatus: 'Delivered', price: 31.5, currency: 'USD' })]
		});
		expect(stats.switches).toEqual([{ status: 'Delivered', price: 31.5 }]);
	});

	it('reads an EC part status and price from its purchase summary', () => {
		const stats = collectionStats({
			...empty,
			ecParts: [ec({ orderStatus: 'Shipped', price: 60, currency: 'USD' })]
		});
		expect(stats.ecParts).toEqual([{ status: 'Shipped', price: 60 }]);
	});

	it('takes the currency from an EC part when nothing else carries a price', () => {
		const stats = collectionStats({ ...empty, ecParts: [ec({ price: 60, currency: 'JPY' })] });
		expect(stats.currency).toBe('JPY');
	});

	it("reads a deskmat's status and price from its purchase", () => {
		const stats = collectionStats({
			...empty,
			deskmats: [mat({ orderStatus: 'Ordered', price: 30, currency: 'CAD' }), mat()]
		});
		expect(stats.deskmats).toEqual([
			{ status: 'Ordered', price: 30 },
			{ status: '', price: undefined }
		]);
		expect(stats.currency).toBe('CAD');
	});

	it("leaves a cancelled deskmat's price out, as mykeebs-api's totals do", () => {
		const stats = collectionStats({
			...empty,
			deskmats: [mat({ orderStatus: 'Cancelled', price: 40, currency: 'USD' })]
		});
		expect(stats.deskmats).toEqual([{ status: 'Cancelled', price: undefined }]);
	});

	it("reads an artisan's status and price from its purchase, leaving a cancelled one's out", () => {
		const stats = collectionStats({
			...empty,
			artisans: [
				artisan({ orderStatus: 'Ordered', price: 90, currency: 'EUR' }),
				artisan({ orderStatus: 'Cancelled', price: 40 }),
				artisan()
			]
		});
		expect(stats.artisans).toEqual([
			{ status: 'Ordered', price: 90 },
			{ status: 'Cancelled', price: undefined },
			{ status: '', price: undefined }
		]);
		expect(stats.currency).toBe('EUR');
	});

	it('reads a keyboard price from its total cost, parts included', () => {
		const stats = collectionStats({
			...empty,
			keyboards: [
				kb('k', {
					purchase: { orderStatus: 'Delivered', price: 300, currency: 'USD' },
					totalCost: 420,
					currency: 'USD'
				})
			]
		});
		expect(stats.keyboards).toEqual([{ status: 'Delivered', price: 420 }]);
	});

	it("takes a keyboard's currency from its total cost, even with no base price", () => {
		const stats = collectionStats({
			...empty,
			keyboards: [
				kb('k', { purchase: { orderStatus: 'Delivered' }, totalCost: 120, currency: 'GBP' })
			]
		});
		expect(stats.currency).toBe('GBP');
	});

	it('takes the currency from whichever item carries a price', () => {
		const stats = collectionStats({
			...empty,
			keyboards: [kb('k', { purchase: { orderStatus: 'Delivered' } })],
			switches: [sw({ price: 20, currency: 'EUR' })]
		});
		expect(stats.currency).toBe('EUR');
	});

	it('has no currency when mykeebs-api withheld every price', () => {
		const stats = collectionStats({
			...empty,
			keyboards: [kb('k', { purchase: { orderStatus: 'Delivered' } })],
			switches: [sw({ orderStatus: 'Delivered' })],
			builds: [{ id: 'b', keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' }, buildType: 'MX' }]
		});
		expect(stats.currency).toBeUndefined();
	});
});

describe('countsFor and totalsFor', () => {
	const stats = collectionStats({
		keyboards: [
			kb('k1', { purchase: { orderStatus: 'Delivered' }, totalCost: 100, currency: 'USD' }),
			kb('k2', { purchase: { orderStatus: 'Ordered' }, totalCost: 50, currency: 'USD' })
		],
		switches: [
			sw({ orderStatus: 'Delivered', price: 30, currency: 'USD' }),
			sw({ orderStatus: 'Shipped', price: 20, currency: 'USD' })
		],
		ecParts: [
			ec({ orderStatus: 'Delivered', price: 60, currency: 'USD' }),
			ec({ orderStatus: 'Ordered', price: 15, currency: 'USD' })
		],
		keycapSets: [set({ orderStatus: 'Delivered', totalCost: 120, currency: 'USD' })],
		artisans: [
			artisan({ orderStatus: 'Delivered', price: 80, currency: 'USD' }),
			artisan({ orderStatus: 'Ordered', price: 45, currency: 'USD' })
		],
		deskmats: [
			mat({ orderStatus: 'Delivered', price: 35, currency: 'USD' }),
			mat({ orderStatus: 'Planned', price: 25, currency: 'USD' })
		],
		builds: [
			{
				id: 'b',
				keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' },
				buildType: 'MX',
				totalCost: 400,
				currency: 'USD'
			}
		]
	});

	it('counts and sums everything under all', () => {
		expect(countsFor(stats, 'all')).toEqual({
			keyboards: 2,
			switches: 2,
			ecParts: 2,
			keycapSets: 1,
			artisans: 2,
			deskmats: 2,
			builds: 1
		});
		expect(totalsFor(stats, 'all')).toEqual({
			keyboards: 150,
			switches: 50,
			ecParts: 75,
			keycapSets: 120,
			artisans: 125,
			deskmats: 60,
			builds: 400
		});
	});

	it('narrows counts and totals to the filtered status, ignoring case', () => {
		expect(countsFor(stats, 'delivered')).toEqual({
			keyboards: 1,
			switches: 1,
			ecParts: 1,
			keycapSets: 1,
			artisans: 1,
			deskmats: 1,
			builds: 0
		});
		expect(totalsFor(stats, 'delivered')).toEqual({
			keyboards: 100,
			switches: 30,
			ecParts: 60,
			keycapSets: 120,
			artisans: 80,
			deskmats: 35,
			builds: 0
		});
	});

	it('counts only the current build of each keyboard', () => {
		const build = (id: string, keyboardId: string, date: string, totalCost: number): Build => ({
			id,
			keyboard: { id: keyboardId, brand: 'Bowl', name: keyboardId },
			buildType: 'MX',
			buildDate: new Date(date),
			totalCost,
			currency: 'USD'
		});
		const rebuilt = collectionStats({
			...empty,
			builds: [
				build('old', 'manta', '2025-01-01', 300),
				build('new', 'manta', '2026-06-01', 450),
				build('only', 'sonnet', '2026-02-01', 200)
			]
		});

		expect(countsFor(rebuilt, 'all').builds).toBe(2);
		expect(totalsFor(rebuilt, 'all').builds).toBe(650);
	});
});
