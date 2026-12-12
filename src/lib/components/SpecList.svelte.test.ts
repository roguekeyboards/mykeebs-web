import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import SpecList from './SpecList.svelte';

describe('SpecList.svelte', () => {
	it('lists the rows that have a value under its title', async () => {
		await render(SpecList, {
			title: 'Feel',
			rows: [
				['Actuation force', '45g'],
				['Pins', 0],
				['Spring material', undefined],
				['Stem', ''],
				['Total travel', null]
			]
		});

		await expect.element(page.getByRole('heading', { name: 'Feel' })).toBeInTheDocument();
		const terms = [...document.querySelectorAll('dt')].map((term) => term.textContent);
		expect(terms).toEqual(['Actuation force', 'Pins']);
		await expect.element(page.getByText('0', { exact: true })).toBeInTheDocument();
	});

	it('renders nothing, title included, when no row has a value', async () => {
		await render(SpecList, { title: 'Mods', rows: [['Film', undefined]] });

		await expect.element(page.getByRole('heading', { name: 'Mods' })).not.toBeInTheDocument();
		expect(document.querySelector('dl')).toBeNull();
	});
});
