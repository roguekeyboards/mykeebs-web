import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ImageStatus, ResponseError, type KeycapSet } from '@roguekeyboards/mykeebs-api-client';
import { artisansApi, buildsApi, keycapSetsApi } from '#lib/api/client.js';
import { deferred, openDialogs, settled } from '#lib/test-support/deferred.js';
import WithUserContext from '#lib/test-support/WithUserContext.svelte';
import KeycapSetsPage from './+page.svelte';
import {
	activePolls,
	giveUpPolls,
	resetPolls,
	runPollChecks
} from '#lib/test-support/fake-moderation-poll.js';
import { conflict } from '#lib/test-support/api-errors.js';
import { PIXEL } from '#lib/test-support/fixtures.js';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/test-support/fake-navigation.js'));
vi.mock('#lib/moderation-poll.js', () => import('#lib/test-support/fake-moderation-poll.js'));
vi.mock('#lib/image-resize.js', () => import('#lib/test-support/fake-image-resize.js'));

vi.mock('#lib/api/client.js', () => ({
	keycapSetsApi: {
		listKeycapSets: vi.fn(),
		getKeycapSet: vi.fn(),
		createKeycapSet: vi.fn(),
		updateKeycapSet: vi.fn(),
		deleteKeycapSet: vi.fn(),
		createKeycapKit: vi.fn(),
		updateKeycapKit: vi.fn(),
		deleteKeycapKit: vi.fn(),
		setKeycapKitImage: vi.fn(),
		deleteKeycapKitImage: vi.fn()
	},
	artisansApi: { listArtisans: vi.fn(), createArtisan: vi.fn(), setArtisanImage: vi.fn() },
	buildsApi: { getBuild: vi.fn() },
	lookupsApi: { getLookup: vi.fn(async () => ({ values: [] })) }
}));

const api = vi.mocked(keycapSetsApi);

const olivia: KeycapSet = {
	id: 'set-1',
	brand: 'GMK',
	available: false,
	name: 'Olivia',
	primaryKitId: 'base',
	kits: [
		{ kitId: 'base', name: 'Base' },
		{ kitId: 'novs', name: 'Novelties' },
		{ kitId: 'alphas', name: 'Alphas' }
	]
};

async function renderPage(isOwnProfile = true) {
	await render(WithUserContext, { component: KeycapSetsPage, isOwnProfile });
}

const dialog = () => page.getByRole('dialog').last();

async function openOlivia() {
	await page.getByRole('button', { name: /Olivia/ }).click();
	await expect.element(dialog().getByText('Kits')).toBeInTheDocument();
}

async function openKit(name: string) {
	await dialog()
		.getByRole('button', { name: new RegExp(name) })
		.click();
	await expect.element(page.getByRole('heading', { name, level: 2 })).toBeInTheDocument();
}

beforeEach(() => {
	vi.clearAllMocks();
	api.listKeycapSets.mockResolvedValue({ items: [olivia] });
	api.getKeycapSet.mockResolvedValue(olivia);
	vi.mocked(artisansApi.listArtisans).mockResolvedValue({ items: [] });
});

afterEach(() => {
	resetPolls();
});

