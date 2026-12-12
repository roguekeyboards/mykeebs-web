import type { Build } from '@roguekeyboards/mykeebs-api-client';
import { groupByKeyboard } from '#lib/build-groups.js';
import { filterByStatus } from '#lib/collection-filter.js';
import { COLLECTION_KEYS, type CollectionLists } from '#lib/collection-lists.js';
import type { StatusFilter } from '#lib/order-status.js';

type Entry = { status: string; price: number | undefined };

export type CollectionStats = Record<keyof CollectionLists, Entry[]> & {
	builds: number;
	buildsTotalCost: number;
	currency: string | undefined;
};

export type Tally = Record<keyof CollectionLists | 'builds', number>;

export function collectionStats(lists: CollectionLists & { builds: Build[] }): CollectionStats {
	const { keyboards, switches, ecParts, keycapSets, artisans, deskmats, builds } = lists;
	const currentBuilds = groupByKeyboard(builds).map((group) => group.current);
	const single = (purchase: { orderStatus?: string; price?: number } | undefined): Entry => ({
		status: purchase?.orderStatus ?? '',
		price: purchase?.orderStatus === 'Cancelled' ? undefined : purchase?.price
	});
	return {
		keyboards: keyboards.map((k) => ({
			status: k.purchase?.orderStatus ?? '',
			price: k.totalCost
		})),
		switches: switches.map((s) => ({ status: s.orderStatus ?? '', price: s.totalCost })),
		ecParts: ecParts.map((p) => ({ status: p.orderStatus ?? '', price: p.totalCost })),
		keycapSets: keycapSets.map((k) => ({ status: k.orderStatus ?? '', price: k.totalCost })),
		artisans: artisans.map((a) => single(a.purchase)),
		deskmats: deskmats.map((d) => single(d.purchase)),
		builds: currentBuilds.length,
		buildsTotalCost: currentBuilds.reduce((sum, b) => sum + (b.totalCost ?? 0), 0),
		// Undefined when mykeebs-api withheld every price, which hides the totals
		// rather than showing a misleading $0.00.
		currency: [
			...keyboards,
			...switches,
			...ecParts,
			...keycapSets,
			...[...artisans, ...deskmats].map((item) => ({ currency: item.purchase?.currency })),
			...builds
		]
			.map((i) => i.currency)
			.find(Boolean)
	};
}

function tally(
	stats: CollectionStats,
	filter: StatusFilter,
	measure: (entries: Entry[]) => number,
	builds: number
): Tally {
	const tallies = Object.fromEntries(
		COLLECTION_KEYS.map((key) => [
			key,
			measure(filterByStatus(stats[key], filter, (e) => e.status))
		])
	) as Record<keyof CollectionLists, number>;
	return { ...tallies, builds: filter === 'all' ? builds : 0 };
}

// Builds carry no order status, so they only count under 'all'.
export function countsFor(stats: CollectionStats, filter: StatusFilter): Tally {
	return tally(stats, filter, (entries) => entries.length, stats.builds);
}

export function totalsFor(stats: CollectionStats, filter: StatusFilter): Tally {
	const sum = (entries: Entry[]) => entries.reduce((total, e) => total + (e.price ?? 0), 0);
	return tally(stats, filter, sum, stats.buildsTotalCost);
}
