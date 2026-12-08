import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	ResponseError,
	Visibility,
	type Switch
} from '@roguekeyboards/mykeebs-api-client';
import { buildsApi, switchesApi } from '#lib/api/client.js';
import { deferred, openDialogs, settled } from '#lib/components/test-support/deferred.js';
import WithUserContext from '#lib/components/test-support/WithUserContext.svelte';
import SwitchesPage from './+page.svelte';
import { MAX_IMAGE_BYTES } from '#lib/image-errors.js';
import {
	activePolls,
	resetPolls,
	runPollChecks
} from '#lib/components/test-support/fake-moderation-poll.js';

vi.mock('$app/state', () => import('#lib/components/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => ({ replaceState: vi.fn() }));
vi.mock(
	'#lib/moderation-poll.js',
	() => import('#lib/components/test-support/fake-moderation-poll.js')
);
vi.mock('#lib/image-resize.js', () => ({
	prepareImage: async (file: File) =>
		new File(
			[file.name === 'huge.png' ? new Uint8Array(MAX_IMAGE_BYTES + 1) : file],
			file.name.replace(/\.\w+$/, '.webp'),
			{ type: 'image/webp' }
		)
}));

vi.mock('#lib/api/client.js', () => ({
	switchesApi: {
		listSwitches: vi.fn(),
		getSwitch: vi.fn(),
		createSwitch: vi.fn(),
		updateSwitch: vi.fn(),
		deleteSwitch: vi.fn(),
		setSwitchImage: vi.fn(),
		deleteSwitchImage: vi.fn(),
		splitSwitch: vi.fn()
	},
	buildsApi: { getBuild: vi.fn(), listBuilds: vi.fn(async () => ({ items: [] })) },
	lookupsApi: {
		getLookup: vi.fn(async ({ category }: { category: string }) => ({
			values:
				category === 'switch_type'
					? ['Linear', 'Tactile']
					: category === 'switch_lube'
						? ['205g0']
						: []
		}))
	}
}));

const api = vi.mocked(switchesApi);

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

const aperol: Switch = {
	id: 'sw-1',
	brand: 'HMX',
	availableQuantity: 0,
	name: 'Aperol',
	type: 'Linear',
	visibility: Visibility.Public,
	image: { url: PIXEL }
};

function conflict(blockingBuildIds?: string[]): ResponseError {
	return new ResponseError(
		new Response(JSON.stringify({ status: 409, blocking_build_ids: blockingBuildIds }), {
			status: 409,
			headers: { 'Content-Type': 'application/problem+json' }
		})
	);
}

async function renderPage(isOwnProfile = true) {
	await render(WithUserContext, { component: SwitchesPage, isOwnProfile });
}

const dialog = () => page.getByRole('dialog').last();
const fileInput = () => page.elementLocator(document.querySelector('input[type="file"]')!);
const png = (name: string) => new File([name], name, { type: 'image/png' });

async function openAperol() {
	await page.getByRole('button', { name: /Aperol/ }).click();
	await expect.element(page.getByRole('dialog', { name: 'Aperol' })).toBeInTheDocument();
}

async function fillNewSwitch() {
	await page.getByRole('button', { name: 'Add switch' }).click();
	await dialog().getByLabelText('Brand', { exact: false }).fill('Gateron');
	await dialog().getByLabelText('Name', { exact: false }).fill('Oil King');
	await dialog().getByLabelText('Type', { exact: false }).selectOptions('Linear');
}

beforeEach(() => {
	vi.clearAllMocks();
	api.listSwitches.mockResolvedValue({ items: [aperol] });
	api.getSwitch.mockResolvedValue(aperol);
});

afterEach(() => {
	vi.unstubAllGlobals();
	resetPolls();
});

describe('switches page', () => {
	it('lists the switches and lets the owner add one', async () => {
		await renderPage();

		await expect.element(page.getByRole('button', { name: /Aperol/ })).toMatchTextContent('Linear');
		await expect.element(page.getByRole('button', { name: 'Add switch' })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Price' })).toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Visibility' })).toBeInTheDocument();
	});

	it('filters to the switches with at least the typed number free, for visitors too', async () => {
		api.listSwitches.mockResolvedValue({
			items: [
				{ ...aperol, availableQuantity: 90 },
				{ ...aperol, id: 'sw-2', name: 'Oil King', availableQuantity: 40 }
			]
		});
		await renderPage(false);
		await expect.element(page.getByRole('button', { name: /Oil King/ })).toBeInTheDocument();

		await page.getByRole('button', { name: 'Filter' }).click();
		await userEvent.type(page.getByRole('combobox', { name: 'Filter' }), 'available:70{Enter}');

		await expect
			.element(page.getByRole('button', { name: 'Remove filter available: 70' }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Oil King/ })).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: /Aperol/ })).toBeInTheDocument();
	});

	it('hides adding, editing, deleting, and private sorts from visitors', async () => {
		await renderPage(false);
		await openAperol();

		await expect.element(page.getByRole('button', { name: 'Add switch' })).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('option', { name: 'Price' })).not.toBeInTheDocument();
	});

	it('lets visitors sort by order and delivery dates', async () => {
		api.listSwitches.mockResolvedValue({
			items: [
				{
					...aperol,
					purchases: [
						{ quantity: 1, orderDate: new Date('2024-05-01'), deliveryDate: new Date('2024-06-01') }
					]
				},
				{
					...aperol,
					id: 'sw-2',
					name: 'Banana',
					purchases: [
						{ quantity: 1, orderDate: new Date('2024-02-01'), deliveryDate: new Date('2024-09-01') }
					]
				}
			]
		});
		await renderPage(false);
		const cards = () => page.getByRole('button', { name: /Aperol|Banana/ });
		await expect.element(cards().first()).toMatchTextContent('Aperol');

		await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Order date');
		await expect.element(cards().first()).toMatchTextContent('Banana');

		await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Delivery date');
		await expect.element(cards().first()).toMatchTextContent('Aperol');
	});

	it('lets visitors sort by estimated delivery', async () => {
		api.listSwitches.mockResolvedValue({
			items: [
				{
					...aperol,
					purchases: [
						{ quantity: 1, orderStatus: 'Ordered', estimatedDeliveryDate: new Date('2027-06-30') }
					]
				},
				{
					...aperol,
					id: 'sw-2',
					name: 'Banana',
					purchases: [
						{ quantity: 1, orderStatus: 'Ordered', estimatedDeliveryDate: new Date('2027-03-31') }
					]
				}
			]
		});
		await renderPage(false);
		const cards = () => page.getByRole('button', { name: /Aperol|Banana/ });
		await expect.element(cards().first()).toMatchTextContent('Aperol');

		await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Estimated delivery');
		await expect.element(cards().first()).toMatchTextContent('Banana');
	});

	it('dates a restocked switch by its earliest live purchase, and shows its summary', async () => {
		api.listSwitches.mockResolvedValue({
			items: [
				{
					...aperol,
					purchases: [
						{ quantity: 1, orderDate: new Date('2024-05-01'), orderStatus: 'Delivered' },
						{ quantity: 1, orderDate: new Date('2024-01-01'), orderStatus: 'Cancelled' },
						{ quantity: 1, orderDate: new Date('2024-08-01'), orderStatus: 'Shipped' }
					],
					orderStatus: 'Shipped',
					totalCost: 42.5,
					currency: 'USD'
				},
				{
					...aperol,
					id: 'sw-2',
					name: 'Banana',
					purchases: [{ quantity: 1, orderDate: new Date('2024-03-01') }]
				}
			]
		});
		await renderPage();
		const cards = () => page.getByRole('button', { name: /Aperol|Banana/ });

		await expect.element(cards().first()).toMatchTextContent('$42.50');
		await expect.element(cards().first().getByTitle('Shipped')).toBeInTheDocument();

		await page.getByRole('combobox', { name: 'Sort by' }).selectOptions('Order date');
		await expect.element(cards().first()).toMatchTextContent('Banana');
	});

	it('opens the photo full size', async () => {
		await renderPage();
		await openAperol();

		await dialog().getByRole('button', { name: 'View full size image', exact: false }).click();

		await vi.waitFor(() =>
			expect(document.querySelector('img.select-none')?.getAttribute('src')).toBe(PIXEL)
		);
	});

	describe('adding a switch', () => {
		it('creates it, uploads the staged photo, and closes', async () => {
			const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			api.createSwitch.mockResolvedValue({
				id: 'sw-2',
				brand: 'Gateron',
				name: 'Oil King'
			} as never);
			api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
			await renderPage();

			await fillNewSwitch();
			await userEvent.upload(fileInput(), png('oil-king.png'));
			await dialog().getByRole('button', { name: 'Add switch' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.createSwitch).toHaveBeenCalledWith(
				expect.objectContaining({
					userId: 'user-1',
					switchInput: expect.objectContaining({
						brand: 'Gateron',
						name: 'Oil King',
						type: 'Linear'
					})
				})
			);
			expect(api.setSwitchImage).toHaveBeenCalledWith(
				expect.objectContaining({
					switchId: 'sw-2',
					imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
				})
			);
			expect(fetchMock).toHaveBeenCalledWith(
				'https://bucket.example/s',
				expect.objectContaining({ method: 'PUT' })
			);
			expect(api.listSwitches).toHaveBeenCalledTimes(2);
		});

		it('opens the new switch for editing when the photo upload fails', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 403 }))
			);
			api.createSwitch.mockResolvedValue({
				id: 'sw-2',
				brand: 'Gateron',
				name: 'Oil King'
			} as never);
			api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
			await renderPage();

			await fillNewSwitch();
			await userEvent.upload(fileInput(), png('oil-king.png'));
			await dialog().getByRole('button', { name: 'Add switch' }).click();

			await expect
				.element(dialog().getByRole('heading', { name: 'Edit switch' }))
				.toBeInTheDocument();
			await expect
				.element(
					dialog()
						.getByRole('alert')
						.filter({ hasText: "The switch was added, but its photo wasn't. Add it again." })
				)
				.toBeInTheDocument();
		});

		it('asks for a smaller photo, without requesting an upload, when it is over 1.5 MB', async () => {
			api.createSwitch.mockResolvedValue({
				id: 'sw-2',
				brand: 'Gateron',
				name: 'Oil King'
			} as never);
			await renderPage();

			await fillNewSwitch();
			await userEvent.upload(fileInput(), png('huge.png'));
			await dialog().getByRole('button', { name: 'Add switch' }).click();

			await expect
				.element(
					dialog().getByRole('alert').filter({
						hasText:
							"The switch was added, but its photo wasn't. It's too detailed to fit under 1.5 MB. Add a different one."
					})
				)
				.toBeInTheDocument();
			expect(api.setSwitchImage).not.toHaveBeenCalled();
		});

		it("drops the create's photo message once another photo is picked", async () => {
			const fetchMock = vi.fn(async () => new Response(null, { status: 403 }));
			vi.stubGlobal('fetch', fetchMock);
			api.createSwitch.mockResolvedValue({
				id: 'sw-2',
				brand: 'Gateron',
				name: 'Oil King'
			} as never);
			api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
			await renderPage();

			await fillNewSwitch();
			await userEvent.upload(fileInput(), png('oil-king.png'));
			await dialog().getByRole('button', { name: 'Add switch' }).click();
			const created = dialog()
				.getByRole('alert')
				.filter({ hasText: "The switch was added, but its photo wasn't." });
			await expect.element(created).toBeInTheDocument();

			fetchMock.mockImplementation(async () => new Response(null, { status: 200 }));
			await userEvent.upload(fileInput(), png('oil-king-2.png'));

			await vi.waitFor(() => expect(api.setSwitchImage).toHaveBeenCalledTimes(2));
			await expect.element(created).not.toBeInTheDocument();
		});

		it('closes and says so when uploads are unavailable', async () => {
			api.createSwitch.mockResolvedValue({
				id: 'sw-2',
				brand: 'Gateron',
				name: 'Oil King'
			} as never);
			api.setSwitchImage.mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);
			await renderPage();

			await fillNewSwitch();
			await userEvent.upload(fileInput(), png('oil-king.png'));
			await dialog().getByRole('button', { name: 'Add switch' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			await expect
				.element(
					page.getByRole('alert').filter({
						hasText:
							"The switch was added, but its photo wasn't. Uploads unavailable, try again later."
					})
				)
				.toBeInTheDocument();
		});

		it('says so when the create fails', async () => {
			api.createSwitch.mockRejectedValue(new Error('network'));
			await renderPage();

			await fillNewSwitch();
			await dialog().getByRole('button', { name: 'Add switch' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not create this switch.' }))
				.toBeInTheDocument();
		});
	});

	describe('editing a switch', () => {
		it('saves and returns to the updated switch', async () => {
			api.updateSwitch.mockResolvedValue({ ...aperol, name: 'Aperol V2' });
			await renderPage();
			await openAperol();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Aperol V2');
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(page.getByRole('dialog', { name: 'Aperol V2' })).toBeInTheDocument();
			expect(api.updateSwitch).toHaveBeenCalledWith(
				expect.objectContaining({
					switchId: 'sw-1',
					switchInput: expect.objectContaining({ name: 'Aperol V2' })
				})
			);
		});

		it('says so when the save fails', async () => {
			api.updateSwitch.mockRejectedValue(new Error('network'));
			await renderPage();
			await openAperol();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not save your changes.' }))
				.toBeInTheDocument();
		});

		it('removes the photo and refreshes the switch', async () => {
			api.deleteSwitchImage.mockResolvedValue(undefined);
			api.getSwitch.mockResolvedValue({ ...aperol, image: undefined });
			await renderPage();
			await openAperol();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Remove' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Add photo' })).toBeInTheDocument();
			expect(api.deleteSwitchImage).toHaveBeenCalledWith({ userId: 'user-1', switchId: 'sw-1' });
		});

		it("doesn't call an uploaded photo failed when reloading the switch fails", async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 200 }))
			);
			api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/t' } as never);
			await renderPage();
			await openAperol();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			api.getSwitch.mockRejectedValue(new Error('network'));
			await userEvent.upload(fileInput(), png('aperol.png'));

			await vi.waitFor(() => expect(api.getSwitch).toHaveBeenCalled());
			await expect
				.element(dialog().getByText("wasn't added", { exact: false }))
				.not.toBeInTheDocument();
		});

		it('uploads a new photo straight away and refreshes the switch', async () => {
			const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/t' } as never);
			await renderPage();
			await openAperol();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await userEvent.upload(fileInput(), png('aperol.png'));

			await vi.waitFor(() =>
				expect(api.getSwitch).toHaveBeenCalledWith({ userId: 'user-1', switchId: 'sw-1' })
			);
			expect(api.setSwitchImage).toHaveBeenCalledWith(
				expect.objectContaining({
					imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
				})
			);
			expect(fetchMock).toHaveBeenCalledWith(
				'https://bucket.example/t',
				expect.objectContaining({
					method: 'PUT',
					headers: { 'Content-Type': 'image/webp', 'If-None-Match': '*' }
				})
			);
		});
	});

	it('asks before closing a form with unsaved edits', async () => {
		await renderPage();
		await fillNewSwitch();

		await userEvent.keyboard('{Escape}');

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
			.toBeInTheDocument();
		await expect.element(dialog().getByLabelText('Name', { exact: false })).toHaveValue('Oil King');
	});

	describe('a late result for a switch that was closed', () => {
		const oilKing: Switch = {
			id: 'sw-2',
			brand: 'Gateron',
			availableQuantity: 0,
			name: 'Oil King',
			type: 'Linear',
			visibility: Visibility.Public
		};

		it("doesn't retarget the form of the switch opened since", async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
			);
			api.listSwitches.mockResolvedValue({ items: [aperol, oilKing] });
			api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
			api.updateSwitch.mockResolvedValue(oilKing);
			const refresh = deferred<Switch>();
			api.getSwitch.mockReturnValue(refresh.promise);
			await renderPage();
			await openAperol();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await userEvent.upload(fileInput(), png('a.png'));
			await vi.waitFor(() => expect(api.getSwitch).toHaveBeenCalled());
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

			await page.getByRole('button', { name: /Oil King/ }).click();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			refresh.resolve(aperol);
			await settled();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await vi.waitFor(() => expect(api.updateSwitch).toHaveBeenCalledOnce());
			expect(api.updateSwitch.mock.calls[0][0].switchId).toBe(oilKing.id);
		});

		it('stays closed when a save finishes after discarding', async () => {
			const save = deferred<Switch>();
			api.updateSwitch.mockReturnValue(save.promise);
			await renderPage();
			await openAperol();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Name', { exact: false }).fill('Aperol V2');
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'Discard' }).click();
			save.resolve(aperol);
			await settled();

			expect(openDialogs()).toBe(0);
		});

		it('stays closed when a new switch finishes after discarding, even if its photo failed', async () => {
			const create = deferred<Switch>();
			api.createSwitch.mockReturnValue(create.promise);
			api.setSwitchImage.mockRejectedValue(new Error('network'));
			await renderPage();
			await fillNewSwitch();
			await userEvent.upload(fileInput(), png('a.png'));
			await dialog().getByRole('button', { name: 'Add switch' }).click();

			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'Discard' }).click();
			create.resolve(oilKing);
			await vi.waitFor(() => expect(api.setSwitchImage).toHaveBeenCalled());
			await settled();

			expect(openDialogs()).toBe(0);
		});
	});

	describe('deleting a switch', () => {
		async function confirmDelete() {
			await dialog().getByRole('button', { name: 'Delete' }).click();
			await expect.element(page.getByText('Delete "Aperol"?')).toBeInTheDocument();
			await page.getByRole('button', { name: 'Confirm delete' }).click();
		}

		it('asks first, then deletes and closes', async () => {
			api.deleteSwitch.mockResolvedValue(undefined);
			await renderPage();
			await openAperol();

			await confirmDelete();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(api.deleteSwitch).toHaveBeenCalledWith({ userId: 'user-1', switchId: 'sw-1' });
		});

		it('names the builds that still use it', async () => {
			api.deleteSwitch.mockRejectedValue(conflict(['b-1']));
			vi.mocked(buildsApi.getBuild).mockResolvedValue({
				id: 'b-1',
				keyboard: { id: 'kb-1', brand: 'Bowl', name: 'Manta' }
			} as never);
			await renderPage();
			await openAperol();

			await confirmDelete();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'Used in: Manta. Remove it from those builds first.' })
				)
				.toBeInTheDocument();
		});

		it('says it is still used when mykeebs-api names no builds', async () => {
			api.deleteSwitch.mockRejectedValue(conflict());
			await renderPage();
			await openAperol();

			await confirmDelete();

			await expect
				.element(
					page
						.getByRole('alert')
						.filter({ hasText: 'This switch is still used by one or more builds.' })
				)
				.toBeInTheDocument();
		});

		it('reports any other failure', async () => {
			api.deleteSwitch.mockRejectedValue(new Error('network'));
			await renderPage();
			await openAperol();

			await confirmDelete();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not delete this switch.' }))
				.toBeInTheDocument();
		});
	});
});