describe('keycap sets page', () => {
	it('lists the sets and lets the owner add one', async () => {
		await renderPage();

		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Add keycap set' })).toBeInTheDocument();
		expect(api.listKeycapSets).toHaveBeenCalledWith({
			userId: 'user-1',
			cursor: undefined,
			limit: 100
		});
	});

	it('filters by kit, suggesting the kit names in use', async () => {
		const nord: KeycapSet = {
			id: 'set-2',
			brand: 'SWG',
			available: false,
			name: 'Nord',
			kits: [{ kitId: 'base', name: 'Base' }]
		};
		api.listKeycapSets.mockResolvedValue({ items: [olivia, nord] });
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Nord/ })).toBeInTheDocument();

		await page.getByRole('button', { name: 'Filter' }).click();
		await page.getByRole('option', { name: /kit:/ }).click();
		await page.getByRole('option', { name: 'Novelties' }).click();

		await expect.element(page.getByRole('button', { name: /Nord/ })).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();
	});

	it('filters to the sets free for a new build, for visitors too', async () => {
		const nord: KeycapSet = { id: 'set-2', brand: 'SWG', name: 'Nord', available: true, kits: [] };
		api.listKeycapSets.mockResolvedValue({ items: [olivia, nord] });
		await renderPage(false);
		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();

		await page.getByRole('button', { name: 'Filter' }).click();
		await page.getByRole('option', { name: /available:/ }).click();
		await page.getByRole('option', { name: 'yes' }).click();

		await expect.element(page.getByRole('button', { name: /Olivia/ })).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Nord/ })).toBeInTheDocument();
	});

	it('offers the owner cost and visibility sorts', async () => {
		api.listKeycapSets.mockResolvedValue({
			items: [{ ...olivia, totalCost: 51, currency: 'USD' }]
		});
		await renderPage();
		await expect.element(page.getByRole('option', { name: 'Total cost' })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Visibility' })).toBeInTheDocument();
	});

	describe('as a visitor', () => {
		it('hides adding, editing, deleting, and private sorts', async () => {
			await renderPage(false);
			await openOlivia();

			await expect
				.element(page.getByRole('button', { name: 'Add keycap set' }))
				.not.toBeInTheDocument();
			await expect.element(page.getByRole('button', { name: 'Edit set' })).not.toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'Delete set' }))
				.not.toBeInTheDocument();
			await expect.element(page.getByRole('button', { name: '+ Add kit' })).not.toBeInTheDocument();
			await expect
				.element(page.getByRole('option', { name: 'Visibility' }))
				.not.toBeInTheDocument();
		});
	});

	it("lets visitors sort by each set's earliest kit order and delivery dates", async () => {
		const kit = (kitId: string, orderDate: string, deliveryDate?: string) => ({
			kitId,
			name: kitId,
			purchase: {
				orderDate: new Date(orderDate),
				deliveryDate: deliveryDate ? new Date(deliveryDate) : undefined
			}
		});
		api.listKeycapSets.mockResolvedValue({
			items: [
				{ ...olivia, kits: [kit('base', '2024-03-01', '2025-01-01'), kit('novs', '2024-01-01')] },
				{
					id: 'set-2',
					brand: 'GMK',
					available: false,
					name: 'Botanical',
					kits: [kit('base', '2024-02-01', '2024-12-01'), kit('novs', '2024-02-15', '2025-03-01')]
				}
			]
		});
		await renderPage(false);
		const cards = () => page.getByRole('button', { name: /Olivia|Botanical/ });
		await expect.element(cards().first()).toMatchTextContent('Botanical');

		await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Order date');
		await expect.element(cards().first()).toMatchTextContent('Olivia');

		await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Delivery date');
		await expect.element(cards().first()).toMatchTextContent('Botanical');
	});

	describe('creating a set', () => {
		it('creates the set and opens it so kits can be added next', async () => {
			const created: KeycapSet = {
				id: 'set-2',
				brand: 'GMK',
				available: false,
				name: 'Botanical',
				kits: []
			};
			api.createKeycapSet.mockResolvedValue(created);
			await renderPage();

			await page.getByRole('button', { name: 'Add keycap set' }).click();
			await dialog().getByLabelText('Brand', { exact: false }).fill('GMK');
			await dialog().getByLabelText('Name', { exact: false }).fill('Botanical');
			await dialog().getByRole('button', { name: 'Add keycap set' }).click();

			await expect.element(dialog().getByRole('button', { name: '+ Add kit' })).toBeInTheDocument();
			expect(api.createKeycapSet).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: 'user-1',
					keycapSetInput: expect.objectContaining({ brand: 'GMK', name: 'Botanical' })
				})
			);
			expect(api.listKeycapSets).toHaveBeenCalledTimes(2);
		});

		it('says so when the create fails', async () => {
			api.createKeycapSet.mockRejectedValue(new Error('network'));
			await renderPage();

			await page.getByRole('button', { name: 'Add keycap set' }).click();
			await dialog().getByLabelText('Brand', { exact: false }).fill('GMK');
			await dialog().getByLabelText('Name', { exact: false }).fill('Botanical');
			await dialog().getByRole('button', { name: 'Add keycap set' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not create this keycap set.' }))
				.toBeInTheDocument();
		});
	});

	describe('editing a set', () => {
		it('saves and returns to the updated set', async () => {
			api.updateKeycapSet.mockResolvedValue({ ...olivia, name: 'Olivia++' });
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: 'Edit set' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Olivia++');
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit set' })).toBeInTheDocument();
			expect(api.updateKeycapSet).toHaveBeenCalledWith(
				expect.objectContaining({
					keycapSetId: 'set-1',
					keycapSetInput: expect.objectContaining({ name: 'Olivia++' })
				})
			);
		});

		it('says so when the save fails', async () => {
			api.updateKeycapSet.mockRejectedValue(new Error('network'));
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: 'Edit set' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not save your changes.' }))
				.toBeInTheDocument();
		});
	});

	it('asks before closing a set form with unsaved edits', async () => {
		await renderPage();
		await openOlivia();
		await page.getByRole('button', { name: 'Edit set' }).click();
		await dialog().getByLabelText('Name', { exact: false }).fill('Olivia R2');

		await userEvent.keyboard('{Escape}');

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
			.toBeInTheDocument();
		await expect
			.element(dialog().getByLabelText('Name', { exact: false }))
			.toHaveValue('Olivia R2');
	});

	describe('deleting a set', () => {
		it('asks first, then deletes and closes', async () => {
			api.deleteKeycapSet.mockResolvedValue(undefined);
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: 'Delete set' }).click();
			await expect.element(page.getByText('Delete "Olivia"?')).toBeInTheDocument();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.deleteKeycapSet).toHaveBeenCalledWith({ userId: 'user-1', keycapSetId: 'set-1' });
		});

		it('names the builds that still use the set', async () => {
			api.deleteKeycapSet.mockRejectedValue(conflict(['b-1']));
			vi.mocked(buildsApi.getBuild).mockResolvedValue({
				id: 'b-1',
				keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' }
			} as never);
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: 'Delete set' }).click();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'Used in: Manta. Remove it from those builds first.' })
				)
				.toBeInTheDocument();
		});

		it('says the set is still used when mykeebs-api names no builds', async () => {
			api.deleteKeycapSet.mockRejectedValue(conflict());
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: 'Delete set' }).click();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'This keycap set is still used by one or more builds.' })
				)
				.toBeInTheDocument();
		});

		it('reports any other failure', async () => {
			api.deleteKeycapSet.mockRejectedValue(new Error('network'));
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: 'Delete set' }).click();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not delete this keycap set.' }))
				.toBeInTheDocument();
		});
	});

	describe('kits', () => {
		it('asks before closing a kit form with unsaved edits', async () => {
			await renderPage();
			await openOlivia();
			await openKit('Base');
			await page.getByRole('button', { name: 'Edit kit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Base R2');

			await userEvent.keyboard('{Escape}');

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
				.toBeInTheDocument();
			await expect
				.element(dialog().getByLabelText('Name', { exact: false }))
				.toHaveValue('Base R2');
		});

		it('steps through the kits with the arrows, wrapping at the ends', async () => {
			await renderPage();
			await openOlivia();
			await openKit('Base');

			await page.getByRole('button', { name: 'Next kit' }).click();
			await expect
				.element(page.getByRole('heading', { name: 'Novelties', level: 2 }))
				.toBeInTheDocument();
			await page.getByRole('button', { name: 'Previous kit' }).click();
			await page.getByRole('button', { name: 'Previous kit' }).click();
			await expect
				.element(page.getByRole('heading', { name: 'Alphas', level: 2 }))
				.toBeInTheDocument();
		});

		it('steps through the kits with the arrow keys', async () => {
			await renderPage();
			await openOlivia();
			await openKit('Base');

			await userEvent.keyboard('{ArrowRight}');
			await expect
				.element(page.getByRole('heading', { name: 'Novelties', level: 2 }))
				.toBeInTheDocument();
			await userEvent.keyboard('{ArrowLeft}');
			await expect
				.element(page.getByRole('heading', { name: 'Base', level: 2 }))
				.toBeInTheDocument();
		});

		it("names the full-size viewer's arrows and position for kits", async () => {
			const withPhotos: KeycapSet = {
				...olivia,
				kits: olivia.kits!.map((kit) => ({
					...kit,
					image: {
						url: `${PIXEL}#${kit.kitId}`
					}
				}))
			};
			api.listKeycapSets.mockResolvedValue({ items: [withPhotos] });
			await renderPage();
			await openOlivia();
			await openKit('Base');

			await dialog().getByRole('button', { name: 'View full size image', exact: false }).click();

			await expect.element(page.getByRole('button', { name: 'Next kit' })).toHaveLength(2);
			await expect.element(page.getByText('Kit 1 of 3')).toBeInTheDocument();
			await expect
				.element(page.getByRole('button', { name: 'Next photo' }))
				.not.toBeInTheDocument();
		});

		it('steps the full-size viewer only through kits with a photo', async () => {
			const somePhotos: KeycapSet = {
				...olivia,
				kits: olivia.kits!.map((kit) =>
					kit.kitId === 'novs'
						? kit
						: {
								...kit,
								image: {
									url: `${PIXEL}#${kit.kitId}`
								}
							}
				)
			};
			api.listKeycapSets.mockResolvedValue({ items: [somePhotos] });
			await renderPage();
			await openOlivia();
			await openKit('Base');
			await dialog().getByRole('button', { name: 'View full size image', exact: false }).click();
			await expect.element(page.getByText('Kit 1 of 2')).toBeInTheDocument();

			await page
				.getByRole('dialog', { name: 'Base, full size' })
				.getByRole('button', { name: 'Next kit' })
				.click();

			await expect
				.element(page.getByRole('dialog', { name: 'Alphas, full size' }))
				.toBeInTheDocument();
			await expect.element(page.getByText('Kit 2 of 2')).toBeInTheDocument();
		});

		async function addKitWithPhoto() {
			api.createKeycapKit.mockResolvedValue({ kitId: 'spacebars', name: 'Spacebars' });
			await renderPage();
			await openOlivia();
			await page.getByRole('button', { name: '+ Add kit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Spacebars');
			await userEvent.upload(
				page.elementLocator(
					document.querySelector('[role="dialog"]:last-of-type input[type="file"]')!
				),
				new File(['png'], 'kit.png', { type: 'image/png' })
			);
			await dialog().getByRole('button', { name: 'Add kit' }).click();
		}

		it('opens the new kit for editing when its photo upload fails', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 403 }))
			);
			api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
			api.getKeycapSet.mockResolvedValue({
				...olivia,
				kits: [...olivia.kits!, { kitId: 'spacebars', name: 'Spacebars' }]
			});

			await addKitWithPhoto();

			await expect.element(dialog().getByRole('heading', { name: 'Edit kit' })).toBeInTheDocument();
			await expect
				.element(
					dialog()
						.getByRole('alert')
						.filter({ hasText: "The kit was added, but its photo wasn't. Add it again." })
				)
				.toBeInTheDocument();
			vi.unstubAllGlobals();
		});

		it("drops the create's photo message once another photo is picked", async () => {
			const fetchMock = vi.fn(async () => new Response(null, { status: 403 }));
			vi.stubGlobal('fetch', fetchMock);
			api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
			api.getKeycapSet.mockResolvedValue({
				...olivia,
				kits: [...olivia.kits!, { kitId: 'spacebars', name: 'Spacebars' }]
			});

			await addKitWithPhoto();
			const created = dialog()
				.getByRole('alert')
				.filter({ hasText: "The kit was added, but its photo wasn't." });
			await expect.element(created).toBeInTheDocument();

			fetchMock.mockImplementation(async () => new Response(null, { status: 200 }));
			await userEvent.upload(
				page.elementLocator(
					document.querySelector('[role="dialog"]:last-of-type input[type="file"]')!
				),
				new File(['png'], 'kit-2.png', { type: 'image/png' })
			);

			await vi.waitFor(() => expect(api.setKeycapKitImage).toHaveBeenCalledTimes(2));
			await expect.element(created).not.toBeInTheDocument();
			vi.unstubAllGlobals();
		});

		it("closes the kit with a notice when its photo fails and the set can't be reloaded", async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 403 }))
			);
			api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
			api.getKeycapSet.mockRejectedValue(new Error('network'));

			await addKitWithPhoto();

			await expect.element(page.getByRole('heading', { name: 'Edit kit' })).not.toBeInTheDocument();
			await expect
				.element(
					dialog().getByRole('alert').filter({
						hasText: "The kit was added, but its photo wasn't. Add it again by editing the kit."
					})
				)
				.toBeInTheDocument();
			vi.unstubAllGlobals();
		});

		it('closes the kit and says so in the set when uploads are unavailable', async () => {
			api.setKeycapKitImage.mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);

			await addKitWithPhoto();

			await expect.element(page.getByRole('heading', { name: 'Edit kit' })).not.toBeInTheDocument();
			await expect
				.element(
					dialog().getByRole('alert').filter({
						hasText:
							"The kit was added, but its photo wasn't. Uploads unavailable, try again later."
					})
				)
				.toBeInTheDocument();
		});

		it('clears the kit notice once another kit is opened', async () => {
			api.setKeycapKitImage.mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);
			await addKitWithPhoto();
			const notice = dialog().getByRole('alert').filter({ hasText: 'Uploads unavailable' });
			await expect.element(notice).toBeInTheDocument();

			await openKit('Novelties');
			await page.getByRole('button', { name: 'Close' }).last().click();

			await expect.element(notice).not.toBeInTheDocument();
		});

		it("doesn't call an uploaded kit photo failed when reloading the set fails", async () => {
			const fetchMock = vi.fn(async () => new Response(null, { status: 403 }));
			vi.stubGlobal('fetch', fetchMock);
			api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
			api.getKeycapSet.mockResolvedValue({
				...olivia,
				kits: [...olivia.kits!, { kitId: 'spacebars', name: 'Spacebars' }]
			});
			await addKitWithPhoto();
			await expect.element(dialog().getByRole('heading', { name: 'Edit kit' })).toBeInTheDocument();

			fetchMock.mockImplementation(async () => new Response(null, { status: 200 }));
			api.getKeycapSet.mockRejectedValue(new Error('network'));
			await userEvent.upload(
				page.elementLocator(
					document.querySelector('[role="dialog"]:last-of-type input[type="file"]')!
				),
				new File(['png'], 'kit-2.png', { type: 'image/png' })
			);

			await vi.waitFor(() => expect(api.setKeycapKitImage).toHaveBeenCalledTimes(2));
			await expect
				.element(dialog().getByText("wasn't added", { exact: false }))
				.not.toBeInTheDocument();
			vi.unstubAllGlobals();
		});

		it('adds a kit with a staged photo and uploads it', async () => {
			const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			api.createKeycapKit.mockResolvedValue({ kitId: 'spacebars', name: 'Spacebars' });
			api.setKeycapKitImage.mockResolvedValue({
				uploadUrl: 'https://bucket.example/signed'
			} as never);
			await renderPage();
			await openOlivia();

			await page.getByRole('button', { name: '+ Add kit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Spacebars');
			await userEvent.upload(
				page.elementLocator(
					document.querySelector('[role="dialog"]:last-of-type input[type="file"]')!
				),
				new File(['png'], 'kit.png', { type: 'image/png' })
			);
			await dialog().getByRole('button', { name: 'Add kit' }).click();

			await vi.waitFor(() =>
				expect(fetchMock).toHaveBeenCalledWith(
					'https://bucket.example/signed',
					expect.objectContaining({ method: 'PUT' })
				)
			);
			expect(api.setKeycapKitImage).toHaveBeenCalledWith(
				expect.objectContaining({
					keycapSetId: 'set-1',
					kitId: 'spacebars',
					imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
				})
			);
			vi.unstubAllGlobals();
		});

		describe('when the set is closed while a new kit is saving', () => {
			const nord: KeycapSet = { id: 'set-2', brand: 'SWG', name: 'Nord', available: false };

			async function startKitWithPhoto() {
				const created = deferred<{ kitId: string; name: string }>();
				api.createKeycapKit.mockReturnValue(created.promise as never);
				api.listKeycapSets.mockResolvedValue({ items: [olivia, nord] });
				await renderPage();
				await openOlivia();
				await page.getByRole('button', { name: '+ Add kit' }).click();
				await dialog().getByLabelText('Name', { exact: false }).fill('Spacebars');
				await userEvent.upload(
					page.elementLocator(dialog().element().querySelector('input[type="file"]')!),
					new File(['png'], 'kit.png', { type: 'image/png' })
				);
				await dialog().getByRole('button', { name: 'Add kit' }).click();
				await page.getByRole('dialog').first().getByRole('button', { name: 'Close' }).click();
				await vi.waitFor(() => expect(openDialogs()).toBe(0));
				return created;
			}

			it('still uploads the photo to the set it was added to', async () => {
				vi.stubGlobal(
					'fetch',
					vi.fn(async () => new Response(null, { status: 200 }))
				);
				api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
				const created = await startKitWithPhoto();

				created.resolve({ kitId: 'spacebars', name: 'Spacebars' });

				await vi.waitFor(() =>
					expect(api.setKeycapKitImage).toHaveBeenCalledWith(
						expect.objectContaining({ keycapSetId: 'set-1', kitId: 'spacebars' })
					)
				);
				vi.unstubAllGlobals();
			});

			it('keeps to its own set, and out of one opened since', async () => {
				api.setKeycapKitImage.mockRejectedValue(new Error('network'));
				const created = await startKitWithPhoto();
				await page.getByRole('button', { name: /Nord/ }).click();
				await expect.element(dialog().getByRole('heading', { name: 'Nord' })).toBeVisible();
				await page.getByRole('button', { name: '+ Add kit' }).click();
				await dialog().getByLabelText('Name', { exact: false }).fill('Base');

				created.resolve({ kitId: 'spacebars', name: 'Spacebars' });
				await vi.waitFor(() => expect(api.setKeycapKitImage).toHaveBeenCalled());
				await settled();

				expect(api.setKeycapKitImage).toHaveBeenCalledWith(
					expect.objectContaining({ keycapSetId: 'set-1' })
				);
				await expect.element(dialog().getByRole('heading', { name: 'Add kit' })).toBeVisible();
				await expect.element(dialog().getByRole('button', { name: 'Add kit' })).toBeEnabled();
				await expect
					.element(page.getByText("The kit was added, but its photo wasn't.", { exact: false }))
					.not.toBeInTheDocument();
			});
		});

		it('names the builds that still use a kit', async () => {
			api.deleteKeycapKit.mockRejectedValue(conflict(['b-1']));
			vi.mocked(buildsApi.getBuild).mockResolvedValue({
				id: 'b-1',
				keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' }
			} as never);
			await renderPage();
			await openOlivia();
			await openKit('Novelties');

			await page.getByRole('button', { name: 'Delete kit' }).click();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'Used in: Manta. Remove it from those builds first.' })
				)
				.toBeInTheDocument();
			expect(api.deleteKeycapKit).toHaveBeenCalledWith({
				userId: 'user-1',
				keycapSetId: 'set-1',
				kitId: 'novs'
			});
		});

		describe('a late result for something that was closed', () => {
			const nocturne: KeycapSet = {
				id: 'set-2',
				brand: 'GMK',
				available: false,
				name: 'Nocturne',
				kits: []
			};
			const kitFile = () => page.elementLocator(document.querySelector('input[type="file"]')!);
			const png = new File(['png'], 'kit.png', { type: 'image/png' });

			it("doesn't retarget the form of the set opened since", async () => {
				vi.stubGlobal(
					'fetch',
					vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
				);
				api.listKeycapSets.mockResolvedValue({ items: [olivia, nocturne] });
				api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
				api.updateKeycapSet.mockResolvedValue(nocturne);
				const refresh = deferred<KeycapSet>();
				api.getKeycapSet.mockReturnValue(refresh.promise);
				await renderPage();
				await openOlivia();
				await openKit('Base');
				await page.getByRole('button', { name: 'Edit kit' }).click();
				await userEvent.upload(kitFile(), png);
				await vi.waitFor(() => expect(api.getKeycapSet).toHaveBeenCalled());
				await userEvent.keyboard('{Escape}');
				await userEvent.keyboard('{Escape}');
				await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

				await page.getByRole('button', { name: /Nocturne/ }).click();
				await dialog().getByRole('button', { name: 'Edit set' }).click();
				refresh.resolve(olivia);
				await settled();
				await dialog().getByRole('button', { name: 'Save changes' }).click();

				await vi.waitFor(() => expect(api.updateKeycapSet).toHaveBeenCalledOnce());
				expect(api.updateKeycapSet.mock.calls[0][0].keycapSetId).toBe(nocturne.id);
				vi.unstubAllGlobals();
			});

			it("doesn't replace the set opened since", async () => {
				vi.stubGlobal(
					'fetch',
					vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
				);
				api.listKeycapSets.mockResolvedValue({ items: [olivia, nocturne] });
				api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
				const refresh = deferred<KeycapSet>();
				api.getKeycapSet.mockReturnValue(refresh.promise);
				await renderPage();
				await openOlivia();
				await openKit('Base');
				await page.getByRole('button', { name: 'Edit kit' }).click();
				await userEvent.upload(kitFile(), png);
				await vi.waitFor(() => expect(api.getKeycapSet).toHaveBeenCalled());
				await userEvent.keyboard('{Escape}');
				await userEvent.keyboard('{Escape}');

				await page.getByRole('button', { name: /Nocturne/ }).click();
				await expect.element(page.getByRole('dialog', { name: 'Nocturne' })).toBeInTheDocument();
				refresh.resolve(olivia);
				await settled();

				await expect.element(page.getByRole('dialog', { name: 'Nocturne' })).toBeInTheDocument();
				vi.unstubAllGlobals();
			});

			it('keeps a set closed when a save finishes after discarding', async () => {
				const save = deferred<KeycapSet>();
				api.updateKeycapSet.mockReturnValue(save.promise);
				await renderPage();
				await openOlivia();
				await page.getByRole('button', { name: 'Edit set' }).click();
				await dialog().getByLabelText('Name', { exact: false }).fill('Olivia R2');
				await dialog().getByRole('button', { name: 'Save changes' }).click();

				await userEvent.keyboard('{Escape}');
				await page.getByRole('button', { name: 'Discard' }).click();
				save.resolve(olivia);
				await settled();

				expect(openDialogs()).toBe(0);
			});

			it('keeps a new set closed when it finishes after discarding', async () => {
				const create = deferred<KeycapSet>();
				api.createKeycapSet.mockReturnValue(create.promise);
				await renderPage();
				await page.getByRole('button', { name: 'Add keycap set' }).click();
				await dialog().getByLabelText('Brand', { exact: false }).fill('GMK');
				await dialog().getByLabelText('Name', { exact: false }).fill('Nocturne');
				await dialog().getByRole('button', { name: 'Add keycap set' }).click();

				await userEvent.keyboard('{Escape}');
				await page.getByRole('button', { name: 'Discard' }).click();
				create.resolve(nocturne);
				await settled();

				expect(openDialogs()).toBe(0);
			});

			it('keeps a kit closed when a save finishes after discarding', async () => {
				const save = deferred<never>();
				api.updateKeycapKit.mockReturnValue(save.promise);
				await renderPage();
				await openOlivia();
				await openKit('Base');
				await page.getByRole('button', { name: 'Edit kit' }).click();
				await dialog().getByLabelText('Name', { exact: false }).fill('Base R2');
				await dialog().getByRole('button', { name: 'Save changes' }).click();

				await userEvent.keyboard('{Escape}');
				await page.getByRole('button', { name: 'Discard' }).click();
				save.resolve(undefined as never);
				await settled();

				expect(openDialogs()).toBe(1);
			});

			it('keeps a new kit closed when it finishes after discarding, even if its photo failed', async () => {
				const create = deferred<never>();
				api.createKeycapKit.mockReturnValue(create.promise);
				api.setKeycapKitImage.mockRejectedValue(new Error('network'));
				api.getKeycapSet.mockResolvedValue({
					...olivia,
					kits: [...olivia.kits!, { kitId: 'spacebars', name: 'Spacebars' }]
				});
				await renderPage();
				await openOlivia();
				await page.getByRole('button', { name: '+ Add kit' }).click();
				await dialog().getByLabelText('Name', { exact: false }).fill('Spacebars');
				await userEvent.upload(kitFile(), png);
				await dialog().getByRole('button', { name: 'Add kit' }).click();

				await userEvent.keyboard('{Escape}');
				await page.getByRole('button', { name: 'Discard' }).click();
				create.resolve({ kitId: 'spacebars', name: 'Spacebars' } as never);
				await vi.waitFor(() => expect(api.setKeycapKitImage).toHaveBeenCalled());
				await settled();

				expect(openDialogs()).toBe(1);
			});
		});

		describe('a blocked kit delete', () => {
			async function blockDelete() {
				api.deleteKeycapKit.mockRejectedValue(conflict(['b-1']));
				vi.mocked(buildsApi.getBuild).mockResolvedValue({
					id: 'b-1',
					keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' }
				} as never);
				await page.getByRole('button', { name: 'Delete kit' }).click();
				await page.getByRole('button', { name: 'Confirm delete' }).click();
				await expect
					.element(page.getByText('Used in: Manta', { exact: false }))
					.toBeInTheDocument();
			}

			async function expectCleanKit(name: string) {
				await expect.element(page.getByRole('heading', { name, level: 2 })).toBeInTheDocument();
				await expect
					.element(page.getByText('Used in: Manta', { exact: false }))
					.not.toBeInTheDocument();
				await expect.element(page.getByRole('button', { name: 'Delete kit' })).toBeInTheDocument();
			}

			it('stays behind when stepping to the next kit', async () => {
				await renderPage();
				await openOlivia();
				await openKit('Base');
				await blockDelete();

				await page.getByRole('button', { name: 'Next kit' }).click();

				await expectCleanKit('Novelties');
			});

			it('stays behind when stepping to the next kit from the full-size viewer', async () => {
				api.listKeycapSets.mockResolvedValue({
					items: [
						{
							...olivia,
							kits: olivia.kits!.map((kit) => ({
								...kit,
								image: {
									url: `${PIXEL}#${kit.kitId}`
								}
							}))
						}
					]
				});
				await renderPage();
				await openOlivia();
				await openKit('Base');
				await blockDelete();
				await dialog().getByRole('button', { name: 'View full size image', exact: false }).click();

				await page
					.getByRole('dialog', { name: 'Base, full size' })
					.getByRole('button', { name: 'Next kit' })
					.click();
				await expect
					.element(page.getByRole('dialog', { name: 'Novelties, full size' }))
					.toBeInTheDocument();
				await userEvent.keyboard('{Escape}');

				await expectCleanKit('Novelties');
			});
		});

		it('deletes a kit and refreshes the set', async () => {
			api.deleteKeycapKit.mockResolvedValue(undefined);
			api.getKeycapSet.mockResolvedValue({
				...olivia,
				kits: olivia.kits!.filter((kit) => kit.kitId !== 'novs')
			});
			await renderPage();
			await openOlivia();
			await openKit('Novelties');

			await page.getByRole('button', { name: 'Delete kit' }).click();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect
				.element(dialog().getByRole('button', { name: /Novelties/ }))
				.not.toBeInTheDocument();
			await expect.element(dialog().getByRole('button', { name: /Alphas/ })).toBeInTheDocument();
		});
	});

	it('titles the tab', async () => {
		await renderPage();

		await vi.waitFor(() => expect(document.title).toBe('Keycap sets · @rogue.serenity · mykeebs'));
	});
});

