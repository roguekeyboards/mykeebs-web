import type {
	Artisan,
	Deskmat,
	ECPart,
	Keyboard,
	KeycapSet,
	Purchase,
	Switch
} from '@roguekeyboards/mykeebs-api-client';
import { ecPartMaterial, ecPartTypeLabel } from '#lib/ec-parts.js';
import { earliestDate, type PurchaseDateField } from '#lib/purchases.js';
import { atLeast, yesOrNo, type SearchField } from '#lib/collection-filter.js';
import type { KeyboardBuildGroup } from '#lib/build-groups.js';
import { isModded, modSearchValues } from '#lib/switch-mods.js';

type PurchaseLike = Partial<Purchase>;

function purchaseFields<T>(get: (item: T) => PurchaseLike | undefined): SearchField<T>[] {
	return [
		{ tag: 'vendor', description: 'Where it was bought', values: (item) => [get(item)?.vendor] },
		{ tag: 'status', description: 'Order status', values: (item) => [get(item)?.orderStatus] }
	];
}

function purchasesFields<T>(get: (item: T) => PurchaseLike[] | undefined): SearchField<T>[] {
	return [
		{
			tag: 'vendor',
			description: 'Where they were bought',
			values: (item) => get(item)?.map((p) => p.vendor) ?? []
		},
		{
			tag: 'status',
			description: 'Order status',
			values: (item) => get(item)?.map((p) => p.orderStatus) ?? []
		}
	];
}

export const keyboardFields: SearchField<Keyboard>[] = [
	{ tag: 'name', description: "The keyboard's name", values: (kb) => [kb.name] },
	{ tag: 'brand', description: 'Who makes the keyboard', values: (kb) => [kb.brand] },
	{ tag: 'size', description: 'Size, e.g. 65%', values: (kb) => [kb.size] },
	{ tag: 'layout', description: 'Layout, e.g. WK', values: (kb) => [kb.layout] },
	...purchaseFields((kb: Keyboard) => kb.purchase)
];

export const switchFields: SearchField<Switch>[] = [
	{ tag: 'name', description: "The switch's name", values: (sw) => [sw.name] },
	{ tag: 'brand', description: 'Who sells the switch', values: (sw) => [sw.brand] },
	{ tag: 'manufacturer', description: 'Who makes the switch', values: (sw) => [sw.manufacturer] },
	{ tag: 'type', description: 'Linear, tactile or clicky', values: (sw) => [sw.type] },
	{
		tag: 'material',
		description: 'Any housing or stem material',
		values: (sw) => [sw.material?.topHousing, sw.material?.bottomHousing, sw.material?.stem]
	},
	{ tag: 'top', description: 'Top housing material', values: (sw) => [sw.material?.topHousing] },
	{
		tag: 'bottom',
		description: 'Bottom housing material',
		values: (sw) => [sw.material?.bottomHousing]
	},
	{ tag: 'stem', description: 'Stem material', values: (sw) => [sw.material?.stem] },
	...purchasesFields((sw: Switch) => sw.purchases),
	{
		tag: 'modded',
		description: 'Modded: yes or no',
		values: (sw) => [isModded(sw.mods) ? 'yes' : 'no'],
		matches: (sw, value) => yesOrNo(value) === isModded(sw.mods)
	},
	{
		tag: 'mod',
		description: 'A kind of mod (lube, film, stem, spring) or any detail, e.g. 205g0',
		values: (sw) => modSearchValues(sw.mods)
	},
	{
		tag: 'available',
		description: 'At least this many free for a new build',
		values: () => [],
		matches: (sw, value) => atLeast(sw.availableQuantity, value)
	}
];

export const ecPartFields: SearchField<ECPart>[] = [
	{ tag: 'name', description: "The part's name", values: (part) => [part.name] },
	{ tag: 'brand', description: 'Who sells the part', values: (part) => [part.brand] },
	{
		tag: 'part',
		description: 'Domes, sliders, housings, springs or rings',
		values: (part) => [ecPartTypeLabel(part.partType)]
	},
	{ tag: 'material', description: "The part's material", values: (part) => [ecPartMaterial(part)] },
	{ tag: 'color', description: 'Dome color', values: (part) => [part.domes?.color] },
	...purchasesFields((part: ECPart) => part.purchases)
];

