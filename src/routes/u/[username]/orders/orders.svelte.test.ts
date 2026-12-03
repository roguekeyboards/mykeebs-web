import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	artisansApi,
	deskmatsApi,
	ecPartsApi,
	keyboardsApi,
	keycapSetsApi,
	switchesApi
} from '#lib/api/client.js';
import { quarterOptions } from '#lib/estimated-delivery.js';
import { todayDateInput } from '#lib/format.js';
import WithUserContext from '#lib/components/test-support/WithUserContext.svelte';
import OrdersPage from './+page.svelte';
import '../../../layout.css';

vi.mock('#lib/api/client.js', () => ({
	keyboardsApi: { listKeyboards: vi.fn() },
	keycapSetsApi: { listKeycapSets: vi.fn() },
	switchesApi: { listSwitches: vi.fn() },
	ecPartsApi: { listECParts: vi.fn() },
	artisansApi: { listArtisans: vi.fn() },
	deskmatsApi: { listDeskmats: vi.fn() }
}));

const [thisQuarter, nextQuarter] = quarterOptions(todayDateInput());

beforeEach(() => {
	vi.mocked(keyboardsApi.listKeyboards).mockResolvedValue({
		items: [
			{
				id: 'kb-1',
				brand: 'Bowl',
				name: 'Deacon TKL',
				purchase: {
					orderStatus: 'Ordered',
					vendor: 'Bowl',
					price: 600,
					currency: 'USD',
					estimatedDeliveryDate: new Date(nextQuarter.value)
				}
			},
			{
				id: 'kb-2',
				brand: 'KBDFans',
				name: 'Agar',
				purchase: { orderStatus: 'Delivered', price: 125, currency: 'USD' }
			}
		]
	});
	vi.mocked(keycapSetsApi.listKeycapSets).mockResolvedValue({
		items: [
			{
				id: 'set-1',
				brand: 'GMK',
				available: false,
				name: 'Olivia',
				kits: [
					{
						kitId: 'base',
						name: 'Base',
						purchase: {
							orderStatus: 'Shipped',
							price: 140,
							currency: 'USD',
							estimatedDeliveryDate: new Date(thisQuarter.value)
						}
					}
				]
			}
		]
	});
	vi.mocked(switchesApi.listSwitches).mockResolvedValue({
		items: [
			{
				id: 'sw-1',
				brand: 'HMX',
				availableQuantity: 0,
				name: 'Aperol',
				type: 'Linear',
				purchases: [{ orderStatus: 'Ordered', quantity: 90, price: 30, currency: 'USD' }]
			}
		]
	});
	vi.mocked(ecPartsApi.listECParts).mockResolvedValue({ items: [] });
	vi.mocked(artisansApi.listArtisans).mockResolvedValue({
		items: [
			{
				id: 'art-1',
				maker: 'Jelly Key',
				available: false,
				name: 'Koi',
				colorway: 'Ocean',
				purchase: { orderStatus: 'Shipped', price: 90, currency: 'USD' }
			}
		]
	});
	vi.mocked(deskmatsApi.listDeskmats).mockResolvedValue({
		items: [
			{
				id: 'mat-1',
				brand: 'Kono',
				name: 'Botanical Deskpad',
				material: 'Cloth',
				purchase: {
					orderStatus: 'Ordered',
					price: 30,
					currency: 'USD',
					estimatedDeliveryDate: new Date(thisQuarter.value)
				}
			}
		]
	});
});

const section = (title: string) => page.getByRole('region', { name: title });

