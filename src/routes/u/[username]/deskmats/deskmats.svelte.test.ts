import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	ResponseError,
	Visibility,
	type Deskmat,
	type GalleryImage
} from '@roguekeyboards/mykeebs-api-client';
import { deskmatsApi } from '#lib/api/client.js';
import WithUserContext from '#lib/test-support/WithUserContext.svelte';
import { goTo } from '#lib/test-support/fake-page.svelte.js';
import DeskmatsPage from './+page.svelte';
import { activePolls, resetPolls, runPollChecks } from '#lib/test-support/fake-moderation-poll.js';
import { ORDER_NOT_SAVED } from '#lib/image-order.js';
import { conflict } from '#lib/test-support/api-errors.js';
import { PIXEL, png } from '#lib/test-support/fixtures.js';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/test-support/fake-navigation.js'));
vi.mock('#lib/moderation-poll.js', () => import('#lib/test-support/fake-moderation-poll.js'));
vi.mock('#lib/image-resize.js', () => import('#lib/test-support/fake-image-resize.js'));

vi.mock('#lib/api/client.js', () => ({
	deskmatsApi: {
		listDeskmats: vi.fn(),
		getDeskmat: vi.fn(),
		createDeskmat: vi.fn(),
		updateDeskmat: vi.fn(),
		deleteDeskmat: vi.fn(),
		createDeskmatImage: vi.fn(),
		deleteDeskmatImage: vi.fn(),
		reorderDeskmatImages: vi.fn()
	},
	keycapSetsApi: { listKeycapSets: vi.fn(async () => ({ items: [] })) },
	lookupsApi: { getLookup: vi.fn(async () => ({ values: [] })) }
}));

const api = vi.mocked(deskmatsApi);

const olivia: Deskmat = {
	id: 'mat-1',
	brand: 'GMK',
	name: 'Olivia',
	widthMm: 900,
	heightMm: 400,
	material: 'Cloth',
	keycapSet: { id: 'set-1', brand: 'GMK', name: 'Olivia' },
	purchase: { price: 30, currency: 'USD', orderStatus: 'Delivered' },
	visibility: Visibility.Public,
	images: [
		{ imageId: 'img-1', url: `${PIXEL}#1` },
		{ imageId: 'img-2', url: `${PIXEL}#2` }
	]
};

async function renderPage(isOwnProfile = true) {
	await render(WithUserContext, { component: DeskmatsPage, isOwnProfile });
}

const dialog = () => page.getByRole('dialog').last();
const fileInput = () => page.elementLocator(document.querySelector('input[type="file"]')!);
async function openOlivia() {
	await page.getByRole('button', { name: /Olivia/ }).click();
	await expect.element(page.getByRole('dialog', { name: 'Olivia' })).toBeInTheDocument();
}

async function fillNewDeskmat() {
	await page.getByRole('button', { name: 'Add deskmat' }).click();
	await dialog().getByLabelText('Brand', { exact: false }).fill('Kono');
	await dialog().getByLabelText('Name', { exact: false }).fill('Plain');
}

beforeEach(() => {
	vi.clearAllMocks();
	goTo('http://localhost/u/rogue.serenity/deskmats');
	api.listDeskmats.mockResolvedValue({ items: [olivia] });
	api.getDeskmat.mockResolvedValue(olivia);
});

afterEach(() => {
	resetPolls();
	vi.unstubAllGlobals();
});