export const keycapSetFields: SearchField<KeycapSet>[] = [
	{ tag: 'name', description: "The set's name", values: (set) => [set.name] },
	{ tag: 'brand', description: 'Who makes the set', values: (set) => [set.brand] },
	{ tag: 'profile', description: 'Profile, e.g. Cherry', values: (set) => [set.profile] },
	{ tag: 'material', description: 'Material, e.g. PBT', values: (set) => [set.material] },
	{
		tag: 'legends',
		description: 'How the legends are made, e.g. Doubleshot',
		values: (set) => [set.legendMethod]
	},
	{
		tag: 'kit',
		description: 'A kit in the set',
		values: (set) => set.kits?.map((kit) => kit.name) ?? []
	},
	{
		tag: 'vendor',
		description: 'Where any kit was bought',
		values: (set) => set.kits?.map((kit) => kit.purchase?.vendor) ?? []
	},
	{ tag: 'status', description: 'Order status', values: (set) => [set.orderStatus] },
	{
		tag: 'available',
		description: 'Free for a new build: yes or no',
		values: (set) => [set.available ? 'yes' : 'no'],
		matches: (set, value) => yesOrNo(value) === set.available
	}
];

export const deskmatFields: SearchField<Deskmat>[] = [
	{ tag: 'name', description: "The deskmat's name", values: (mat) => [mat.name] },
	{ tag: 'brand', description: 'Who makes the deskmat', values: (mat) => [mat.brand] },
	{ tag: 'material', description: 'Material, e.g. Cloth', values: (mat) => [mat.material] },
	{
		tag: 'keycaps',
		description: 'The keycap set it matches',
		values: (mat) => [mat.keycapSet?.name]
	},
	...purchaseFields((mat: Deskmat) => mat.purchase)
];

export const artisanFields: SearchField<Artisan>[] = [
	{ tag: 'name', description: "The artisan's name", values: (artisan) => [artisan.name] },
	{ tag: 'maker', description: 'Who made the artisan', values: (artisan) => [artisan.maker] },
	{ tag: 'colorway', description: 'Colorway', values: (artisan) => [artisan.colorway] },
	{ tag: 'size', description: 'Size, e.g. 1U', values: (artisan) => [artisan.size] },
	{ tag: 'profile', description: 'Profile, e.g. SA', values: (artisan) => [artisan.profile] },
	{ tag: 'row', description: 'Row, e.g. R1', values: (artisan) => [artisan.row] },
	{ tag: 'material', description: 'Material, e.g. Resin', values: (artisan) => [artisan.material] },
	{
		tag: 'keycaps',
		description: 'The keycap set it goes with',
		values: (artisan) => [artisan.keycapSet?.name]
	},
	...purchaseFields((artisan: Artisan) => artisan.purchase),
	{
		tag: 'available',
		description: 'Free for a new build: yes or no',
		values: (artisan) => [artisan.available ? 'yes' : 'no'],
		matches: (artisan, value) => yesOrNo(value) === artisan.available
	}
];

export const buildFields: SearchField<KeyboardBuildGroup>[] = [
	{
		tag: 'keyboard',
		description: 'The keyboard built',
		values: (group) => [group.current.keyboard.name]
	},
	{
		tag: 'switches',
		description: 'Switches in any build of the keyboard',
		values: (group) =>
			group.builds.flatMap((build) => build.switches?.map((entry) => entry._switch.name) ?? [])
	},
	{
		tag: 'ec',
		description: 'EC parts in any build of the keyboard',
		values: (group) =>
			group.builds.flatMap((build) => build.ecParts?.map((entry) => entry.ecPart.name) ?? [])
	},
	{
		tag: 'type',
		description: 'Build type, e.g. MX or EC',
		values: (group) => group.builds.map((build) => build.buildType)
	},
	{
		tag: 'keycaps',
		description: 'Keycap sets on any build of the keyboard',
		values: (group) =>
			group.builds.flatMap((build) => build.keycapSets?.map((set) => set.name) ?? [])
	},
	{
		tag: 'artisan',
		description: 'Artisans on any build of the keyboard',
		values: (group) =>
			group.builds.flatMap((build) => build.artisans?.map((artisan) => artisan.name) ?? [])
	}
];

export type SortOption<T> = {
	label: string;
	getValue: (item: T) => string | number | undefined;
	// Offered only while an item has one: mykeebs-api leaves out prices the viewer may not see.
	isPrice?: boolean;
};
type CollectionSort<T> = SortOption<T> & { ownerOnly?: boolean };

export function sortsFor<T>(sorts: CollectionSort<T>[], isOwner: boolean): SortOption<T>[] {
	return sorts
		.filter((sort) => isOwner || !sort.ownerOnly)
		.map(({ label, getValue, isPrice }) => ({ label, getValue, isPrice }));
}