describe('keycap sets page image moderation', () => {
	it('re-fetches a set with a pending kit photo when it is opened', async () => {
		const withKitImage = (image: NonNullable<KeycapSet['kits']>[number]['image']) => ({
			...olivia,
			kits: [{ ...olivia.kits![0], image }, ...olivia.kits!.slice(1)]
		});
		api.listKeycapSets.mockResolvedValue({
			items: [
				withKitImage({
					url: PIXEL,
					status: ImageStatus.Pending
				})
			]
		});
		api.getKeycapSet.mockResolvedValue(
			withKitImage({ status: ImageStatus.Rejected, rejectionReason: 'Explicit' })
		);
		await renderPage();
		await openOlivia();

		await expect
			.element(dialog().getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
			.toBeInTheDocument();
		expect(api.getKeycapSet).toHaveBeenCalledTimes(1);
	});

	describe('artisans', () => {
		const koi = {
			id: 'art-1',
			maker: 'Jelly Key',
			available: false,
			name: 'Koi',
			colorway: 'Ocean'
		};

		it("lists the set's artisans, each linking to it", async () => {
			vi.mocked(artisansApi.listArtisans).mockResolvedValue({ items: [koi] });
			await renderPage(false);
			await openOlivia();

			await expect
				.element(dialog().getByRole('link', { name: /Koi/ }))
				.toHaveAttribute('href', '/u/rogue.serenity/artisans?open=art-1');
			expect(artisansApi.listArtisans).toHaveBeenCalledWith(
				expect.objectContaining({ userId: 'user-1', keycapSetId: 'set-1' })
			);
		});

		it('adds an artisan with the set already picked, then lists it', async () => {
			vi.mocked(artisansApi.createArtisan).mockResolvedValue({ ...koi, keycapSet: olivia });
			await renderPage();
			await openOlivia();
			await expect.element(dialog().getByText('No artisans recorded for this set.')).toBeVisible();

			vi.mocked(artisansApi.listArtisans).mockResolvedValue({ items: [koi] });
			await dialog().getByRole('button', { name: '+ Add artisan' }).click();
			await expect.element(dialog().getByRole('heading', { name: 'Add artisan' })).toBeVisible();
			await dialog().getByLabelText('Maker', { exact: false }).fill('Jelly Key');
			await dialog().getByLabelText('Name', { exact: false }).fill('Koi');
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect.element(dialog().getByRole('link', { name: /Koi/ })).toBeInTheDocument();
			expect(artisansApi.createArtisan).toHaveBeenCalledWith({
				userId: 'user-1',
				artisanInput: expect.objectContaining({ maker: 'Jelly Key', keycapSetId: 'set-1' })
			});
		});

		it('keeps the form open and says so when the create fails', async () => {
			vi.mocked(artisansApi.createArtisan).mockRejectedValue(new Error('network'));
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: '+ Add artisan' }).click();
			await dialog().getByLabelText('Maker', { exact: false }).fill('Jelly Key');
			await dialog().getByLabelText('Name', { exact: false }).fill('Koi');
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect
				.element(dialog().getByRole('alert').filter({ hasText: 'Could not create this artisan.' }))
				.toBeInTheDocument();
			await expect.element(dialog().getByRole('heading', { name: 'Add artisan' })).toBeVisible();
		});

		it('says in the set when the photo was not added', async () => {
			vi.mocked(artisansApi.createArtisan).mockResolvedValue(koi);
			vi.mocked(artisansApi.setArtisanImage).mockRejectedValue(new Error('network'));
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: '+ Add artisan' }).click();
			await dialog().getByLabelText('Maker', { exact: false }).fill('Jelly Key');
			await dialog().getByLabelText('Name', { exact: false }).fill('Koi');
			await userEvent.upload(
				page.elementLocator(dialog().element().querySelector('input[type="file"]')!),
				new File(['png'], 'koi.png', { type: 'image/png' })
			);
			await dialog().getByRole('button', { name: 'Add artisan' }).click();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: "The artisan was added, but its photo wasn't." })
				)
				.toBeInTheDocument();
			await expect
				.element(page.getByRole('heading', { name: 'Add artisan' }))
				.not.toBeInTheDocument();
		});

		it('keeps a late photo failure out of a set opened since', async () => {
			const created = deferred<typeof koi>();
			vi.mocked(artisansApi.createArtisan).mockReturnValue(created.promise as never);
			vi.mocked(artisansApi.setArtisanImage).mockRejectedValue(new Error('network'));
			const nord: KeycapSet = { id: 'set-2', brand: 'SWG', name: 'Nord', available: false };
			api.listKeycapSets.mockResolvedValue({ items: [olivia, nord] });
			await renderPage();
			await openOlivia();

			await dialog().getByRole('button', { name: '+ Add artisan' }).click();
			await dialog().getByLabelText('Maker', { exact: false }).fill('Jelly Key');
			await dialog().getByLabelText('Name', { exact: false }).fill('Koi');
			await userEvent.upload(
				page.elementLocator(dialog().element().querySelector('input[type="file"]')!),
				new File(['png'], 'koi.png', { type: 'image/png' })
			);
			await dialog().getByRole('button', { name: 'Add artisan' }).click();
			await page.getByRole('dialog').first().getByRole('button', { name: 'Close' }).click();
			await vi.waitFor(() => expect(openDialogs()).toBe(0));
			await page.getByRole('button', { name: /Nord/ }).click();
			await expect.element(dialog().getByRole('heading', { name: 'Nord' })).toBeVisible();

			created.resolve(koi);
			await vi.waitFor(() => expect(artisansApi.setArtisanImage).toHaveBeenCalled());
			await settled();

			await expect
				.element(page.getByText("The artisan was added, but its photo wasn't.", { exact: false }))
				.not.toBeInTheDocument();
		});

		it('offers visitors no way to add one, and hides the section when there are none', async () => {
			await renderPage(false);
			await openOlivia();

			await expect.element(dialog().getByText('Artisans')).not.toBeInTheDocument();
			await expect
				.element(dialog().getByRole('button', { name: '+ Add artisan' }))
				.not.toBeInTheDocument();
		});
	});
});

