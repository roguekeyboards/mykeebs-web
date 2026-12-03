import { describe, expect, it } from 'vitest';
import { Visibility } from '@roguekeyboards/mykeebs-api-client';
import { artisanSpecs } from './artisans';

describe('artisanSpecs', () => {
	it('lists colorway, size, profile, row and material in that order, skipping what is unset', () => {
		expect(
			artisanSpecs({
				id: 'a-1',
				maker: 'Jelly Key',
				available: false,
				name: 'Koi',
				colorway: 'Ocean',
				profile: 'SA',
				row: 'R1',
				material: 'Resin',
				visibility: Visibility.Public
			})
		).toEqual(['Ocean', 'SA', 'R1', 'Resin']);
	});
});
