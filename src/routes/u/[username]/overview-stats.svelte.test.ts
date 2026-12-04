import { page } from 'vitest/browser';
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import WithUserContext from '#lib/components/test-support/WithUserContext.svelte';
import { page as fakePage } from '#lib/components/test-support/fake-page.svelte.js';
import OverviewPage from './+page.svelte';
import '../../layout.css';

vi.mock('$app/state', () => import('#lib/components/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => ({ replaceState: vi.fn() }));

vi.mock('#lib/api/client.js', () => {
	const empty = async () => ({ items: [] });
	return {
		keyboardsApi: { listKeyboards: empty },
		switchesApi: {
			listSwitches: async () => ({
				items: [
					{
						id: 's',
						brand: 'HMX',
						name: 'Aperol',
						type: 'Linear',
						totalCost: 40,
						currency: 'USD'
					}
				]
			})
		},
		ecPartsApi: {
			listECParts: async () => ({
				items: [
					{
						id: 'e1',
						brand: 'Deskeys',
						name: 'Domes',
						partType: 'domes',
						orderStatus: 'Delivered',
						totalCost: 60,
						currency: 'USD'
					},
					{ id: 'e2', brand: 'Keebwerk', name: 'Sliders', partType: 'sliders' }
				]
			})
		},
		keycapSetsApi: { listKeycapSets: empty },
		artisansApi: {
			listArtisans: async () => ({
				items: [
					{
						id: 'a',
						maker: 'Jelly Key',
						name: 'Koi',
						purchase: { orderStatus: 'Ordered', price: 90, currency: 'USD' }
					}
				]
			})
		},
		deskmatsApi: {
			listDeskmats: async () => ({
				items: [
					{
						id: 'd',
						brand: 'GMK',
						name: 'Olivia',
						purchase: { orderStatus: 'Delivered', price: 25, currency: 'USD' }
					}
				]
			})
		},
		buildsApi: { listBuilds: empty }
	};
});

it('counts EC parts in their own tile and in the total spent', async () => {
	await render(WithUserContext, { component: OverviewPage });

	const tile = page.getByRole('link', { name: /EC Parts/ });
	await expect.element(tile).toHaveAttribute('href', '/u/rogue.serenity/ec-parts');
	await expect.element(tile).toMatchTextContent(/EC Parts\s*2\s*\$60\.00/);
	await expect.element(page.getByText(/^Total spent:/)).toMatchTextContent('$215.00');
});

it('counts deskmats in their own tile, priced from their purchase', async () => {
	await render(WithUserContext, { component: OverviewPage });

	const tile = page.getByRole('link', { name: /Deskmats/ });
	await expect.element(tile).toHaveAttribute('href', '/u/rogue.serenity/deskmats');
	await expect.element(tile).toMatchTextContent(/Deskmats\s*1\s*\$25\.00/);
});

it('counts artisans in their own tile, priced from their purchase', async () => {
	await render(WithUserContext, { component: OverviewPage });

	const tile = page.getByRole('link', { name: /Artisans/ });
	await expect.element(tile).toHaveAttribute('href', '/u/rogue.serenity/artisans');
	await expect.element(tile).toMatchTextContent(/Artisans\s*1\s*\$90\.00/);
});

it('restores the status filter from the address', async () => {
	fakePage.url = new URL('http://localhost/u/rogue.serenity?status=delivered');
	await render(WithUserContext, { component: OverviewPage });

	await expect
		.element(page.getByRole('button', { name: 'Delivered' }))
		.toHaveAttribute('aria-pressed', 'true');
	await expect
		.element(page.getByRole('link', { name: /EC Parts/ }))
		.toMatchTextContent(/EC Parts\s*1\s/);
});

it('lays the tiles out three to a row, with builds on a row of its own', async () => {
	await page.viewport(1280, 800);
	await render(WithUserContext, { component: OverviewPage });

	await expect.element(page.getByRole('link', { name: /Builds/ })).toBeInTheDocument();
	const box = (name: string) =>
		page
			.getByRole('link', { name: new RegExp(name) })
			.element()
			.getBoundingClientRect();
	expect(box('Keycap Sets').top).toBe(box('Deskmats').top);
	expect(box('Keycap Sets').top).toBeGreaterThan(box('EC Parts').top);
	expect(box('Builds').top).toBeGreaterThan(box('Deskmats').top);
	expect(box('Builds').width).toBe(box('Builds').right - box('Keyboards').left);
	expect(box('Builds').right).toBe(box('Deskmats').right);
});

it('keeps the tiles as wide as the status filter', async () => {
	await page.viewport(1280, 800);
	await render(WithUserContext, { component: OverviewPage });

	await expect.element(page.getByRole('link', { name: /Builds/ })).toBeInTheDocument();
	const filter = page.getByRole('group', { name: 'Filter by order status' }).element();
	const builds = page
		.getByRole('link', { name: /Builds/ })
		.element()
		.getBoundingClientRect();
	expect(builds.left).toBe(filter.getBoundingClientRect().left);
	expect(builds.right).toBe(filter.getBoundingClientRect().right);
});

it('centres the text in each tile', async () => {
	await render(WithUserContext, { component: OverviewPage });

	const tile = page.getByRole('link', { name: /Builds/ });
	await expect.element(tile).toBeInTheDocument();
	const label = tile.getByText('Builds').element() as HTMLElement;
	const range = document.createRange();
	range.selectNodeContents(label);
	const text = range.getBoundingClientRect();
	const box = tile.element().getBoundingClientRect();
	expect(Math.abs(text.left + text.width / 2 - (box.left + box.width / 2))).toBeLessThan(1);
});