describe('keycap sets page pending photos', () => {
	const withBaseImage = (image: NonNullable<KeycapSet['kits']>[number]['image']) => ({
		...olivia,
		kits: [{ ...olivia.kits![0], image }, ...olivia.kits!.slice(1)]
	});
	const pendingSet = withBaseImage({ url: PIXEL, status: ImageStatus.Pending });

	beforeEach(() => {
		api.listKeycapSets.mockResolvedValue({ items: [pendingSet] });
	});

	it("shows a kit's photo on the set's card once it is approved, and stops checking", async () => {
		api.getKeycapSet
			.mockResolvedValueOnce(pendingSet)
			.mockResolvedValue(withBaseImage({ url: PIXEL, status: ImageStatus.Approved }));
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();

		await runPollChecks();
		expect(page.getByRole('img', { name: 'Olivia' }).query()).toBeNull();
		await runPollChecks();

		await expect.element(page.getByRole('img', { name: 'Olivia' })).toBeInTheDocument();
		expect(activePolls()).toBe(0);
	});

	it("checks a new kit's photo even after the set's earlier check gave up", async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 200 }))
		);
		api.createKeycapKit.mockResolvedValue({ kitId: 'spacebars', name: 'Spacebars' });
		api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();
		giveUpPolls();
		await openOlivia();

		await page.getByRole('button', { name: '+ Add kit' }).click();
		await dialog().getByLabelText('Name', { exact: false }).fill('Spacebars');
		await userEvent.upload(
			page.elementLocator(
				document.querySelector('[role="dialog"]:last-of-type input[type="file"]')!
			),
			new File(['png'], 'kit.png', { type: 'image/png' })
		);
		await dialog().getByRole('button', { name: 'Add kit' }).click();
		await vi.waitFor(() => expect(api.setKeycapKitImage).toHaveBeenCalled());

		await vi.waitFor(() => expect(activePolls()).toBe(1));
	});

	it("doesn't let a check on a kit's old photo land on its replacement", async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 200 }))
		);
		api.setKeycapKitImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/k' } as never);
		const oldCheck = deferred<KeycapSet>();
		api.getKeycapSet.mockReturnValueOnce(oldCheck.promise).mockResolvedValue(pendingSet);
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Olivia/ })).toBeInTheDocument();
		const checks = runPollChecks();
		await openOlivia();
		await openKit('Base');
		await page.getByRole('button', { name: 'Edit kit' }).click();

		await userEvent.upload(
			page.elementLocator(
				document.querySelector('[role="dialog"]:last-of-type input[type="file"]')!
			),
			new File(['png'], 'new.png', { type: 'image/png' })
		);
		await vi.waitFor(() => expect(api.listKeycapSets).toHaveBeenCalledTimes(2));
		await settled();
		oldCheck.resolve(withBaseImage({ status: ImageStatus.Rejected, rejectionReason: 'Explicit' }));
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