describe('deskmats page', () => {
	it('lists the deskmats with their specs and price, and lets the owner add one', async () => {
		await renderPage();

		const card = page.getByRole('button', { name: /Olivia/ });
		await expect.element(card).toMatchTextContent('900 × 400mm · Cloth');
		await expect.element(card).toMatchTextContent('$30.00');
		await expect.element(page.getByRole('button', { name: 'Add deskmat' })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Price' })).toBeInTheDocument();
	});

	it('hides adding, editing, deleting, and private sorts from visitors', async () => {
		await renderPage(false);
		await openOlivia();

		await expect.element(page.getByRole('button', { name: 'Add deskmat' })).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Visibility' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Price' })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Order date' })).toBeInTheDocument();
	});

	it('links the open deskmat to its keycap set', async () => {
		await renderPage();
		await openOlivia();

		await expect
			.element(dialog().getByRole('link', { name: 'GMK Olivia' }))
			.toHaveAttribute('href', '/u/rogue.serenity/keycap-sets?open=set-1');
	});

	it('finds a deskmat by the keycap set it matches', async () => {
		api.listDeskmats.mockResolvedValue({
			items: [olivia, { id: 'mat-2', brand: 'Kono', name: 'Plain', visibility: Visibility.Public }]
		});
		goTo('http://localhost/u/rogue.serenity/deskmats?f=keycaps:olivia');
		await renderPage();

		await expect.element(page.getByRole('button', { name: /^Olivia/ })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Plain/ })).not.toBeInTheDocument();
	});

	it("steps through a deskmat's photos full size", async () => {
		await renderPage();
		await openOlivia();
		const shown = () => document.querySelector('img.select-none')?.getAttribute('src');

		await dialog()
			.getByRole('button', { name: 'View full size image', exact: false })
			.nth(1)
			.click();
		await vi.waitFor(() => expect(shown()).toBe(`${PIXEL}#2`));
		await page.getByRole('button', { name: 'Next photo' }).click();
		await vi.waitFor(() => expect(shown()).toBe(`${PIXEL}#1`));
	});

	it('re-fetches a deskmat with a pending photo when it is opened', async () => {
		api.listDeskmats.mockResolvedValue({
			items: [
				{
					...olivia,
					images: [{ imageId: 'img-1', url: `${PIXEL}#1`, status: ImageStatus.Pending }]
				}
			]
		});
		api.getDeskmat.mockResolvedValue({
			...olivia,
			images: [{ imageId: 'img-1', status: ImageStatus.Rejected, rejectionReason: 'Explicit' }]
		});
		await renderPage();
		await openOlivia();

		await expect
			.element(dialog().getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
			.toBeInTheDocument();
		expect(api.getDeskmat).toHaveBeenCalledTimes(1);
	});

	describe('adding a deskmat', () => {
		it('creates it, uploads the staged photos as WebP in order, and closes', async () => {
			const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			api.createDeskmat.mockResolvedValue({ id: 'mat-2', brand: 'Kono', name: 'Plain' });
			api.createDeskmatImage
				.mockResolvedValueOnce({ uploadUrl: 'https://bucket.example/a' } as never)
				.mockResolvedValueOnce({ uploadUrl: 'https://bucket.example/b' } as never);
			await renderPage();

			await fillNewDeskmat();
			await userEvent.upload(fileInput(), [png('a.png'), png('b.png')]);
			await dialog().getByRole('button', { name: 'Add deskmat' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.createDeskmat).toHaveBeenCalledWith({
				userId: 'user-1',
				deskmatInput: expect.objectContaining({ brand: 'Kono', name: 'Plain' })
			});
			expect(api.createDeskmatImage).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: 'user-1',
					deskmatId: 'mat-2',
					imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
				})
			);
			expect(fetchMock.mock.calls.map(([url, init]) => [url, (init?.body as File).name])).toEqual([
				['https://bucket.example/a', 'a.webp'],
				['https://bucket.example/b', 'b.webp']
			]);
			expect(api.listDeskmats).toHaveBeenCalledTimes(2);
		});

		it('uploads staged photos in the order they were moved to', async () => {
			const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			api.createDeskmat.mockResolvedValue({ id: 'mat-2', brand: 'Kono', name: 'Plain' });
			api.createDeskmatImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/a' } as never);
			await renderPage();

			await fillNewDeskmat();
			await userEvent.upload(fileInput(), [png('a.png'), png('b.png')]);
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await dialog().getByRole('button', { name: 'Add deskmat' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(fetchMock.mock.calls.map(([, init]) => (init?.body as File).name)).toEqual([
				'b.webp',
				'a.webp'
			]);
			expect(api.reorderDeskmatImages).not.toHaveBeenCalled();
		});

		it('opens the new deskmat for editing when a photo upload fails', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 403 }))
			);
			api.createDeskmat.mockResolvedValue({ id: 'mat-2', brand: 'Kono', name: 'Plain' });
			api.getDeskmat.mockResolvedValue({ id: 'mat-2', brand: 'Kono', name: 'Plain' });
			api.createDeskmatImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/a' } as never);
			await renderPage();

			await fillNewDeskmat();
			await userEvent.upload(fileInput(), png('a.png'));
			await dialog().getByRole('button', { name: 'Add deskmat' }).click();

			await expect
				.element(dialog().getByRole('heading', { name: 'Edit deskmat' }))
				.toBeInTheDocument();
			await expect
				.element(
					dialog()
						.getByRole('alert')
						.filter({ hasText: "The deskmat was added, but its photo wasn't. Add it again." })
				)
				.toBeInTheDocument();
		});

		it('closes and says so when uploads are unavailable', async () => {
			api.createDeskmat.mockResolvedValue({ id: 'mat-2', brand: 'Kono', name: 'Plain' });
			api.createDeskmatImage.mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);
			await renderPage();

			await fillNewDeskmat();
			await userEvent.upload(fileInput(), png('a.png'));
			await dialog().getByRole('button', { name: 'Add deskmat' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			await expect
				.element(
					page.getByRole('alert').filter({
						hasText:
							"The deskmat was added, but its photo wasn't. Uploads unavailable, try again later."
					})
				)
				.toBeInTheDocument();
		});

		it('says so when the create fails', async () => {
			api.createDeskmat.mockRejectedValue(new Error('network'));
			await renderPage();

			await fillNewDeskmat();
			await dialog().getByRole('button', { name: 'Add deskmat' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not create this deskmat.' }))
				.toBeInTheDocument();
		});
	});

	describe('editing a deskmat', () => {
		it('saves and returns to the updated deskmat', async () => {
			api.updateDeskmat.mockResolvedValue({ ...olivia, name: 'Olivia XL' });
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Olivia XL');
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(page.getByRole('dialog', { name: 'Olivia XL' })).toBeInTheDocument();
			expect(api.updateDeskmat).toHaveBeenCalledWith({
				userId: 'user-1',
				deskmatId: 'mat-1',
				deskmatInput: expect.objectContaining({ name: 'Olivia XL', keycapSetId: 'set-1' })
			});
		});

		it('says so when the save fails', async () => {
			api.updateDeskmat.mockRejectedValue(new Error('network'));
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not save your changes.' }))
				.toBeInTheDocument();
			await expect.element(dialog().getByRole('heading', { name: 'Edit deskmat' })).toBeVisible();
		});

		it('counts a new photo order as unsaved, and Cancel drops it', async () => {
			await renderPage();
			await openOlivia();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();

			await userEvent.keyboard('{Escape}');
			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
				.toBeInTheDocument();
			await page.getByRole('button', { name: 'Keep editing' }).click();
			await dialog().getByRole('button', { name: 'Cancel' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			const shown = [...document.querySelectorAll<HTMLImageElement>('[role="dialog"] img')];
			expect(shown.map((img) => img.src.split('#')[1])).toEqual(['1', '2']);
			expect(api.updateDeskmat).not.toHaveBeenCalled();
			expect(api.reorderDeskmatImages).not.toHaveBeenCalled();
		});

		it('sends no photo order when it did not change', async () => {
			api.updateDeskmat.mockResolvedValue(olivia);
			await renderPage();
			await openOlivia();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect(api.updateDeskmat).toHaveBeenCalledOnce();
			expect(api.reorderDeskmatImages).not.toHaveBeenCalled();
		});

		it('saves a new photo order after the item', async () => {
			api.updateDeskmat.mockResolvedValue(olivia);
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect(api.reorderDeskmatImages).toHaveBeenCalledExactlyOnceWith({
				userId: 'user-1',
				deskmatId: 'mat-1',
				imageOrder: { imageIds: new Set(['img-2', 'img-1']) }
			});
			expect([...api.reorderDeskmatImages.mock.calls[0][0].imageOrder.imageIds]).toEqual([
				'img-2',
				'img-1'
			]);
			expect(api.updateDeskmat.mock.invocationCallOrder[0]).toBeLessThan(
				api.reorderDeskmatImages.mock.invocationCallOrder[0]
			);
			const shown = [...document.querySelectorAll<HTMLImageElement>('[role="dialog"] img')];
			expect(shown.map((img) => img.src.split('#')[1])).toEqual(['2', '1']);
		});

		it('keeps the chosen order in the form when it is refused, and sends it with a new photo', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			api.updateDeskmat.mockResolvedValue(olivia);
			api.reorderDeskmatImages.mockRejectedValueOnce(conflict());
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			api.getDeskmat.mockResolvedValue({
				...olivia,
				images: [...olivia.images!, { imageId: 'img-3', url: `${PIXEL}#3` }]
			});
			await dialog().getByRole('button', { name: 'Save changes' }).click();
			await expect
				.element(page.getByRole('alert').filter({ hasText: ORDER_NOT_SAVED }))
				.toBeInTheDocument();
			await expect
				.element(dialog().getByRole('button', { name: 'Remove image 3 of 3' }))
				.toBeInTheDocument();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect([...api.reorderDeskmatImages.mock.calls[1][0].imageOrder.imageIds]).toEqual([
				'img-2',
				'img-1',
				'img-3'
			]);
		});

		it('removes a photo and refreshes the deskmat', async () => {
			api.deleteDeskmatImage.mockResolvedValue(undefined);
			api.getDeskmat.mockResolvedValue({ ...olivia, images: [olivia.images![0]] });
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Remove image 2 of 2' }).click();

			await expect
				.element(dialog().getByRole('button', { name: 'Remove image 1 of 1' }))
				.toBeInTheDocument();
			expect(api.deleteDeskmatImage).toHaveBeenCalledWith({
				userId: 'user-1',
				deskmatId: 'mat-1',
				imageId: 'img-2'
			});
		});

		it('uploads a photo straight away and refreshes the deskmat', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
			);
			api.createDeskmatImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/c' } as never);
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await userEvent.upload(fileInput(), png('c.png'));

			await vi.waitFor(() =>
				expect(api.getDeskmat).toHaveBeenCalledWith({ userId: 'user-1', deskmatId: 'mat-1' })
			);
			expect(api.createDeskmatImage).toHaveBeenCalledWith(
				expect.objectContaining({ deskmatId: 'mat-1' })
			);
		});
	});

	describe('deleting a deskmat', () => {
		async function confirmDelete() {
			await dialog().getByRole('button', { name: 'Delete' }).click();
			await expect.element(page.getByText('Delete "Olivia"?')).toBeInTheDocument();
			await page.getByRole('button', { name: 'Confirm delete' }).click();
		}

		it('asks first, then deletes and closes', async () => {
			api.deleteDeskmat.mockResolvedValue(undefined);
			await renderPage();
			await openOlivia();

			await confirmDelete();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.deleteDeskmat).toHaveBeenCalledWith({ userId: 'user-1', deskmatId: 'mat-1' });
		});

		it('says so when the delete fails', async () => {
			api.deleteDeskmat.mockRejectedValue(new Error('network'));
			await renderPage();
			await openOlivia();

			await confirmDelete();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not delete this deskmat.' }))
				.toBeInTheDocument();
		});
	});
});

