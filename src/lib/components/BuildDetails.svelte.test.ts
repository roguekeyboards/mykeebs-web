import { PIXEL } from '#lib/test-support/fixtures.js';
import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, type Build } from '@roguekeyboards/mykeebs-api-client';
import BuildDetails from './BuildDetails.svelte';

const build: Build = {
	id: 'b',
	keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' },
	buildType: 'MX',
	switches: [
		{
			_switch: { id: 'sw', brand: 'HMX', name: 'Aperol', type: 'Linear', modded: false },
			count: 70
		}
	],
	keycapSets: [
		{
			id: 'set-w',
			brand: 'GMK',
			name: 'WoB',
			kits: [{ kitId: 'base', name: 'Base' }]
		},
		{
			id: 'set-o',
			brand: 'GMK',
			name: 'Olivia',
			kits: [
				{ kitId: 'base', name: 'Base' },
				{ kitId: 'novelties', name: 'Novelties' }
			]
		}
	]
};

async function renderDetails() {
	const props = {
		build,
		onKeyboardClick: vi.fn(),
		onSwitchClick: vi.fn(),
		onECPartClick: vi.fn(),
		onKeycapKitClick: vi.fn(),
		onArtisanClick: vi.fn(),
		onImageClick: vi.fn(),
		showPrice: true
	};
	await render(BuildDetails, props);
	return props;
}

describe('BuildDetails.svelte', () => {
	it('marks a modded switch, and only that one', async () => {
		const stock = build.switches![0];
		await render(BuildDetails, {
			build: {
				...build,
				switches: [stock, { _switch: { ...stock._switch, id: 'sw-m', modded: true }, count: 10 }]
			},
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick: vi.fn(),
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect
			.element(page.getByRole('button', { name: '10x Aperol (HMX) Modded' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: '70x Aperol (HMX)', exact: true }))
			.toBeInTheDocument();
	});

	it("lists each set's kits, with sets in name order", async () => {
		await renderDetails();

		const kits = page.getByRole('listitem').filter({ hasText: '—' });
		await expect.element(kits.nth(0)).toHaveTextContent('Olivia — Base');
		await expect.element(kits.nth(1)).toHaveTextContent('Olivia — Novelties');
		await expect.element(kits.nth(2)).toHaveTextContent('WoB — Base');
	});

	it('lists artisans by name and opens one by id', async () => {
		const props = {
			build: {
				...build,
				artisans: [
					{ id: 'a-2', maker: 'Jelly Key', name: 'Zen Pond', imageUrl: 'https://img/zen.webp' },
					{ id: 'a-1', maker: 'Alpha Keycaps', name: 'Koi', colorway: 'Kohaku' }
				]
			},
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick: vi.fn(),
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick: vi.fn(),
			showPrice: true
		};
		await render(BuildDetails, props);

		await expect.element(page.getByRole('heading', { name: 'Artisans' })).toBeInTheDocument();
		const artisans = page.getByRole('listitem').filter({ hasText: /Alpha Keycaps|Jelly Key/ });
		await expect.element(artisans.nth(0)).toHaveTextContent('Koi · Kohaku (Alpha Keycaps)');
		await expect.element(artisans.nth(1)).toHaveTextContent('Zen Pond (Jelly Key)');
		await expect
			.element(page.getByRole('img', { name: 'Zen Pond' }))
			.toHaveAttribute('src', 'https://img/zen.webp');

		await page.getByRole('button', { name: /Zen Pond/ }).click();
		expect(props.onArtisanClick).toHaveBeenCalledWith('a-2');
	});

	it('has no Artisans section without artisans', async () => {
		await renderDetails();

		await expect.element(page.getByRole('heading', { name: 'Artisans' })).not.toBeInTheDocument();
	});

	it('opens a kit by its set and kit id', async () => {
		const { onKeycapKitClick } = await renderDetails();

		await page.getByRole('button', { name: 'Olivia — Novelties' }).click();

		expect(onKeycapKitClick).toHaveBeenCalledWith('set-o', 'novelties');
	});

	it('opens the keyboard and switches by id', async () => {
		const { onKeyboardClick, onSwitchClick } = await renderDetails();

		await page.getByRole('button', { name: 'Manta', exact: false }).click();
		await page.getByRole('button', { name: '70x Aperol (HMX)' }).click();

		expect(onKeyboardClick).toHaveBeenCalledWith('kb');
		expect(onSwitchClick).toHaveBeenCalledWith('sw');
	});

	it('describes the plate and PCB the build uses', async () => {
		await render(BuildDetails, {
			build: {
				...build,
				plate: { id: 'p', material: 'POM', color: 'Black', thickness: 1.5 },
				pcb: { id: 'c', assembly: 'Hotswap', firmware: 'VIA', connectivity: 'Wired' }
			},
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick: vi.fn(),
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByText('POM · Black · 1.5mm')).toBeInTheDocument();
		await expect.element(page.getByText('Hotswap · VIA · Wired')).toBeInTheDocument();
	});
});

describe('BuildDetails.svelte image moderation', () => {
	it('shows rejected and pending images as placeholders and opens the gallery among the viewable ones', async () => {
		const onImageClick = vi.fn();
		await render(BuildDetails, {
			build: {
				...build,
				images: [
					{ imageId: 'rejected', status: ImageStatus.Rejected, rejectionReason: 'Explicit' },
					{ imageId: 'pending', url: `${PIXEL}#p`, status: ImageStatus.Pending },
					{ imageId: 'approved', url: `${PIXEL}#a`, status: ImageStatus.Approved }
				]
			},
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick: vi.fn(),
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick,
			showPrice: true
		});

		await expect
			.element(page.getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('img', { name: 'Photo pending review' }))
			.toBeInTheDocument();
		await page.getByRole('button', { name: 'View full size image' }).click();
		expect(onImageClick).toHaveBeenCalledWith(0);
	});
});

describe('BuildDetails.svelte expired photos', () => {
	it('hides a photo that fails to load and reports it', async () => {
		const onImageError = vi.fn();
		await render(BuildDetails, {
			build: {
				...build,
				images: [{ imageId: 'i1', url: 'data:image/png;base64,bm90IGFuIGltYWdl' }]
			},
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick: vi.fn(),
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick: vi.fn(),
			onImageError,
			showPrice: true
		});

		await vi.waitFor(() => expect(onImageError).toHaveBeenCalledOnce());
		await expect
			.element(page.getByRole('button', { name: 'View full size image' }))
			.not.toBeInTheDocument();
	});
});

describe('BuildDetails.svelte EC builds', () => {
	it('names the build type and opens an EC part by id', async () => {
		const onECPartClick = vi.fn();
		await render(BuildDetails, {
			build: {
				...build,
				buildType: 'EC',
				switches: undefined,
				ecParts: [
					{
						ecPart: { id: 'ec-1', brand: 'Deskeys', name: 'Silicone domes', partType: 'domes' },
						count: 68
					}
				]
			},
			onKeyboardClick: vi.fn(),
			onSwitchClick: vi.fn(),
			onECPartClick,
			onKeycapKitClick: vi.fn(),
			onArtisanClick: vi.fn(),
			onImageClick: vi.fn(),
			showPrice: true
		});

		await expect.element(page.getByText('Switches')).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('term').filter({ hasText: 'Build type' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('definition').filter({ hasText: 'EC' }))
			.toBeInTheDocument();
		await page.getByRole('button', { name: '68x Silicone domes (Deskeys)' }).click();

		expect(onECPartClick).toHaveBeenCalledWith('ec-1');
	});
});
