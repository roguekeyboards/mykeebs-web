import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, Visibility, type Artisan } from '@roguekeyboards/mykeebs-api-client';
import ArtisanDetails from './ArtisanDetails.svelte';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

const koi: Artisan = {
	id: 'a-1',
	maker: 'Jelly Key',
	available: false,
	name: 'Koi',
	colorway: 'Ocean',
	size: '1U',
	profile: 'SA',
	row: 'R1',
	material: 'Resin',
	keycapSet: { id: 'set 1', brand: 'GMK', name: 'Olivia' },
	purchase: { vendor: 'Jelly Key', price: 90, currency: 'USD', orderStatus: 'Delivered' },
	visibility: Visibility.Public,
	image: { url: PIXEL }
};

async function renderDetails(artisan: Artisan, onImageClick = vi.fn()) {
	await render(ArtisanDetails, {
		artisan,
		username: 'rogue.serenity',
		onImageClick,
		showPrice: true
	});
	return onImageClick;
}

function specRows(): string[][] {
	const specs = document.querySelector('dl')!;
	return [...specs.querySelectorAll('.spec-row')].map((row) =>
		[...row.children].map((cell) => cell.textContent!.trim())
	);
}

describe('ArtisanDetails.svelte', () => {
	it('shows its maker, specs and purchase', async () => {
		await renderDetails(koi);

		await expect.element(page.getByRole('heading', { name: 'Koi' })).toBeInTheDocument();
		await expect.element(page.getByText('Jelly Key').first()).toBeInTheDocument();
		expect(specRows()).toEqual([
			['Colorway', 'Ocean'],
			['Size', '1U'],
			['Profile', 'SA'],
			['Row', 'R1'],
			['Material', 'Resin']
		]);
		await expect.element(page.getByText('$90.00')).toBeInTheDocument();
	});

	it('links to the keycap set it goes with', async () => {
		await renderDetails(koi);

		await expect
			.element(page.getByRole('link', { name: 'GMK Olivia' }))
			.toHaveAttribute('href', '/u/rogue.serenity/keycap-sets?open=set%201');
	});

	it('leaves out what was never set', async () => {
		await renderDetails({ id: 'a-2', maker: 'Alpha', available: false, name: 'Ghost' });

		await expect.element(page.getByRole('heading', { name: 'Ghost' })).toBeInTheDocument();
		await expect.element(page.getByRole('link')).not.toBeInTheDocument();
		await expect.element(page.getByRole('button')).not.toBeInTheDocument();
		await expect.element(page.getByText('Specs')).not.toBeInTheDocument();
		await expect.element(page.getByText('Purchase')).not.toBeInTheDocument();
	});

	it('opens its photo full size', async () => {
		const onImageClick = await renderDetails({
			...koi,
			image: { url: PIXEL, status: ImageStatus.Approved }
		});

		await page.getByRole('button', { name: 'View full size image' }).click();

		expect(onImageClick).toHaveBeenCalledOnce();
	});

	it('shows a pending photo as a placeholder, since its url is not readable yet', async () => {
		await renderDetails({ ...koi, image: { url: PIXEL, status: ImageStatus.Pending } });

		await expect.element(page.getByRole('img', { name: 'Photo pending review' })).toBeVisible();
		await expect.element(page.getByRole('img', { name: koi.name })).not.toBeInTheDocument();
		await expect.element(page.getByRole('button')).not.toBeInTheDocument();
	});

	it('shows a rejected photo by its reason', async () => {
		await renderDetails({
			...koi,
			image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
		});

		await expect
			.element(page.getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
			.toBeInTheDocument();
	});
});