describe('deskmats page pending photos', () => {
	const withPhoto = (photo: Partial<GalleryImage>): Deskmat => ({
		...olivia,
		images: [{ imageId: 'img-new', ...photo }]
	});
	const pendingItem = withPhoto({ url: PIXEL, status: ImageStatus.Pending });

	beforeEach(() => {
		api.listDeskmats.mockResolvedValue({ items: [pendingItem] });
	});

	it('shows the photo on its card once it is approved, and stops checking', async () => {
		api.getDeskmat
			.mockResolvedValueOnce(pendingItem)
			.mockResolvedValue(withPhoto({ url: PIXEL, status: ImageStatus.Approved }));
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();

		await runPollChecks();
		expect(page.getByRole('img', { name: olivia.name }).query()).toBeNull();
		await runPollChecks();

		await expect.element(page.getByRole('img', { name: olivia.name })).toBeInTheDocument();
		expect(activePolls()).toBe(0);
	});

	it('updates the open edit form, showing why a photo was rejected', async () => {
		api.getDeskmat
			.mockResolvedValueOnce(pendingItem)
			.mockResolvedValue(withPhoto({ status: ImageStatus.Rejected, rejectionReason: 'Explicit' }));
		await renderPage();
		await openOlivia();
		await dialog().getByRole('button', { name: 'Edit' }).click();
		await expect.element(dialog().getByTitle('Pending review')).toBeInTheDocument();

		await runPollChecks();

		await expect
			.element(dialog().getByTitle('Removed by moderation: Explicit'))
			.toBeInTheDocument();
		expect(activePolls()).toBe(0);
	});
});
