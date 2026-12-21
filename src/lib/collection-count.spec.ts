import { describe, expect, it } from 'vitest';
import { countSuffix } from './collection-count';

const keyboards = { one: 'keyboard', other: 'keyboards' };

describe('countSuffix', () => {
	it('names the items when nothing filters them', () => {
		expect(countSuffix(12, false, keyboards)).toBe('keyboards');
		expect(countSuffix(1, false, keyboards)).toBe('keyboard');
	});

	it('gives the whole collection once something filters it', () => {
		expect(countSuffix(12, true, keyboards)).toBe('of 12 keyboards');
		expect(countSuffix(1, true, keyboards)).toBe('of 1 keyboard');
	});
});
