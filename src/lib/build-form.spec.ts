import { describe, expect, it } from 'vitest';
import {
	ImageStatus,
	Visibility,
	type Build,
	type KeycapSet,
	type Switch
} from '@roguekeyboards/mykeebs-api-client';
import {
	buildDraftError,
	buildEntries,
	buildInput,
	draftSnapshot,
	kitEntriesFor,
	kitEntry,
	switchEntry,
	withCounted,
	withNew,
	type BuildDraft
} from './build-form.js';

const draft = (overrides: Partial<BuildDraft> = {}): BuildDraft => ({
	keyboardId: 'kb-1',
	buildType: 'MX',
	plate: '',
	pcb: '',
	caseMountType: '',
	durometer: '',
	stabsName: '',
	stabsMountType: '',
	stabsPrice: undefined,
	foam: false,
	buildDate: '',
	notes: '',
	visibility: Visibility.Private,
	switches: [],
	ecParts: [],
	kits: [],
	artisans: [],
	...overrides
});

const yellows: Switch = {
	id: 'sw-1',
	brand: 'Gateron',
	name: 'Yellow',
	type: 'Linear',
	availableQuantity: 70,
	image: { url: 'https://img.example/y.png', status: ImageStatus.Approved },
	mods: { stem: { lube: '205g0' } }
};

describe('build entries', () => {
	it('reads a saved build into rows keyed the way stale references are', () => {
		const build = {
			switches: [
				{ _switch: { id: 'sw-1', brand: 'Gateron', name: 'Yellow', modded: true }, count: 67 }
			],
			keycapSets: [{ id: 'set-1', name: 'Olivia', kits: [{ kitId: 'base', name: 'Base' }] }],
			artisans: [{ id: 'a-1', name: 'Koi', maker: 'Jelly Key', colorway: 'Ocean' }]
		} as unknown as Build;

		const entries = buildEntries(build);

		expect(entries.switches).toEqual([
			{ key: 'sw-1', count: 67, label: 'Yellow (Gateron)', imageUrl: undefined, modded: true }
		]);
		expect(entries.ecParts).toEqual([]);
		expect(entries.kits[0]).toMatchObject({
			key: 'set-1/base',
			keycapSetId: 'set-1',
			kitId: 'base',
			label: 'Olivia — Base'
		});
		expect(entries.artisans[0]).toMatchObject({
			key: 'a-1',
			label: 'Koi',
			sublabel: 'Jelly Key · Ocean'
		});
	});

	it('describes a picked switch, with its mods and photo', () => {
		expect(switchEntry(yellows)).toEqual({
			key: 'sw-1',
			count: 1,
			label: 'Yellow (Gateron)',
			imageUrl: 'https://img.example/y.png',
			modded: true,
			modsSummary: expect.any(String)
		});
	});

	it('adds one to the count when a part is picked again', () => {
		const once = withCounted([], switchEntry(yellows));
		const twice = withCounted(once, switchEntry(yellows));
		expect(twice).toHaveLength(1);
		expect(twice[0].count).toBe(2);
	});

	it('adds only the kits and artisans not already on the build', () => {
		const set = {
			id: 'set-1',
			name: 'Olivia',
			kits: [
				{ kitId: 'base', name: 'Base' },
				{ kitId: 'novelties', name: 'Novelties' },
				{ kitId: 'spacebars', name: 'Spacebars' }
			]
		} as KeycapSet;
		const existing = [kitEntry(set, { kitId: 'base', name: 'Base' }, undefined)];

		const kits = kitEntriesFor(set, new Set(['base', 'novelties']), existing);

		expect(kits.map((kit) => kit.key)).toEqual(['set-1/base', 'set-1/novelties']);
		expect(withNew(kits, [existing[0]])).toBe(kits);
	});
});

describe('buildDraftError', () => {
	it('requires a keyboard', () => {
		expect(buildDraftError(draft({ keyboardId: undefined }))).toBe('A keyboard is required.');
	});

	it('requires a count of at least 1 on the parts the build type uses', () => {
		const zero = { ...switchEntry(yellows), count: 0 };
		expect(buildDraftError(draft({ switches: [zero] }))).toBe(
			'Every switch needs a count of at least 1.'
		);
		expect(buildDraftError(draft({ buildType: 'EC', ecParts: [zero] }))).toBe(
			'Every EC part needs a count of at least 1.'
		);
		expect(buildDraftError(draft({ buildType: 'EC', switches: [zero] }))).toBeNull();
	});
});

describe('buildInput', () => {
	it('leaves out everything empty', () => {
		expect(buildInput({ ...draft(), keyboardId: 'kb-1' })).toEqual({
			keyboard: 'kb-1',
			buildType: 'MX',
			plate: undefined,
			pcb: undefined,
			caseMountType: undefined,
			stabs: undefined,
			foam: undefined,
			switches: undefined,
			ecParts: undefined,
			keycapKits: undefined,
			artisans: undefined,
			buildDate: undefined,
			notes: undefined,
			visibility: Visibility.Private
		});
	});

	it('sends only the parts the build type uses, plus trimmed groups', () => {
		const sw = { ...switchEntry(yellows), count: 67 };
		const part = { key: 'ec-1', label: 'Domes (Deskeys)', count: 87 };
		const input = buildInput({
			...draft({ switches: [sw], ecParts: [part] }),
			keyboardId: 'kb-1',
			durometer: ' 50A ',
			stabsPrice: 0,
			buildDate: '2025-04-01',
			kits: [kitEntry({ id: 'set-1', name: 'Olivia' }, { kitId: 'base', name: 'Base' }, undefined)],
			artisans: [{ key: 'a-1', label: 'Koi' }]
		});

		expect(input.switches).toEqual([{ _switch: 'sw-1', count: 67 }]);
		expect(input.ecParts).toBeUndefined();
		expect(input.caseMountType).toEqual({ type: undefined, durometer: '50A' });
		expect(input.stabs).toEqual({ name: undefined, mountType: undefined, price: 0 });
		expect(input.keycapKits).toEqual([{ keycapSet: 'set-1', kit: 'base' }]);
		expect(input.artisans).toEqual(new Set(['a-1']));
		expect(input.buildDate).toEqual(new Date('2025-04-01'));

		const ec = buildInput({
			...draft({ buildType: 'EC', switches: [sw], ecParts: [part] }),
			keyboardId: 'kb-1'
		});
		expect(ec.switches).toBeUndefined();
		expect(ec.ecParts).toEqual([{ ecPart: 'ec-1', count: 87 }]);
	});
});

describe('draftSnapshot', () => {
	it('ignores the order of picked parts but not their counts', () => {
		const a = { ...switchEntry(yellows), key: 'a' };
		const b = { ...switchEntry(yellows), key: 'b' };
		const snapshot = (switches: (typeof a)[]) => JSON.stringify(draftSnapshot(draft({ switches })));

		expect(snapshot([a, b])).toBe(snapshot([b, a]));
		expect(snapshot([a, b])).not.toBe(snapshot([{ ...a, count: 2 }, b]));
	});
});