describe('orders page', () => {
	it('groups everything awaiting delivery by the quarter it is expected', async () => {
		await render(WithUserContext, { component: OrdersPage });

		await expect
			.element(section(thisQuarter.label).getByRole('link', { name: /GMK Olivia/ }))
			.toHaveAttribute('href', '/u/rogue.serenity/keycap-sets?open=set-1');
		await expect.element(section(thisQuarter.label).getByText('this quarter')).toBeInTheDocument();
		await expect
			.element(section(nextQuarter.label).getByRole('link', { name: /Deacon TKL/ }))
			.toHaveAttribute('href', '/u/rogue.serenity/keyboards?open=kb-1');
		await expect
			.element(section('No estimate').getByRole('link', { name: /HMX Aperol/ }))
			.toHaveAttribute('href', '/u/rogue.serenity/switches?open=sw-1');
		await expect
			.element(section(thisQuarter.label).getByRole('link', { name: /Kono Botanical Deskpad/ }))
			.toHaveAttribute('href', '/u/rogue.serenity/deskmats?open=mat-1');
		await expect
			.element(section('No estimate').getByRole('link', { name: /Jelly Key Koi/ }))
			.toHaveAttribute('href', '/u/rogue.serenity/artisans?open=art-1');
		await expect.element(page.getByText('Agar')).not.toBeInTheDocument();
	});

	it('counts and totals the orders', async () => {
		await render(WithUserContext, { component: OrdersPage });

		await expect.element(page.getByText('$890.00')).toBeInTheDocument();
		await expect
			.element(section(nextQuarter.label).getByText('1 order · $600.00'))
			.toBeInTheDocument();
	});

	it('shows nothing to anyone but the owner', async () => {
		await render(WithUserContext, { component: OrdersPage, isOwnProfile: false });

		await expect
			.element(page.getByText('Only the owner can see their orders.'))
			.toBeInTheDocument();
		expect(keyboardsApi.listKeyboards).not.toHaveBeenCalled();
	});

	it('says so when nothing is on order', async () => {
		vi.mocked(keyboardsApi.listKeyboards).mockResolvedValue({ items: [] });
		vi.mocked(keycapSetsApi.listKeycapSets).mockResolvedValue({ items: [] });
		vi.mocked(switchesApi.listSwitches).mockResolvedValue({ items: [] });
		vi.mocked(artisansApi.listArtisans).mockResolvedValue({ items: [] });
		vi.mocked(deskmatsApi.listDeskmats).mockResolvedValue({ items: [] });

		await render(WithUserContext, { component: OrdersPage });

		await expect.element(page.getByText('Nothing on order.')).toBeInTheDocument();
	});

	describe('layout', () => {
		const row = (name: RegExp) => page.getByRole('link', { name });
		const box = (el: Element) => el.getBoundingClientRect();

		beforeEach(() => {
			vi.mocked(keycapSetsApi.listKeycapSets).mockResolvedValue({
				items: [
					{
						id: 'set-2',
						brand: 'GMK',
						available: false,
						name: 'Selene',
						kits: [
							'Base',
							'Spacebars',
							'Extension',
							'Novelties',
							'Alphas',
							'Modifiers',
							'Accents',
							'Numpad'
						].map((name, i) => ({
							kitId: name,
							name,
							purchase: {
								orderStatus: i === 0 ? 'Shipped' : 'Ordered',
								vendor: i === 0 ? 'NovelKeys' : 'Unikeys',
								price: 15432,
								currency: 'MXN',
								orderDate: new Date('2026-09-30'),
								estimatedDeliveryDate: new Date('2027-02-14')
							}
						}))
					}
				]
			});
		});

		afterEach(async () => {
			await page.viewport(414, 896);
		});

		function expectRowFits(link: Element) {
			const fits = box(link);
			for (const cell of link.children) {
				expect(box(cell).left).toBeGreaterThanOrEqual(fits.left);
				expect(box(cell).right).toBeLessThanOrEqual(fits.right + 0.5);
			}
			expect(link.scrollWidth).toBeLessThanOrEqual(link.clientWidth);
			const price = link.querySelector('.area-price')!;
			expect(price.scrollWidth).toBeLessThanOrEqual(price.clientWidth);
		}

		it('keeps every column in one row on a wide screen', async () => {
			await page.viewport(1280, 900);
			await render(WithUserContext, { component: OrdersPage });

			const link = row(/GMK Selene/).element();
			const middles = [...link.children].map((cell) => box(cell).top + box(cell).height / 2);
			expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(2);
			expectRowFits(link);
			const detail = page.getByText(/^Kits: Base, Spacebars/).element();
			expect(detail.scrollWidth).toBeLessThanOrEqual(detail.clientWidth);
		});

		it('stacks a row on a tablet so the name keeps its width and the price stays in view', async () => {
			await page.viewport(820, 1180);
			await render(WithUserContext, { component: OrdersPage });

			const link = row(/GMK Selene/).element();
			expectRowFits(link);
			const name = page.getByText('GMK Selene').element();
			expect(box(name).width).toBeGreaterThan(200);
			const detail = page.getByText(/^Kits: Base, Spacebars/).element();
			expect(box(detail).height).toBeLessThan(2 * parseFloat(getComputedStyle(detail).lineHeight));
			await expect.element(row(/GMK Selene/).getByText('Shipped')).toBeVisible();
		});

		it('keeps a section title on one line on a phone, moving its note below', async () => {
			await page.viewport(320, 640);
			await render(WithUserContext, { component: OrdersPage });

			const title = page.getByRole('heading', { name: 'No estimate' }).element();
			const note = page.getByText('ordered, with no expected date yet').element();
			expect(box(title).height).toBeLessThan(2 * parseFloat(getComputedStyle(title).lineHeight));
			expect(box(note).top).toBeGreaterThanOrEqual(box(title).bottom);
		});

		it('shows only the status icons on a phone, still naming each status', async () => {
			await page.viewport(320, 640);
			await render(WithUserContext, { component: OrdersPage });

			const link = row(/GMK Selene/).element();
			expectRowFits(link);
			for (const status of ['Shipped', 'Ordered']) {
				const label = row(/GMK Selene/)
					.getByText(status, { exact: true })
					.element();
				expect(box(label).width).toBeLessThanOrEqual(1);
			}
			const statuses = link.querySelector('.area-status')!;
			for (const badge of statuses.children) {
				expect(box(badge).right).toBeLessThanOrEqual(
					box(link.querySelector('.area-ordered')!).left
				);
			}
			await expect.element(row(/Shipped.*Ordered/)).toBeInTheDocument();
		});
	});
});
