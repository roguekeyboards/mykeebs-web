import type {
	Artisan,
	Deskmat,
	ECPart,
	Keyboard,
	KeycapSet,
	Switch
} from '@roguekeyboards/mykeebs-api-client';
import { ecPartMaterial, ecPartTypeLabel } from '#lib/ec-parts.js';
import { atLeast, yesOrNo, type SearchField } from '#lib/collection-filter.js';
import type { KeyboardBuildGroup } from '#lib/build-groups.js';
import { isModded, modSearchValues } from '#lib/switch-mods.js';

export const keyboardFields: SearchField<Keyboard>[] = [
	{ tag: 'name', description: "The keyboard's name", values: (kb) => [kb.name] },
	{ tag: 'brand', description: 'Who makes the keyboard', values: (kb) => [kb.brand] },
	{ tag: 'size', description: 'Size, e.g. 65%', values: (kb) => [kb.size] },
	{ tag: 'layout', description: 'Layout, e.g. WK', values: (kb) => [kb.layout] },
	{ tag: 'vendor', description: 'Where it was bought', values: (kb) => [kb.purchase?.vendor] },
	{ tag: 'status', description: 'Order status', values: (kb) => [kb.purchase?.orderStatus] }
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
	{
		tag: 'vendor',
		description: 'Where they were bought',
		values: (sw) => sw.purchases?.map((p) => p.vendor) ?? []
	},
	{
		tag: 'status',
		description: 'Order status',
		values: (sw) => sw.purchases?.map((p) => p.orderStatus) ?? []
	},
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
	{
		tag: 'vendor',
		description: 'Where they were bought',
		values: (part) => part.purchases?.map((p) => p.vendor) ?? []
	},
	{
		tag: 'status',
		description: 'Order status',
		values: (part) => part.purchases?.map((p) => p.orderStatus) ?? []
	}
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
	{ tag: 'vendor', description: 'Where it was bought', values: (mat) => [mat.purchase?.vendor] },
	{ tag: 'status', description: 'Order status', values: (mat) => [mat.purchase?.orderStatus] }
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
	{
		tag: 'vendor',
		description: 'Where it was bought',
		values: (artisan) => [artisan.purchase?.vendor]
	},
	{
		tag: 'status',
		description: 'Order status',
		values: (artisan) => [artisan.purchase?.orderStatus]
	},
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