describe('switches page image moderation', () => {
	it("doesn't let a check on the old photo land on its replacement", async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 200 }))
		);
		api.listSwitches
			.mockResolvedValueOnce({
				items: [{ ...aperol, image: { url: PIXEL, status: ImageStatus.Pending } }]
			})
			.mockResolvedValue({
				items: [{ ...aperol, image: { url: PIXEL, status: ImageStatus.Approved } }]
			});
		api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
		let resolveOld: (sw: Switch) => void = () => {};
		api.getSwitch
			.mockImplementationOnce(() => new Promise<Switch>((resolve) => (resolveOld = resolve)))
			.mockResolvedValue({ ...aperol, image: { url: PIXEL, status: ImageStatus.Approved } });
		await renderPage();
		await openAperol();
		await dialog().getByRole('button', { name: 'Edit' }).click();

		await userEvent.upload(fileInput(), png('new.png'));
		await vi.waitFor(() => expect(api.getSwitch).toHaveBeenCalledTimes(2));
		resolveOld({ ...aperol, image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' } });
		await dialog().getByRole('button', { name: 'Close' }).click();

		await expect.element(page.getByRole('img', { name: 'Aperol' })).toBeInTheDocument();
	});

	it('re-fetches a switch with a pending photo when it is opened', async () => {
		api.listSwitches.mockResolvedValue({
			items: [{ ...aperol, image: { url: PIXEL, status: ImageStatus.Pending } }]
		});
		api.getSwitch.mockResolvedValue({
			...aperol,
			image: { url: PIXEL, status: ImageStatus.Approved }
		});
		await renderPage();
		await openAperol();

		await expect.element(dialog().getByTitle('Pending review')).not.toBeInTheDocument();
		expect(api.getSwitch).toHaveBeenCalledTimes(1);
	});
});

