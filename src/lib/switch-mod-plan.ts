import {
	ProblemFromJSON,
	ResponseError,
	Visibility,
	type Build,
	type BulkPurchase,
	type Switch,
	type SwitchInput,
	type SwitchMods,
	type SwitchSplitPurchase
} from '@roguekeyboards/mykeebs-api-client';
import { groupByKeyboard } from '#lib/build-groups.js';
import { bulkPurchaseDrafts, bulkPurchaseInputs } from '#lib/purchases.js';

export type ModPurchase = {
	index: number;
	purchase: BulkPurchase;
	unavailable?: string;
};

export function modPurchases(sw: Switch): ModPurchase[] {
	return (sw.purchases ?? []).map((purchase, index) => {
		if (purchase.orderStatus !== 'Delivered')
			return { index, purchase, unavailable: 'Not delivered' };
		if (!purchase.quantity) return { index, purchase, unavailable: 'No quantity recorded' };
		return { index, purchase };
	});
}

export function canMod(sw: Switch): boolean {
	return modPurchases(sw).some((p) => !p.unavailable);
}

export type ModPlan =
	| { kind: 'update' }
	| { kind: 'split'; purchases: SwitchSplitPurchase[]; total: number }
	| { kind: 'none' };

export function modPlan(sw: Switch, counts: ReadonlyMap<number, number>): ModPlan {
	const purchases = modPurchases(sw);
	const split = purchases.flatMap(({ index, unavailable }) => {
		const count = counts.get(index) ?? 0;
		return !unavailable && count > 0 ? [{ purchase: index, count }] : [];
	});
	if (split.length === 0) return { kind: 'none' };
	const everything = purchases.every(
		({ index, purchase, unavailable }) => !unavailable && counts.get(index) === purchase.quantity
	);
	if (everything) return { kind: 'update' };
	return { kind: 'split', purchases: split, total: split.reduce((sum, p) => sum + p.count, 0) };
}

export type AffectedBuild = { build: Build; current: boolean; count: number };

export function affectedBuilds(builds: Build[], switchId: string): AffectedBuild[] {
	return groupByKeyboard(builds)
		.flatMap((group) =>
			group.builds.map((build) => ({
				build,
				current: build === group.current,
				count: (build.switches ?? [])
					.filter((entry) => entry._switch.id === switchId)
					.reduce((sum, entry) => sum + entry.count, 0)
			}))
		)
		.filter((affected) => affected.count > 0)
		.sort((a, b) => Number(b.current) - Number(a.current));
}

// A split of more than are free must take some from a current build.
export function takenFromCurrentBuilds(sw: Switch, plan: ModPlan): number {
	return plan.kind === 'split' ? Math.max(0, plan.total - sw.availableQuantity) : 0;
}

export function switchInputWithMods(sw: Switch, mods: SwitchMods | undefined): SwitchInput {
	return {
		brand: sw.brand,
		manufacturer: sw.manufacturer,
		name: sw.name,
		type: sw.type,
		pins: sw.pins,
		factoryLubed: sw.factoryLubed,
		material: sw.material,
		force: sw.force,
		spring: sw.spring,
		mods,
		purchases: bulkPurchaseInputs(bulkPurchaseDrafts(sw.purchases)),
		notes: sw.notes,
		visibility: sw.visibility ?? Visibility.Private
	};
}

export const MOD_CONFLICT_MESSAGE =
	'This switch changed while you were modding it. Check the counts and save again.';

export async function modSaveFailure(
	err: unknown
): Promise<{ conflict: boolean; message: string }> {
	const status = err instanceof ResponseError ? err.response.status : undefined;
	if (status === 409) return { conflict: true, message: MOD_CONFLICT_MESSAGE };
	if (status === 422) {
		const body: unknown = await (err as ResponseError).response
			.clone()
			.json()
			.catch(() => null);
		const detail = body && typeof body === 'object' ? ProblemFromJSON(body).detail : undefined;
		if (detail) return { conflict: false, message: detail };
	}
	return { conflict: false, message: 'Could not save the mods.' };
}
