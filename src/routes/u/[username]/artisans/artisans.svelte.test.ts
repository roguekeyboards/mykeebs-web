import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	ResponseError,
	Visibility,
	type Artisan
} from '@roguekeyboards/mykeebs-api-client';
import { artisansApi, buildsApi } from '#lib/api/client.js';
import WithUserContext from '#lib/components/test-support/WithUserContext.svelte';
import { page as fakePage } from '#lib/components/test-support/fake-page.svelte.js';
import ArtisansPage from './+page.svelte';
import {
	activePolls,
	resetPolls,
	runPollChecks
} from '#lib/components/test-support/fake-moderation-poll.js';
import { deferred, settled } from '#lib/components/test-support/deferred.js';

vi.mock('$app/state', () => import('#lib/components/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => ({ replaceState: vi.fn() }));
vi.mock(
	'#lib/moderation-poll.js',
	() => import('#lib/components/test-support/fake-moderation-poll.js')
);
vi.mock('#lib/image-resize.js', () => ({
	prepareImage: async (file: File) =>
		new File([file], file.name.replace(/\.\w+$/, '.webp'), { type: 'image/webp' })
}));

vi.mock('#lib/api/client.js', () => ({
	artisansApi: {
		listArtisans: vi.fn(),
		getArtisan: vi.fn(),
		createArtisan: vi.fn(),
		updateArtisan: vi.fn(),
		deleteArtisan: vi.fn(),
		setArtisanImage: vi.fn(),
		deleteArtisanImage: vi.fn()
	},
	buildsApi: { getBuild: vi.fn() },
	keycapSetsApi: { listKeycapSets: vi.fn(async () => ({ items: [] })) },
	lookupsApi: { getLookup: vi.fn(async () => ({ values: [] })) }
}));

const api = vi.mocked(artisansApi);

function conflict(blockingBuildIds?: string[]): ResponseError {
	return new ResponseError(
		new Response(JSON.stringify({ status: 409, blocking_build_ids: blockingBuildIds }), {
			status: 409,
			headers: { 'Content-Type': 'application/problem+json' }
		})
	);
}

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

const koi: Artisan = {
	id: 'art-1',
	maker: 'Jelly Key',
	available: false,
	name: 'Koi',
	colorway: 'Ocean',
	profile: 'SA',
	row: 'R1',
	material: 'Resin',
	keycapSet: { id: 'set-1', brand: 'GMK', name: 'Olivia' },
	purchase: { price: 90, currency: 'USD', orderStatus: 'Delivered' },
	visibility: Visibility.Public,
	image: { url: PIXEL }
};

async function renderPage(isOwnProfile = true) {
	await render(WithUserContext, { component: ArtisansPage, isOwnProfile });
}

const dialog = () => page.getByRole('dialog').last();
const fileInput = () => page.elementLocator(document.querySelector('input[type="file"]')!);
const png = (name: string) => new File([name], name, { type: 'image/png' });

async function openKoi() {
	await page.getByRole('button', { name: /Koi/ }).click();
	await expect.element(page.getByRole('dialog', { name: 'Koi' })).toBeInTheDocument();
}

async function fillNewArtisan() {
	await page.getByRole('button', { name: 'Add artisan' }).click();
	await dialog().getByLabelText('Maker', { exact: false }).fill('Alpha');
	await dialog().getByLabelText('Name', { exact: false }).fill('Ghost');
}

beforeEach(() => {
	vi.clearAllMocks();
	fakePage.url = new URL('http://localhost/u/rogue.serenity/artisans');
	api.listArtisans.mockResolvedValue({ items: [koi] });
	api.getArtisan.mockResolvedValue(koi);
});

afterEach(() => {
	resetPolls();
	vi.unstubAllGlobals();
});

describe('artisans page', () => {
	it('lists the artisans with their maker, specs and price, and lets the owner add one', async () => {
		await renderPage();

		const card = page.getByRole('button', { name: /Koi/ });
		await expect.element(card).toMatchTextContent('Jelly Key');
		await expect.element(card).toMatchTextContent('Ocean · SA · R1 · Resin');
		await expect.element(card).toMatchTextContent('$90.00');
		await expect.element(page.getByRole('button', { name: 'Add artisan' })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Maker' })).toBeInTheDocument();
	});

	it('hides adding, editing, deleting, and private sorts from visitors', async () => {
		await renderPage(false);
		await openKoi();

		await expect.element(page.getByRole('button', { name: 'Add artisan' })).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Price' })).not.toBeInTheDocument();
	});

	it('links the open artisan to its keycap set', async () => {
		await renderPage();
		await openKoi();

		await expect
			.element(dialog().getByRole('link', { name: 'GMK Olivia' }))
			.toHaveAttribute('href', '/u/rogue.serenity/keycap-sets?open=set-1');
	});

	it('finds an artisan by its colorway', async () => {
		api.listArtisans.mockResolvedValue({
			items: [
				koi,
				{ id: 'art-2', maker: 'Alpha', available: false, name: 'Ghost', colorway: 'Midnight' }
			]
		});
		fakePage.url = new URL('http://localhost/u/rogue.serenity/artisans?f=colorway:ocean');
		await renderPage();

		await expect.element(page.getByRole('button', { name: /Koi/ })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Ghost/ })).not.toBeInTheDocument();
	});

	it('opens its photo full size', async () => {
		await renderPage();
		await openKoi();

		await dialog().getByRole('button', { name: 'View full size image' }).click();

		await vi.waitFor(() =>
			expect(document.querySelector('img.select-none')?.getAttribute('src')).toBe(PIXEL)
		);
	});

	it('re-fetches an artisan with a pending photo when it is opened', async () => {
		api.listArtisans.mockResolvedValue({
			items: [{ ...koi, image: { url: PIXEL, status: ImageStatus.Pending } }]
		});
		api.getArtisan.mockResolvedValue({
			...koi,
			image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
		});
		await renderPage();
		await openKoi();

		await expect
			.element(dialog().getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
			.toBeInTheDocument();
		expect(api.getArtisan).toHaveBeenCalledTimes(1);
	});

	describe('adding an artisan', () => {
		it('creates it, uploads the staged photo as WebP, and closes', async () => {
			const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			api.createArtisan.mockResolvedValue({
				id: 'art-2',
				maker: 'Alpha',
				available: false,
				name: 'Ghost'
			});
			api.setArtisanImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/a' } as never);
			await renderPage();

			await fillNewArtisan();
			await userEvent.upload(fileInput(), png('a.png'));
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.createArtisan).toHaveBeenCalledWith({
				userId: 'user-1',
				artisanInput: expect.objectContaining({ maker: 'Alpha', name: 'Ghost' })
			});
			expect(api.setArtisanImage).toHaveBeenCalledWith({
				userId: 'user-1',
				artisanId: 'art-2',
				imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
			});
			expect(fetchMock.mock.calls.map(([url, init]) => [url, (init?.body as File).name])).toEqual([
				['https://bucket.example/a', 'a.webp']
			]);
			expect(api.listArtisans).toHaveBeenCalledTimes(2);
		});

		it('opens the new artisan for editing when the photo upload fails', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 403 }))
			);
			api.createArtisan.mockResolvedValue({
				id: 'art-2',
				maker: 'Alpha',
				available: false,
				name: 'Ghost'
			});
			api.getArtisan.mockResolvedValue({
				id: 'art-2',
				maker: 'Alpha',
				available: false,
				name: 'Ghost'
			});
			api.setArtisanImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/a' } as never);
			await renderPage();

			await fillNewArtisan();
			await userEvent.upload(fileInput(), png('a.png'));
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect
				.element(dialog().getByRole('heading', { name: 'Edit artisan' }))
				.toBeInTheDocument();
			await expect
				.element(
					dialog()
						.getByRole('alert')
						.filter({ hasText: "The artisan was added, but its photo wasn't. Add it again." })
				)
				.toBeInTheDocument();
		});

		it('closes and says so when uploads are unavailable', async () => {
			api.createArtisan.mockResolvedValue({
				id: 'art-2',
				maker: 'Alpha',
				available: false,
				name: 'Ghost'
			});
			api.setArtisanImage.mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);
			await renderPage();

			await fillNewArtisan();
			await userEvent.upload(fileInput(), png('a.png'));
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			await expect
				.element(
					page.getByRole('alert').filter({
						hasText:
							"The artisan was added, but its photo wasn't. Uploads unavailable, try again later."
					})
				)
				.toBeInTheDocument();
		});

		it('says so when the create fails', async () => {
			api.createArtisan.mockRejectedValue(new Error('network'));
			await renderPage();

			await fillNewArtisan();
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not create this artisan.' }))
				.toBeInTheDocument();
		});
	});

	describe('editing an artisan', () => {
		it('saves and returns to the updated artisan', async () => {
			api.updateArtisan.mockResolvedValue({ ...koi, name: 'Koi II' });
			await renderPage();
			await openKoi();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Koi II');
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(page.getByRole('dialog', { name: 'Koi II' })).toBeInTheDocument();
			expect(api.updateArtisan).toHaveBeenCalledWith({
				userId: 'user-1',
				artisanId: 'art-1',
				artisanInput: expect.objectContaining({ name: 'Koi II', keycapSetId: 'set-1' })
			});
		});

		it('says so when the save fails', async () => {
			api.updateArtisan.mockRejectedValue(new Error('network'));
			await renderPage();
			await openKoi();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not save your changes.' }))
				.toBeInTheDocument();
			await expect.element(dialog().getByRole('heading', { name: 'Edit artisan' })).toBeVisible();
		});

		it('replaces the photo straight away and refreshes the artisan', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
			);
			api.setArtisanImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/c' } as never);
			await renderPage();
			await openKoi();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await userEvent.upload(fileInput(), png('c.png'));

			await vi.waitFor(() =>
				expect(api.getArtisan).toHaveBeenCalledWith({ userId: 'user-1', artisanId: 'art-1' })
			);
			expect(api.setArtisanImage).toHaveBeenCalledWith(
				expect.objectContaining({ artisanId: 'art-1' })
			);
		});

		it('removes the photo and refreshes the artisan', async () => {
			api.deleteArtisanImage.mockResolvedValue(undefined);
			api.getArtisan.mockResolvedValue({ ...koi, image: undefined });
			await renderPage();
			await openKoi();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Remove' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Add photo' })).toBeVisible();
			expect(api.deleteArtisanImage).toHaveBeenCalledWith({
				userId: 'user-1',
				artisanId: 'art-1'
			});
		});
	});

	describe('deleting an artisan', () => {
		async function confirmDelete() {
			await dialog().getByRole('button', { name: 'Delete' }).click();
			await expect.element(page.getByText('Delete "Koi"?')).toBeInTheDocument();
			await page.getByRole('button', { name: 'Confirm delete' }).click();
		}

		it('asks first, then deletes and closes', async () => {
			api.deleteArtisan.mockResolvedValue(undefined);
			await renderPage();
			await openKoi();

			await confirmDelete();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.deleteArtisan).toHaveBeenCalledWith({ userId: 'user-1', artisanId: 'art-1' });
		});

		it('names the builds that still use it', async () => {
			api.deleteArtisan.mockRejectedValue(conflict(['b-1']));
			vi.mocked(buildsApi.getBuild).mockResolvedValue({
				id: 'b-1',
				keyboard: { id: 'kb-1', brand: 'Bowl', name: 'Manta' }
			} as never);
			await renderPage();
			await openKoi();

			await confirmDelete();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'Used in: Manta. Remove it from those builds first.' })
				)
				.toBeInTheDocument();
			expect(buildsApi.getBuild).toHaveBeenCalledWith({ userId: 'user-1', buildId: 'b-1' });
		});

		it('says it is still used when mykeebs-api names no builds', async () => {
			api.deleteArtisan.mockRejectedValue(conflict());
			await renderPage();
			await openKoi();

			await confirmDelete();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'This artisan is still used by one or more builds.' })
				)
				.toBeInTheDocument();
		});

		it('says so when the delete fails', async () => {
			api.deleteArtisan.mockRejectedValue(new Error('network'));
			await renderPage();
			await openKoi();

			await confirmDelete();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not delete this artisan.' }))
				.toBeInTheDocument();
		});
	});
});