describe('switches page pending photos', () => {
	const pendingAperol: Switch = { ...aperol, image: { url: PIXEL, status: ImageStatus.Pending } };
	const approvedAperol: Switch = { ...aperol, image: { url: PIXEL, status: ImageStatus.Approved } };
	const rejectedAperol: Switch = {
		...aperol,
		image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
	};

	beforeEach(() => {
		api.listSwitches.mockResolvedValue({ items: [pendingAperol] });
	});

	it('shows the photo on its card once it is approved, and stops checking', async () => {
		api.getSwitch.mockResolvedValueOnce(pendingAperol).mockResolvedValue(approvedAperol);
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Aperol/ })).toBeInTheDocument();
		expect(page.getByRole('img', { name: 'Aperol' }).query()).toBeNull();

		await runPollChecks();
		expect(page.getByRole('img', { name: 'Aperol' }).query()).toBeNull();
		await runPollChecks();

		await expect.element(page.getByRole('img', { name: 'Aperol' })).toBeInTheDocument();
		expect(activePolls()).toBe(0);
		expect(api.getSwitch).toHaveBeenCalledTimes(2);
	});

	it('updates the open edit form, showing why a photo was rejected', async () => {
		api.getSwitch.mockResolvedValueOnce(pendingAperol).mockResolvedValue(rejectedAperol);
		await renderPage();
		await openAperol();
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
		api.setSwitchImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/s' } as never);
		const oldCheck = deferred<Switch>();
		api.getSwitch.mockReturnValueOnce(oldCheck.promise).mockResolvedValue(pendingAperol);
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Aperol/ })).toBeInTheDocument();
		const checks = runPollChecks();
		await openAperol();
		await dialog().getByRole('button', { name: 'Edit' }).click();

		await userEvent.upload(fileInput(), png('new.png'));
		await vi.waitFor(() => expect(api.listSwitches).toHaveBeenCalledTimes(2));
		await settled();
		oldCheck.resolve(rejectedAperol);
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

	it('stops checking when the page is left', async () => {
		const { unmount } = await render(WithUserContext, {
			component: SwitchesPage,
			isOwnProfile: true
		});
		await expect.element(page.getByRole('button', { name: /Aperol/ })).toBeInTheDocument();
		expect(activePolls()).toBe(1);

		await unmount();

		expect(activePolls()).toBe(0);
	});
});

