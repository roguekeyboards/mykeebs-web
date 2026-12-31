import { describe, expect, it } from 'vitest';
import {
	ECPartType,
	Visibility,
	type Artisan,
	type Build,
	type Deskmat,
	type ECPart,
	type Keyboard,
	type KeycapKit,
	type KeycapSet,
	type Switch
} from '@roguekeyboards/mykeebs-api-client';
import type { KeyboardBuildGroup } from './build-groups';
import {
	artisanFields,
	artisanSorts,
	buildFields,
	buildSorts,
	deskmatFields,
	deskmatSorts,
	ecPartFields,
	ecPartSorts,
	keyboardFields,
	keyboardSorts,
	keycapSetFields,
	keycapSetSorts,
	purchaseDateSorts,
	sortsFor,
	switchFields,
	switchSorts,
	type SortOption
} from './collection-fields';
import { filterByFields, type SearchField } from './collection-filter';

function valuesByTag<T>(fields: SearchField<T>[], item: T) {
	return Object.fromEntries(fields.map((field) => [field.tag, field.values(item)]));
}

describe('collection fields', () => {
	it('reads a keyboard', () => {
		const keyboard: Keyboard = {
			id: 'kb-1',
			brand: 'NyxKeys',
			name: 'Athena',
			size: '65%',
			layout: 'WK',
			purchase: { vendor: 'NyxKeys', orderStatus: 'Delivered' }
		};

		expect(valuesByTag(keyboardFields, keyboard)).toEqual({
			name: ['Athena'],
			brand: ['NyxKeys'],
			size: ['65%'],
			layout: ['WK'],
			vendor: ['NyxKeys'],
			status: ['Delivered']
		});
	});

	it('reads a switch', () => {
		const sw: Switch = {
			id: 'sw-1',
			brand: 'Gateron',
			availableQuantity: 0,
			manufacturer: 'Gateron',
			name: 'Oil King',
			type: 'Linear',
			material: { topHousing: 'PC', bottomHousing: 'Nylon', stem: 'POM' },
			purchases: [{ vendor: 'Divinikey', orderStatus: 'Ordered', quantity: 1 }]
		};

		expect(valuesByTag(switchFields, sw)).toEqual({
			name: ['Oil King'],
			brand: ['Gateron'],
			manufacturer: ['Gateron'],
			type: ['Linear'],
			material: ['PC', 'Nylon', 'POM'],
			top: ['PC'],
			bottom: ['Nylon'],
			stem: ['POM'],
			vendor: ['Divinikey'],
			status: ['Ordered'],
			modded: ['no'],
			mod: [],
			available: []
		});
	});

	it("reads a switch's mods, with units on the numbers", () => {
		const mod = switchFields.find((field) => field.tag === 'mod')!;
		const sw: Switch = {
			id: 'sw-4',
			brand: 'Gateron',
			availableQuantity: 0,
			name: 'Yellow',
			type: 'Linear',
			mods: {
				film: { brand: 'TX', material: 'PC', thickness: 0.125 },
				stem: { lube: '205g0' },
				spring: { name: 'TX', actuation: 63.5, bottomOut: 68, length: 22, lube: '105' }
			}
		};

		expect(mod.values(sw)).toEqual([
			'film',
			'stem',
			'spring',
			'lube',
			'TX',
			'PC',
			'0.125mm',
			'205g0',
			'TX',
			'22mm',
			'63.5g',
			'68g',
			'105'
		]);
		expect(
			filterByFields(
				[sw, { ...sw, id: 'sw-5', mods: { film: { thickness: 0.15 } } }],
				switchFields,
				[
					{ tag: 'mod', value: 'lube' },
					{ tag: 'mod', value: 'film' }
				]
			).map((item) => item.id)
		).toEqual(['sw-4']);
	});

	it('keeps switches by whether they are modded', () => {
		const modded = switchFields.find((field) => field.tag === 'modded')!;
		const stock: Switch = {
			id: 'sw-5',
			brand: 'HMX',
			name: 'Aperol',
			type: 'Linear',
			availableQuantity: 0
		};
		const lubed: Switch = { ...stock, mods: { stem: { lube: '205g0' } } };

		expect(modded.matches?.(lubed, 'yes')).toBe(true);
		expect(modded.matches?.(lubed, 'no')).toBe(false);
		expect(modded.matches?.(stock, 'no')).toBe(true);
		expect(modded.matches?.({ ...stock, mods: { stem: {} } }, 'yes')).toBe(false);
	});

	it('keeps switches with at least the asked-for number free', () => {
		const available = switchFields.find((field) => field.tag === 'available')!;
		const sw: Switch = {
			id: 'sw-3',
			brand: 'HMX',
			name: 'Aperol',
			type: 'Linear',
			availableQuantity: 90
		};

		expect(available.matches?.(sw, '90')).toBe(true);
		expect(available.matches?.(sw, ' 70 ')).toBe(true);
		expect(available.matches?.(sw, '91')).toBe(false);
	});

	it('reads the vendor and status of every purchase', () => {
		const sw: Switch = {
			id: 'sw-2',
			brand: 'Gateron',
			availableQuantity: 0,
			name: 'Oil King',
			type: 'Linear',
			purchases: [
				{ vendor: 'Divinikey', orderStatus: 'Delivered', quantity: 1 },
				{ vendor: 'KBDfans', orderStatus: 'Ordered', quantity: 1 }
			]
		};
		const part: ECPart = { ...sw, partType: ECPartType.Domes };

		const expected = { vendor: ['Divinikey', 'KBDfans'], status: ['Delivered', 'Ordered'] };
		expect(valuesByTag(switchFields, sw)).toMatchObject(expected);
		expect(valuesByTag(ecPartFields, part)).toMatchObject(expected);
	});

	it('reads an EC part, whatever its part type', () => {
		const domes: ECPart = {
			id: 'ec-1',
			brand: 'Deskeys',
			name: 'Silicone domes',
			partType: ECPartType.Domes,
			domes: { weight: 45, material: 'Silicone', color: 'Red' },
			purchases: [{ vendor: 'Deskeys', orderStatus: 'Delivered', quantity: 1 }]
		};
		const sliders: ECPart = {
			id: 'ec-2',
			brand: 'Keebwerk',
			name: 'MX sliders',
			partType: ECPartType.Sliders,
			sliders: { size: '1U', stem: 'MX', material: 'POM' }
		};

		expect(valuesByTag(ecPartFields, domes)).toEqual({
			name: ['Silicone domes'],
			brand: ['Deskeys'],
			part: ['Domes'],
			material: ['Silicone'],
			color: ['Red'],
			vendor: ['Deskeys'],
			status: ['Delivered']
		});
		expect(valuesByTag(ecPartFields, sliders)).toMatchObject({
			part: ['Sliders'],
			material: ['POM'],
			color: [undefined]
		});
	});

	it("reads a keycap set, including every kit's name", () => {
		const set: KeycapSet = {
			id: 'set-1',
			brand: 'GMK',
			available: false,
			name: 'Olivia',
			profile: 'Cherry',
			material: 'ABS',
			legendMethod: 'Doubleshot',
			orderStatus: 'Shipped',
			kits: [
				{ kitId: 'base', name: 'Base', purchase: { vendor: 'NovelKeys' } },
				{ kitId: 'novs', name: 'Novelties', purchase: { vendor: 'Dixie Mech' } }
			]
		};

		expect(valuesByTag(keycapSetFields, set)).toEqual({
			name: ['Olivia'],
			brand: ['GMK'],
			profile: ['Cherry'],
			material: ['ABS'],
			legends: ['Doubleshot'],
			kit: ['Base', 'Novelties'],
			vendor: ['NovelKeys', 'Dixie Mech'],
			status: ['Shipped'],
			available: ['no']
		});
		expect(valuesByTag(keycapSetFields, { ...set, available: true }).available).toEqual(['yes']);
	});

	it('keeps keycap sets by whether they are free for a new build', () => {
		const available = keycapSetFields.find((field) => field.tag === 'available')!;
		const free: KeycapSet = { id: 'set-3', brand: 'GMK', name: 'Olivia', available: true };
		const used: KeycapSet = { ...free, available: false };

		expect(available.matches?.(free, 'yes')).toBe(true);
		expect(available.matches?.(free, 'no')).toBe(false);
		expect(available.matches?.(used, 'false')).toBe(true);
		expect(available.matches?.(used, 'o')).toBe(false);
	});

	it("reads a build's keyboard, and the parts, keycap sets and types of all its builds", () => {
		const current: Build = {
			id: 'b-2',
			keyboard: { id: 'kb-1', brand: 'NyxKeys', name: 'Athena' },
			buildType: 'MX',
			switches: [
				{
					_switch: {
						id: 'sw-1',
						brand: 'Gateron',
						name: 'Oil King',
						type: 'Linear',
						modded: false
					},
					count: 70
				}
			],
			keycapSets: [{ id: 'set-1', brand: 'GMK', name: 'Olivia', kits: [] }],
			artisans: [{ id: 'a-1', maker: 'Jelly Key', name: 'Koi' }]
		};
		const past: Build = {
			id: 'b-1',
			keyboard: current.keyboard,
			buildType: 'MX',
			switches: [
				{
					_switch: { id: 'sw-2', brand: 'HMX', name: 'Yogurt S', type: 'Linear', modded: false },
					count: 68
				}
			]
		};
		const ec: Build = {
			id: 'b-0',
			keyboard: current.keyboard,
			buildType: 'EC',
			ecParts: [
				{
					ecPart: { id: 'ec-1', brand: 'Deskeys', name: 'Silicone domes', partType: 'domes' },
					count: 68
				}
			]
		};
		const group: KeyboardBuildGroup = {
			keyboardId: 'kb-1',
			current,
			builds: [current, past, ec],
			buildCount: 3,
			mixedVisibility: false
		};

		expect(valuesByTag(buildFields, group)).toEqual({
			keyboard: ['Athena'],
			switches: ['Oil King', 'Yogurt S'],
			ec: ['Silicone domes'],
			type: ['MX', 'MX', 'EC'],
			keycaps: ['Olivia'],
			artisan: ['Koi']
		});
	});

	it('reads a deskmat, including the keycap set it matches', () => {
		const deskmat: Deskmat = {
			id: 'd-1',
			brand: 'GMK',
			name: 'Olivia Deskpad',
			material: 'Cloth',
			keycapSet: { id: 'set-1', brand: 'GMK', name: 'Olivia' },
			purchase: { vendor: 'NovelKeys', orderStatus: 'Shipped' },
			visibility: Visibility.Public
		};

		expect(valuesByTag(deskmatFields, deskmat)).toEqual({
			name: ['Olivia Deskpad'],
			brand: ['GMK'],
			material: ['Cloth'],
			keycaps: ['Olivia'],
			vendor: ['NovelKeys'],
			status: ['Shipped']
		});
	});

	it('reads an artisan, including the keycap set it goes with', () => {
		const artisan: Artisan = {
			id: 'a-1',
			maker: 'Jelly Key',
			available: false,
			name: 'Koi',
			colorway: 'Ocean',
			size: '1U',
			profile: 'SA',
			row: 'R1',
			material: 'Resin',
			keycapSet: { id: 'set-1', brand: 'GMK', name: 'Olivia' },
			purchase: { vendor: 'Jelly Key', orderStatus: 'Ordered' },
			visibility: Visibility.Public
		};

		expect(valuesByTag(artisanFields, artisan)).toEqual({
			name: ['Koi'],
			maker: ['Jelly Key'],
			colorway: ['Ocean'],
			size: ['1U'],
			profile: ['SA'],
			row: ['R1'],
			material: ['Resin'],
			keycaps: ['Olivia'],
			vendor: ['Jelly Key'],
			status: ['Ordered'],
			available: ['no']
		});
	});

	it('finds artisans free for a new build', () => {
		const available = artisanFields.find((field) => field.tag === 'available')!;
		const free: Artisan = {
			id: 'a-2',
			maker: 'Jelly Key',
			name: 'Koi',
			available: true,
			visibility: Visibility.Public
		};
		const used: Artisan = { ...free, available: false };

		expect(available.matches?.(free, 'yes')).toBe(true);
		expect(available.matches?.(free, 'no')).toBe(false);
		expect(available.matches?.(used, 'no')).toBe(true);
	});

	it('gives nothing for fields an item leaves out', () => {
		const bare: Keyboard = { id: 'kb-2', brand: 'Bowl', name: 'Manta' };
		const set: KeycapSet = { id: 'set-2', brand: 'SWG', available: false, name: 'Nord' };

		expect(valuesByTag(keyboardFields, bare).size).toEqual([undefined]);
		expect(valuesByTag(keycapSetFields, set).kit).toEqual([]);
	});
});

