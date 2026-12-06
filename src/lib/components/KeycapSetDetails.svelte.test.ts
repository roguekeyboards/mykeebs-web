import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, type Artisan, type KeycapSet } from '@roguekeyboards/mykeebs-api-client';
import KeycapSetDetails from './KeycapSetDetails.svelte';

const BROKEN = 'data:image/png;base64,bm90IGFuIGltYWdl';
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

function set(overrides: Partial<KeycapSet> = {}): KeycapSet {
	return {
		id: 's',
		brand: 'GMK',
		name: 'Olivia',
		primaryKitId: 'base',
		kits: [{ kitId: 'base', name: 'Base' }],
		totalCost: 51,
		currency: 'USD',
		...overrides,
		available: overrides.available ?? false
	};
}

function props(overrides: Partial<KeycapSet> = {}, showPrice = true) {
	return {
		set: set(overrides),
		failedImages: new Set<string>(),
		onImageError: vi.fn(),
		onKitClick: vi.fn(),
		username: 'rogue.serenity',
		showPrice
	};
}

describe('KeycapSetDetails.svelte', () => {
	it('lists the profile, material and legend method together', async () => {
		await render(
			KeycapSetDetails,
			props({ profile: 'Cherry', material: 'PBT', legendMethod: 'Dye-Sublimation' })
		);

		await expect.element(page.getByText('Cherry · PBT · Dye-Sublimation')).toBeInTheDocument();
	});

	it('says blank legends rather than a bare Blank', async () => {
		await render(KeycapSetDetails, props({ legendMethod: 'Blank' }));

		await expect.element(page.getByText('Blank legends', { exact: true })).toBeInTheDocument();
	});

	it("shows the set's total cost", async () => {
		await render(KeycapSetDetails, props());

		await expect.element(page.getByText('Total cost')).toBeInTheDocument();
		await expect.element(page.getByText('$51.00')).toBeInTheDocument();
	});

	it('labels the total with the currency mykeebs-api returns', async () => {
		await render(KeycapSetDetails, props({ totalCost: 40, currency: 'EUR' }));

		await expect.element(page.getByText('€40.00')).toBeInTheDocument();
	});

	it('hides the total when prices are hidden from this viewer', async () => {
		await render(KeycapSetDetails, props({}, false));

		await expect.element(page.getByText('Total cost')).not.toBeInTheDocument();
	});

	it('hides the total when no kit has a price', async () => {
		await render(KeycapSetDetails, props({ totalCost: undefined, currency: undefined }));

		await expect.element(page.getByText('Total cost')).not.toBeInTheDocument();
	});

	it("reports a kit image that fails to load with that image's URL", async () => {
		const p = props({ kits: [{ kitId: 'base', name: 'Base', image: { url: BROKEN } }] });
		await render(KeycapSetDetails, p);

		await vi.waitFor(() => expect(p.onImageError).toHaveBeenCalledWith(BROKEN));
	});

	it('names a kit tile once, treating its photo as decoration', async () => {
		await render(
			KeycapSetDetails,
			props({ kits: [{ kitId: 'base', name: 'Base', image: { url: PIXEL } }] })
		);

		const tile = page.getByRole('button', { name: /Base/ });
		await expect.element(tile).toBeInTheDocument();
		expect(tile.element().querySelector('img')?.getAttribute('alt')).toBe('');
		expect(tile.element().textContent?.match(/Base/g)).toHaveLength(1);
		await expect.element(page.getByRole('img', { name: 'Base' })).not.toBeInTheDocument();
	});
});

describe('KeycapSetDetails.svelte image moderation', () => {
	it('shows a rejected kit image by its reason and a pending one as a placeholder', async () => {
		await render(
			KeycapSetDetails,
			props({
				kits: [
					{
						kitId: 'base',
						name: 'Base',
						image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
					},
					{ kitId: 'nov', name: 'Novelties', image: { url: PIXEL, status: ImageStatus.Pending } }
				]
			})
		);

		await expect
			.element(page.getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
			.toBeInTheDocument();
		const pending = page.getByRole('button', { name: /Novelties/ });
		await expect.element(pending.getByRole('img', { name: 'Photo pending review' })).toBeVisible();
		expect(pending.element().querySelector(`img[src="${PIXEL}"]`)).toBeNull();
	});

	describe('artisans', () => {
		const koi: Artisan = {
			id: 'art 1',
			maker: 'Jelly Key',
			available: false,
			name: 'Koi',
			colorway: 'Ocean',
			image: { url: PIXEL }
		};

		it('lists each artisan with its maker and colorway, linking to it', async () => {
			await render(KeycapSetDetails, { ...props(), artisans: [koi] });

			const link = page.getByRole('link', { name: /Koi/ });
			await expect.element(link).toHaveAttribute('href', '/u/rogue.serenity/artisans?open=art%201');
			await expect.element(link).toMatchTextContent('Jelly Key · Ocean');
		});

		it('hides the section from visitors when the set has none', async () => {
			await render(KeycapSetDetails, { ...props(), artisans: [] });

			await expect.element(page.getByText('Kits')).toBeInTheDocument();
			await expect.element(page.getByText('Artisans')).not.toBeInTheDocument();
		});

		it('shows the owner an empty section with a way to add one', async () => {
			const onAddArtisan = vi.fn();
			await render(KeycapSetDetails, { ...props(), artisans: [], onAddArtisan });

			await expect.element(page.getByText('No artisans recorded for this set.')).toBeVisible();
			await page.getByRole('button', { name: '+ Add artisan' }).click();
			expect(onAddArtisan).toHaveBeenCalledOnce();
		});

		it('tells the owner, and only the owner, when the artisans could not be loaded', async () => {
			const { rerender } = await render(KeycapSetDetails, { ...props(), artisansFailed: true });

			await expect.element(page.getByText('Kits')).toBeInTheDocument();
			await expect.element(page.getByText('Artisans')).not.toBeInTheDocument();

			await rerender({ onAddArtisan: vi.fn() });
			await expect
				.element(page.getByRole('alert').filter({ hasText: "Could not load this set's artisans." }))
				.toBeInTheDocument();
		});

		it("leaves out an artisan's photo that is pending review", async () => {
			await render(KeycapSetDetails, {
				...props(),
				artisans: [{ ...koi, image: { url: PIXEL, status: ImageStatus.Pending } }]
			});

			const link = page.getByRole('link', { name: /Koi/ });
			await expect.element(link).toBeVisible();
			expect(link.element().querySelector('img')).toBeNull();
		});
	});
});