export function purchaseDateSorts<T>(
	getPurchases: (item: T) => (PurchaseLike | undefined)[] | undefined
): SortOption<T>[] {
	const earliest = (item: T, field: PurchaseDateField) =>
		earliestDate({ purchases: (getPurchases(item) ?? []).map((p) => p ?? {}) }, field);
	return [
		{ label: 'Order date', getValue: (item) => earliest(item, 'orderDate') },
		{ label: 'Delivery date', getValue: (item) => earliest(item, 'deliveryDate') },
		{ label: 'Estimated delivery', getValue: (item) => earliest(item, 'estimatedDeliveryDate') }
	];
}

export const keyboardSorts: CollectionSort<Keyboard>[] = [
	{ label: 'Name', getValue: (kb) => kb.name },
	{ label: 'Brand', getValue: (kb) => kb.brand },
	{ label: 'Order status', getValue: (kb) => kb.purchase?.orderStatus },
	...purchaseDateSorts((kb: Keyboard) => [kb.purchase]),
	{ label: 'Total cost', getValue: (kb) => kb.totalCost ?? undefined, isPrice: true },
	{ label: 'Visibility', getValue: (kb) => kb.visibility, ownerOnly: true }
];

export const switchSorts: CollectionSort<Switch>[] = [
	{ label: 'Name', getValue: (sw) => sw.name },
	{ label: 'Brand', getValue: (sw) => sw.brand },
	{ label: 'Order status', getValue: (sw) => sw.orderStatus },
	...purchaseDateSorts((sw: Switch) => sw.purchases),
	{ label: 'Total cost', getValue: (sw) => sw.totalCost, isPrice: true },
	{ label: 'Visibility', getValue: (sw) => sw.visibility, ownerOnly: true }
];

export const ecPartSorts: CollectionSort<ECPart>[] = [
	{ label: 'Name', getValue: (part) => part.name },
	{ label: 'Brand', getValue: (part) => part.brand },
	{ label: 'Part type', getValue: (part) => ecPartTypeLabel(part.partType) },
	{ label: 'Order status', getValue: (part) => part.orderStatus },
	...purchaseDateSorts((part: ECPart) => part.purchases),
	{ label: 'Total cost', getValue: (part) => part.totalCost, isPrice: true },
	{ label: 'Visibility', getValue: (part) => part.visibility, ownerOnly: true }
];

export const keycapSetSorts: CollectionSort<KeycapSet>[] = [
	{ label: 'Name', getValue: (set) => set.name },
	{ label: 'Brand', getValue: (set) => set.brand },
	{ label: 'Order status', getValue: (set) => set.orderStatus ?? undefined },
	...purchaseDateSorts((set: KeycapSet) => set.kits?.map((kit) => kit.purchase)),
	{ label: 'Total cost', getValue: (set) => set.totalCost ?? undefined, isPrice: true },
	{ label: 'Visibility', getValue: (set) => set.visibility, ownerOnly: true }
];

export const deskmatSorts: CollectionSort<Deskmat>[] = [
	{ label: 'Name', getValue: (mat) => mat.name },
	{ label: 'Brand', getValue: (mat) => mat.brand },
	{ label: 'Order status', getValue: (mat) => mat.purchase?.orderStatus },
	...purchaseDateSorts((mat: Deskmat) => [mat.purchase]),
	{ label: 'Price', getValue: (mat) => mat.purchase?.price, isPrice: true },
	{ label: 'Visibility', getValue: (mat) => mat.visibility, ownerOnly: true }
];

export const artisanSorts: CollectionSort<Artisan>[] = [
	{ label: 'Name', getValue: (artisan) => artisan.name },
	{ label: 'Maker', getValue: (artisan) => artisan.maker },
	{ label: 'Order status', getValue: (artisan) => artisan.purchase?.orderStatus },
	...purchaseDateSorts((artisan: Artisan) => [artisan.purchase]),
	{ label: 'Price', getValue: (artisan) => artisan.purchase?.price, isPrice: true },
	{ label: 'Visibility', getValue: (artisan) => artisan.visibility, ownerOnly: true }
];

export const buildSorts: CollectionSort<KeyboardBuildGroup>[] = [
	{ label: 'Name', getValue: (group) => group.current.keyboard.name },
	{ label: 'Build date', getValue: (group) => group.current.buildDate?.getTime() },
	{
		label: 'Total cost',
		getValue: (group) => group.current.totalCost ?? undefined,
		isPrice: true
	}
];
