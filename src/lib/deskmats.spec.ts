import { describe, expect, it } from 'vitest';
import { Visibility } from '@roguekeyboards/mykeebs-api-client';
import {
	deskmatSize,
	deskmatSpecs,
	deskmatThickness,
	dimensionError,
	keycapSetLabel,
	stitchedEdgesLabel
} from './deskmats.js';

const base = { id: 'd', brand: 'GMK', name: 'Olivia', visibility: Visibility.Public };

describe('deskmatSize', () => {
	it('gives width by height', () => {
		expect(deskmatSize({ widthMm: 900, heightMm: 400 })).toBe('900 × 400mm');
	});

	it('names the one side it has', () => {
		expect(deskmatSize({ widthMm: 900 })).toBe('900mm wide');
		expect(deskmatSize({ heightMm: 400 })).toBe('400mm tall');
	});

	it('is absent with neither side', () => {
		expect(deskmatSize({})).toBeUndefined();
	});
});

describe('deskmatThickness', () => {
	it('gives the thickness, or nothing', () => {
		expect(deskmatThickness({ thicknessMm: 4 })).toBe('4mm thick');
		expect(deskmatThickness({})).toBeUndefined();
	});
});

describe('deskmatSpecs', () => {
	it('lists size, thickness and material, skipping what is missing', () => {
		expect(
			deskmatSpecs({ ...base, widthMm: 900, heightMm: 400, thicknessMm: 4, material: 'Cloth' })
		).toEqual(['900 × 400mm', '4mm thick', 'Cloth']);
		expect(deskmatSpecs({ ...base, material: 'Cork' })).toEqual(['Cork']);
		expect(deskmatSpecs(base)).toEqual([]);
	});
});

describe('stitchedEdgesLabel', () => {
	it('tells no apart from not set', () => {
		expect(stitchedEdgesLabel(true)).toBe('Yes');
		expect(stitchedEdgesLabel(false)).toBe('No');
		expect(stitchedEdgesLabel(undefined)).toBeUndefined();
	});
});

describe('keycapSetLabel', () => {
	it('puts the brand first', () => {
		expect(keycapSetLabel({ brand: 'GMK', name: 'Olivia' })).toBe('GMK Olivia');
	});
});

describe('dimensionError', () => {
	const none = { widthMm: undefined, heightMm: undefined, thicknessMm: undefined };

	it('allows blanks and sizes within what mykeebs-api takes', () => {
		expect(dimensionError(none)).toBeUndefined();
		expect(dimensionError({ widthMm: 10000, heightMm: null, thicknessMm: 100 })).toBeUndefined();
		expect(dimensionError({ ...none, thicknessMm: 0.5 })).toBeUndefined();
	});

	it('refuses a side of zero, below or over 10,000 mm', () => {
		for (const widthMm of [0, -1, 10001])
			expect(dimensionError({ ...none, widthMm })).toMatch(/Width and height/);
		expect(dimensionError({ ...none, heightMm: 0 })).toMatch(/Width and height/);
	});

	it('refuses a thickness of zero or over 100 mm', () => {
		expect(dimensionError({ ...none, thicknessMm: 0 })).toMatch(/Thickness/);
		expect(dimensionError({ ...none, thicknessMm: 101 })).toMatch(/Thickness/);
	});
});
