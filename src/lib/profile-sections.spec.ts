import { describe, expect, it } from 'vitest';
import { profileSections } from './profile-sections.js';

describe('profileSections', () => {
	it('includes Orders only on your own profile', () => {
		expect(profileSections(true).map((s) => s.label)).toContain('Orders');
		expect(profileSections(false).map((s) => s.label)).not.toContain('Orders');
	});

	it('starts with the overview and lists every collection', () => {
		expect(profileSections(false).map((s) => s.label)).toEqual([
			'Overview',
			'Keyboards',
			'Switches',
			'EC Parts',
			'Keycap Sets',
			'Artisans',
			'Deskmats',
			'Builds'
		]);
	});
});
