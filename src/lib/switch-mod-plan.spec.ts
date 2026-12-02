import { describe, expect, it } from 'vitest';
import {
	ResponseError,
	Visibility,
	type Build,
	type Switch
} from '@roguekeyboards/mykeebs-api-client';
import {
	affectedBuilds,
	canMod,
	MOD_CONFLICT_MESSAGE,
	modPlan,
	modPurchases,
	modSaveFailure,
	switchInputWithMods,
	takenFromCurrentBuilds
} from './switch-mod-plan';

const yellows: Switch = {
	id: 'sw-1',
	brand: 'Gateron',
	name: 'Yellow',
	type: 'Linear',
	availableQuantity: 20,
	purchases: [
		{ vendor: 'Divinikey', quantity: 70, orderStatus: 'Delivered' },
		{ vendor: 'KBDfans', quantity: 20, orderStatus: 'Delivered' }
	]
};

const counts = (...values: number[]) => new Map(values.map((count, index) => [index, count]));

describe('switch mod plan', () => {
	it('only offers delivered purchases with a quantity', () => {
		const sw: Switch = {
			...yellows,
			purchases: [
				{ quantity: 70, orderStatus: 'Delivered' },
				{ quantity: 20, orderStatus: 'Shipped' },
				{ orderStatus: 'Delivered' }
			]
		};

		expect(modPurchases(sw).map((p) => p.unavailable)).toEqual([
			undefined,
			'Not delivered',
			'No quantity recorded'
		]);
		expect(canMod(sw)).toBe(true);
		expect(canMod({ ...sw, purchases: sw.purchases!.slice(1) })).toBe(false);
		expect(canMod({ ...sw, purchases: undefined })).toBe(false);
	});

	it('updates the switch when every switch is taken', () => {
		expect(modPlan(yellows, counts(70, 20))).toEqual({ kind: 'update' });
	});

	it('splits when only some are taken, skipping purchases left at 0', () => {
		expect(modPlan(yellows, counts(60, 0))).toEqual({
			kind: 'split',
			purchases: [{ purchase: 0, count: 60 }],
			total: 60
		});
		expect(modPlan(yellows, counts(70, 19))).toMatchObject({ kind: 'split', total: 89 });
	});

	it('updates the switch when every delivered switch is taken, whatever is still on order', () => {
		const sw: Switch = {
			...yellows,
			purchases: [
				yellows.purchases![0],
				{ quantity: 20, orderStatus: 'Ordered' },
				{ orderStatus: 'Delivered' }
			]
		};

		expect(modPlan(sw, counts(70))).toEqual({ kind: 'update' });
		expect(modPlan(sw, counts(69))).toMatchObject({ kind: 'split', total: 69 });
	});

	it('does nothing when nothing is taken', () => {
		expect(modPlan(yellows, counts(0, 0))).toEqual({ kind: 'none' });
	});

	it('counts how many a split must take from current builds', () => {
		expect(takenFromCurrentBuilds(yellows, modPlan(yellows, counts(60, 0)))).toBe(40);
		expect(takenFromCurrentBuilds(yellows, modPlan(yellows, counts(0, 20)))).toBe(0);
		expect(takenFromCurrentBuilds(yellows, { kind: 'update' })).toBe(0);
	});

	it('lists the builds using a switch, current ones first, with how many each uses', () => {
		const ref = { id: 'sw-1', brand: 'Gateron', name: 'Yellow', type: 'Linear', modded: false };
		const other = { ...ref, id: 'sw-2' };
		const keyboard = { id: 'kb-1', brand: 'NyxKeys', name: 'Athena' };
		const old: Build = {
			id: 'b-1',
			keyboard,
			buildType: 'MX',
			buildDate: new Date('2025-01-01'),
			switches: [{ _switch: ref, count: 67 }]
		};
		const rebuilt: Build = {
			...old,
			id: 'b-2',
			buildDate: new Date('2026-01-01'),
			switches: [{ _switch: other, count: 67 }]
		};
		const current: Build = {
			id: 'b-3',
			keyboard: { ...keyboard, id: 'kb-2' },
			buildType: 'MX',
			switches: [
				{ _switch: ref, count: 60 },
				{ _switch: other, count: 7 }
			]
		};

		expect(
			affectedBuilds([old, rebuilt, current], 'sw-1').map((a) => [a.build.id, a.current, a.count])
		).toEqual([
			['b-3', true, 60],
			['b-1', false, 67]
		]);
	});

	it("saves a switch's other fields untouched alongside the mods", () => {
		const mods = { stem: { lube: '205g0' } };

		expect(switchInputWithMods({ ...yellows, notes: 'Smooth' }, mods)).toEqual({
			brand: 'Gateron',
			name: 'Yellow',
			type: 'Linear',
			mods,
			purchases: yellows.purchases,
			notes: 'Smooth',
			visibility: Visibility.Private
		});
	});

	it('reads a failed save', async () => {
		const problem = (status: number, body: object) =>
			new ResponseError(
				new Response(JSON.stringify(body), {
					status,
					headers: { 'Content-Type': 'application/problem+json' }
				})
			);

		expect(await modSaveFailure(problem(409, { status: 409, title: 'Conflict' }))).toEqual({
			conflict: true,
			message: MOD_CONFLICT_MESSAGE
		});
		expect(
			await modSaveFailure(
				problem(422, { status: 422, title: 'Invalid', detail: 'Purchase 2 is not Delivered.' })
			)
		).toEqual({ conflict: false, message: 'Purchase 2 is not Delivered.' });
		expect(await modSaveFailure(problem(422, { status: 422, title: 'Invalid' }))).toEqual({
			conflict: false,
			message: 'Could not save the mods.'
		});
		expect(await modSaveFailure(new Error('offline'))).toEqual({
			conflict: false,
			message: 'Could not save the mods.'
		});
	});
});