describe('artisans page pending photos', () => {
	const pendingItem: Artisan = { ...koi, image: { url: PIXEL, status: ImageStatus.Pending } };
	const approvedItem: Artisan = { ...koi, image: { url: PIXEL, status: ImageStatus.Approved } };
	const rejectedItem: Artisan = {
		...koi,
		image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
	};

	beforeEach(() => {
		api.listArtisans.mockResolvedValue({ items: [pendingItem] });
	});

	it('shows the photo on its card once it is approved, and stops checking', async () => {
		api.getArtisan.mockResolvedValueOnce(pendingItem).mockResolvedValue(approvedItem);
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Koi/ })).toBeInTheDocument();

		await runPollChecks();
		expect(page.getByRole('img', { name: koi.name }).query()).toBeNull();
		await runPollChecks();

		await expect.element(page.getByRole('img', { name: koi.name })).toBeInTheDocument();
		expect(activePolls()).toBe(0);
	});

	it('updates the open edit form, showing why a photo was rejected', async () => {
		api.getArtisan.mockResolvedValueOnce(pendingItem).mockResolvedValue(rejectedItem);
		await renderPage();
		await openKoi();
		await dialog().getByRole('button', { name: 'Edit' }).click();
		await expect.element(dialog().getByTitle('Pending review')).toBeInTheDocument();

		await runPollChecks();

		await expect
			.element(dialog().getByTitle('Removed by moderation: Explicit'))
			.toBeInTheDocument();
		expect(activePolls()).toBe(0);
	});

	it("doesn't let a check on the old photo land on its replacement", async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 200 }))
		);
		api.setArtisanImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
		const oldCheck = deferred<Artisan>();
		api.getArtisan.mockReturnValueOnce(oldCheck.promise).mockResolvedValue(pendingItem);
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Koi/ })).toBeInTheDocument();
		const checks = runPollChecks();
		await openKoi();
		await dialog().getByRole('button', { name: 'Edit' }).click();

		await userEvent.upload(fileInput(), new File(['new'], 'new.png', { type: 'image/png' }));
		await vi.waitFor(() => expect(api.listArtisans).toHaveBeenCalledTimes(2));
		await settled();
		oldCheck.resolve(rejectedItem);
		await checks;
		await settled();

		await expect.element(dialog().getByTitle('Pending review')).toBeInTheDocument();
		expect(
			dialog()
				.getByTitle(/Removed by moderation/)
				.query()
		).toBeNull();
		expect(activePolls()).toBe(1);
	});
});
