import { describe, expect, it } from 'vitest';
import { trackDirty } from './dirty.js';

describe('trackDirty', () => {
	it('is clean until a value changes, and clean again once it changes back', () => {
		const state = { name: 'Olivia', tags: ['a'] };
		const changed = trackDirty(() => [state.name, state.tags]);
		expect(changed()).toBe(false);
		state.name = 'Botanical';
		expect(changed()).toBe(true);
		state.name = 'Olivia';
		expect(changed()).toBe(false);
		state.tags = ['a', 'b'];
		expect(changed()).toBe(true);
	});

	it('treats a cleared number input (null) as the empty value it started from', () => {
		const state: { price: number | null | undefined } = { price: undefined };
		const changed = trackDirty(() => ({ price: state.price }));
		state.price = null;
		expect(changed()).toBe(false);
		state.price = 0;
		expect(changed()).toBe(true);
	});
});