describe('switches page mods', () => {
	const delivered: Switch = {
		...aperol,
		availableQuantity: 90,
		purchases: [{ vendor: 'Divinikey', quantity: 90, orderStatus: 'Delivered' }]
	};

	function problem(status: number, body: object): ResponseError {
		return new ResponseError(
			new Response(JSON.stringify({ status, ...body }), {
				status,
				headers: { 'Content-Type': 'application/problem+json' }
			})
		);
	}

	async function openMods() {
		await openAperol();
		await dialog().getByRole('button', { name: 'Mods…' }).click();
		await expect
			.element(dialog().getByRole('heading', { name: 'Mods for Aperol' }))
			.toBeInTheDocument();
	}

	beforeEach(() => {
		api.listSwitches.mockResolvedValue({ items: [delivered] });
		api.getSwitch.mockResolvedValue(delivered);
	});

	it('offers Mods… only to the owner, and only once some are delivered', async () => {
		api.listSwitches.mockResolvedValue({
			items: [{ ...delivered, purchases: [{ quantity: 90, orderStatus: 'Shipped' }] }]
		});
		await renderPage();
		await openAperol();
		await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
		await expect.element(dialog().getByRole('button', { name: 'Mods…' })).not.toBeInTheDocument();
	});

	it('hides Mods… from visitors', async () => {
		await renderPage(false);
		await openAperol();
		await expect.element(dialog().getByRole('button', { name: 'Mods…' })).not.toBeInTheDocument();
	});

	it('saves mods on the switch itself when all of them were modded', async () => {
		const modded = { ...delivered, mods: { stem: { lube: '205g0' } } };
		api.updateSwitch.mockResolvedValue(modded);
		await renderPage();
		await openMods();

		await dialog().getByLabelText('Stem lube').selectOptions('205g0');
		await dialog().getByRole('button', { name: 'Save mods' }).click();

		await expect.element(page.getByRole('dialog', { name: 'Aperol' })).toBeInTheDocument();
		await expect.element(dialog().getByRole('heading', { name: 'Mods' })).toBeInTheDocument();
		expect(api.updateSwitch).toHaveBeenCalledWith({
			userId: 'user-1',
			switchId: 'sw-1',
			switchInput: expect.objectContaining({
				name: 'Aperol',
				mods: { stem: { lube: '205g0' } },
				purchases: delivered.purchases
			})
		});
		expect(api.splitSwitch).not.toHaveBeenCalled();
	});

	it('splits some off into a new switch and opens it', async () => {
		const copy: Switch = { ...delivered, id: 'sw-2', mods: { stem: { lube: '205g0' } } };
		api.splitSwitch.mockResolvedValue(copy);
		await renderPage();
		await openMods();

		await dialog().getByLabelText('How many?').fill('60');
		await dialog().getByLabelText('Stem lube').selectOptions('205g0');
		api.listSwitches.mockResolvedValue({ items: [delivered, copy] });
		await dialog().getByRole('button', { name: 'Save mods' }).click();

		await expect.element(dialog().getByRole('heading', { name: 'Mods' })).toBeInTheDocument();
		expect(api.splitSwitch).toHaveBeenCalledWith({
			userId: 'user-1',
			switchId: 'sw-1',
			switchSplitInput: {
				purchases: [{ purchase: 0, count: 60 }],
				mods: { stem: { lube: '205g0' } }
			}
		});
		await expect.element(page.getByRole('button', { name: /Aperol/ }).nth(1)).toBeInTheDocument();
	});

	it('shows why mykeebs-api refused a split', async () => {
		api.splitSwitch.mockRejectedValue(
			problem(422, { title: 'Invalid split', detail: 'Purchase 1 is not Delivered.' })
		);
		await renderPage();
		await openMods();

		await dialog().getByLabelText('How many?').fill('60');
		await dialog().getByLabelText('Stem lube').selectOptions('205g0');
		await dialog().getByRole('button', { name: 'Save mods' }).click();

		await expect
			.element(dialog().getByRole('alert'))
			.toHaveTextContent('Purchase 1 is not Delivered.');
	});

	it('reloads the switch when it changed underneath the split, keeping the mods entered', async () => {
		api.splitSwitch.mockRejectedValue(problem(409, { title: 'Conflict' }));
		api.getSwitch.mockResolvedValue({
			...delivered,
			purchases: [{ vendor: 'Divinikey', quantity: 30, orderStatus: 'Delivered' }]
		});
		await renderPage();
		await openMods();

		await dialog().getByLabelText('How many?').fill('60');
		await dialog().getByLabelText('Stem lube').selectOptions('205g0');
		await dialog().getByRole('button', { name: 'Save mods' }).click();

		await expect
			.element(dialog().getByRole('alert'))
			.toHaveTextContent(
				'This switch changed while you were modding it. Check the counts and save again.'
			);
		await expect.element(dialog().getByLabelText('How many?')).toHaveValue(30);
		await expect.element(dialog().getByLabelText('Stem lube')).toHaveValue('205g0');
		expect(api.getSwitch).toHaveBeenCalledWith({ userId: 'user-1', switchId: 'sw-1' });
	});

	it('marks a modded switch on its card', async () => {
		api.listSwitches.mockResolvedValue({
			items: [delivered, { ...delivered, id: 'sw-2', mods: { stem: { lube: '205g0' } } }]
		});
		await renderPage(false);

		const cards = page.getByRole('button', { name: /Aperol/ });
		await expect.element(cards.nth(1).getByTitle('Modded: Stem lubed 205g0')).toBeInTheDocument();
		await expect.element(cards.nth(0).getByTitle(/Modded/)).not.toBeInTheDocument();
	});
});
