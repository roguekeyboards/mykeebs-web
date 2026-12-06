import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, Visibility, type Deskmat } from '@roguekeyboards/mykeebs-api-client';
import DeskmatDetails from './DeskmatDetails.svelte';

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

const olivia: Deskmat = {
	id: 'd-1',
	brand: 'GMK',
	name: 'Olivia Deskpad',
	widthMm: 900,
	heightMm: 400,
	thicknessMm: 4,
	material: 'Cloth',
	stitchedEdges: false,
	keycapSet: { id: 'set 1', brand: 'GMK', name: 'Olivia', profile: 'Cherry' },
	purchase: { vendor: 'NovelKeys', price: 30, currency: 'USD', orderStatus: 'Delivered' },
	visibility: Visibility.Public
};

async function renderDetails(deskmat: Deskmat, onImageClick = vi.fn()) {
	await render(DeskmatDetails, {
		deskmat,
		username: 'rogue.serenity',
		onImageClick,
		showPrice: true
	});
	return onImageClick;
}

const spec = (term: string) => page.getByRole('term').filter({ hasText: term });

function specRows(): string[][] {
	const specs = document.querySelector('dl')!;
	return [...specs.querySelectorAll('.spec-row')].map((row) =>
		[...row.children].map((cell) => cell.textContent!.trim())
	);
}

describe('DeskmatDetails.svelte', () => {
	it('shows its size, thickness, material and stitching', async () => {
		await renderDetails(olivia);

		await expect.element(spec('Size')).toBeInTheDocument();
		expect(specRows()).toEqual([
			['Size', '900 × 400mm'],
			['Thickness', '4mm thick'],
			['Material', 'Cloth'],
			['Stitched edges', 'No']
		]);
		await expect.element(page.getByText('NovelKeys')).toBeInTheDocument();
		await expect.element(page.getByText('$30.00')).toBeInTheDocument();
	});

	it('links to the keycap set it matches', async () => {
		await renderDetails(olivia);

		await expect
			.element(page.getByRole('link', { name: 'GMK Olivia' }))
			.toHaveAttribute('href', '/u/rogue.serenity/keycap-sets?open=set%201');
	});

	it('leaves out what was never set', async () => {
		await renderDetails({
			id: 'd-2',
			brand: 'Kono',
			name: 'Plain',
			visibility: Visibility.Private
		});

		await expect.element(page.getByRole('heading', { name: 'Plain' })).toBeInTheDocument();
		await expect.element(page.getByRole('link')).not.toBeInTheDocument();
		await expect.element(page.getByText('Specs')).not.toBeInTheDocument();
		await expect.element(page.getByText('Purchase')).not.toBeInTheDocument();
	});

	it('opens a photo at its place among the viewable ones', async () => {
		const onImageClick = await renderDetails({
			...olivia,
			images: [
				{ imageId: 'gone', status: ImageStatus.Rejected },
				{ imageId: 'a', url: `${PIXEL}#a`, status: ImageStatus.Approved },
				{ imageId: 'b', url: `${PIXEL}#b`, status: ImageStatus.Pending },
				{ imageId: 'c', url: `${PIXEL}#c`, status: ImageStatus.Approved }
			]
		});

		await expect.element(page.getByRole('img', { name: 'Photo pending review' })).toBeVisible();
		await page.getByRole('button', { name: 'View full size image' }).nth(1).click();

		expect(onImageClick).toHaveBeenCalledWith(1);
	});
});
