import { describe, expect, it } from 'vitest';
import type { SwitchMods } from '@roguekeyboards/mykeebs-api-client';
import { isModded, modSearchValues, modsDraft, modsFromDraft, modsSummary } from './switch-mods';

const full: SwitchMods = {
	film: { brand: 'Deskeys', material: 'PC', thickness: 0.125 },
	stem: { name: 'Long pole', material: 'POM', lube: '205g0' },
	spring: {
		name: 'TX',
		material: 'Stainless steel',
		length: 22,
		actuation: 63.5,
		bottomOut: 68,
		lube: '105'
	}
};

describe('switch mods', () => {
	it('round-trips every field through a draft', () => {
		expect(modsFromDraft(modsDraft(full))).toEqual(full);
	});

	it('drops blank fields, empty groups and an empty record', () => {
		const draft = { ...modsDraft(), stemLube: ' 205g0 ', springName: '  ', filmThickness: null };

		expect(modsFromDraft(draft)).toEqual({
			film: undefined,
			stem: { name: undefined, material: undefined, lube: '205g0' },
			spring: undefined
		});
		expect(modsFromDraft(modsDraft())).toBeUndefined();
	});

	it('counts a switch as modded only when some mod is set', () => {
		expect(isModded(undefined)).toBe(false);
		expect(isModded({ stem: {} })).toBe(false);
		expect(isModded({ film: { thickness: 0 } })).toBe(true);
	});

	it('summarizes the mods, with one lube when stem and spring share it', () => {
		expect(modsSummary(full)).toBe(
			'Stem lubed 205g0, Spring lubed 105, Deskeys PC 0.125mm film, Long pole POM stem, TX Stainless steel 63.5g/68g 22mm spring'
		);
		expect(modsSummary({ stem: { lube: '205g0' }, spring: { lube: '205g0', actuation: 62 } })).toBe(
			'Lubed 205g0, 62g spring'
		);
		expect(modsSummary({})).toBeUndefined();
	});

	it('searches by the kind of mod as well as its details', () => {
		expect(modSearchValues({ stem: { lube: '205g0' }, film: { thickness: 0.125 } })).toEqual([
			'film',
			'stem',
			'lube',
			'0.125mm',
			'205g0'
		]);
		expect(modSearchValues({ spring: { actuation: 62 }, stem: {} })).toEqual(['spring', '62g']);
		expect(modSearchValues(undefined)).toEqual([]);
	});
});