const labels = <T>(sorts: SortOption<T>[]) => sorts.map((sort) => sort.label);
const sortBy = <T>(sorts: SortOption<T>[], label: string) =>
	sorts.find((sort) => sort.label === label)!.getValue;

describe('collection sorts', () => {
	it('leaves the owner-only sorts out for visitors', () => {
		expect(labels(sortsFor(keyboardSorts, true))).toEqual([
			'Name',
			'Brand',
			'Order status',
			'Order date',
			'Delivery date',
			'Estimated delivery',
			'Total cost',
			'Visibility'
		]);
		expect(labels(sortsFor(keyboardSorts, false))).toEqual([
			'Name',
			'Brand',
			'Order status',
			'Order date',
			'Delivery date',
			'Estimated delivery',
			'Total cost'
		]);
		expect(labels(sortsFor(ecPartSorts, false))).toContain('Part type');
		expect(labels(sortsFor(artisanSorts, false))).toContain('Maker');
	});

	it('marks each price sort as one, for owners and visitors', () => {
		const priceSorts = <T>(sorts: SortOption<T>[]) => labels(sorts.filter((sort) => sort.isPrice));
		for (const isOwner of [true, false]) {
			for (const sorts of [keyboardSorts, switchSorts, ecPartSorts, keycapSetSorts, buildSorts])
				expect(priceSorts(sortsFor<never>(sorts, isOwner))).toEqual(['Total cost']);
			for (const sorts of [deskmatSorts, artisanSorts])
				expect(priceSorts(sortsFor<never>(sorts, isOwner))).toEqual(['Price']);
		}
	});

	it('names a sort by total cost "Total cost" and one by a single price "Price"', () => {
		for (const sorts of [keyboardSorts, switchSorts, ecPartSorts, keycapSetSorts]) {
			expect(labels(sortsFor<never>(sorts, true))).toContain('Total cost');
		}
		for (const sorts of [deskmatSorts, artisanSorts]) {
			expect(labels(sortsFor<never>(sorts, true))).toContain('Price');
		}
		expect(labels(sortsFor(buildSorts, true))).toEqual(['Name', 'Build date', 'Total cost']);
	});

	it("sorts a single-purchase item by its purchase's dates", () => {
		const keyboard: Keyboard = {
			id: 'kb-1',
			brand: 'NyxKeys',
			name: 'Athena',
			purchase: {
				orderDate: new Date('2024-01-15'),
				estimatedDeliveryDate: new Date('2024-05-01'),
				orderStatus: 'Ordered'
			}
		};
		const sorts = sortsFor(keyboardSorts, false);

		expect(sortBy(sorts, 'Order date')(keyboard)).toBe(new Date('2024-01-15').getTime());
		expect(sortBy(sorts, 'Delivery date')(keyboard)).toBeUndefined();
		expect(sortBy(sorts, 'Estimated delivery')(keyboard)).toBe(new Date('2024-05-01').getTime());
		expect(sortBy(sorts, 'Order date')({ ...keyboard, purchase: undefined })).toBeUndefined();
	});

	it('leaves out the estimated delivery of a purchase that has arrived', () => {
		const deskmat: Deskmat = {
			id: 'dm-1',
			brand: 'NovelKeys',
			name: 'Olivia',
			purchase: { estimatedDeliveryDate: new Date('2024-05-01'), orderStatus: 'Delivered' }
		};

		expect(sortBy(sortsFor(deskmatSorts, false), 'Estimated delivery')(deskmat)).toBeUndefined();
	});

	describe("a keycap set's dates", () => {
		const dated = (
			kitId: string,
			orderDate?: string,
			deliveryDate?: string,
			orderStatus?: string
		): KeycapKit => ({
			kitId,
			name: kitId,
			purchase: {
				orderStatus,
				orderDate: orderDate ? new Date(orderDate) : undefined,
				deliveryDate: deliveryDate ? new Date(deliveryDate) : undefined
			}
		});
		const set = (kits?: KeycapKit[]): KeycapSet => ({
			id: 's',
			brand: 'GMK',
			available: false,
			name: 'Olivia',
			kits
		});
		const orderDate = sortBy(sortsFor(keycapSetSorts, false), 'Order date');
		const deliveryDate = sortBy(sortsFor(keycapSetSorts, false), 'Delivery date');

		it("are the earliest of the kits' dates", () => {
			const olivia = set([
				dated('novs', '2024-03-01', '2025-02-01'),
				dated('base', '2024-01-15', '2025-06-01'),
				{ kitId: 'alphas', name: 'alphas' }
			]);
			expect(orderDate(olivia)).toBe(new Date('2024-01-15').getTime());
			expect(deliveryDate(olivia)).toBe(new Date('2025-02-01').getTime());
		});

		it('ignore cancelled kits, unless every kit is cancelled', () => {
			expect(
				orderDate(
					set([
						dated('base', '2024-06-01', undefined, 'Ordered'),
						dated('novs', '2023-01-01', undefined, 'Cancelled')
					])
				)
			).toBe(new Date('2024-06-01').getTime());
			expect(
				orderDate(
					set([
						dated('base', '2024-06-01', undefined, 'Cancelled'),
						dated('novs', '2023-01-01', undefined, 'Cancelled')
					])
				)
			).toBe(new Date('2023-01-01').getTime());
		});

		it('are undefined when no kit has the date', () => {
			expect(orderDate(set([{ kitId: 'base', name: 'base' }, dated('novs')]))).toBeUndefined();
			expect(deliveryDate(set())).toBeUndefined();
		});
	});

	it('reads dates from whatever purchases it is given', () => {
		const [order] = purchaseDateSorts((dates: string[]) =>
			dates.map((date) => ({ orderDate: new Date(date) }))
		);

		expect(order.getValue(['2024-03-01', '2024-02-01'])).toBe(new Date('2024-02-01').getTime());
	});
});
