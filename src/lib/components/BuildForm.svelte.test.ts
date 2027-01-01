import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { UnsupportedImageError } from '#lib/image-errors.js';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	ResponseError,
	Visibility,
	type Build
} from '@roguekeyboards/mykeebs-api-client';
import {
	artisansApi,
	ecPartsApi,
	keyboardsApi,
	keycapSetsApi,
	switchesApi
} from '#lib/api/client.js';
import { kitKey, type StaleBuildRefs } from '#lib/build-refs.js';
import { MAX_IMAGES } from '#lib/image-limit.js';
import BuildFormWithUser from '#lib/test-support/BuildFormWithUser.svelte';
import '../../routes/layout.css';

vi.mock('#lib/api/client.js', () => ({
	lookupsApi: {
		getLookup: vi.fn(async ({ category }: { category: string }) => ({
			values: category === 'build_type' ? ['MX', 'EC', 'HE', 'Alps'] : []
		}))
	},
	keyboardsApi: {
		getKeyboard: vi.fn(async () => ({ id: 'kb', brand: '', name: '' })),
		listKeyboards: vi.fn(async () => ({ items: [] }))
	},
	switchesApi: { listSwitches: vi.fn(async () => ({ items: [] })) },
	ecPartsApi: {
		listECParts: vi.fn(async () => ({
			items: [
				{ id: 'ec-d', brand: 'Deskeys', name: 'Silicone domes', partType: 'domes' },
				{ id: 'ec-s', brand: 'Keebwerk', name: 'MX sliders', partType: 'sliders' }
			]
		}))
	},
	keycapSetsApi: { listKeycapSets: vi.fn(async () => ({ items: [] })) },
	artisansApi: { listArtisans: vi.fn(async () => ({ items: [] })) }
}));

const build: Build = {
	id: 'b',
	visibility: Visibility.Private,
	keyboard: { id: 'kb', brand: 'Bowl', name: 'Manta' },
	buildType: 'MX',
	switches: [
		{
			_switch: { id: 'sw-a', brand: 'HMX', name: 'Aperol', type: 'Linear', modded: false },
			count: 70
		},
		{
			_switch: { id: 'sw-b', brand: 'Gateron', name: 'Oil King', type: 'Linear', modded: false },
			count: 4
		}
	],
	keycapSets: [
		{
			id: 'set-1',
			brand: 'GMK',
			name: '8008 2',
			kits: [
				{ kitId: 'base', name: 'Base' },
				{ kitId: 'aesthetic', name: 'Aesthetic' }
			]
		}
	]
};

async function renderForm(staleRefs: StaleBuildRefs | null) {
	await render(BuildFormWithUser, {
		formProps: {
			initial: build,
			saving: false,
			error: null,
			staleRefs,
			onSubmit: vi.fn(),
			onCancel: vi.fn()
		}
	});
}

const NOTE = 'No longer in your collection';

describe('BuildForm.svelte stale references', () => {
	it('flags only the switches and kits mykeebs-api rejected', async () => {
		await renderForm({
			keyboardId: null,
			switchIds: new Set(['sw-b']),
			ecPartIds: new Set(),
			kitKeys: new Set([kitKey('set-1', 'aesthetic')]),
			artisanIds: new Set()
		});

		const items = page.getByRole('listitem');
		await expect.element(items.filter({ hasText: 'Oil King' })).toMatchTextContent(NOTE);
		await expect.element(items.filter({ hasText: '8008 2 — Aesthetic' })).toMatchTextContent(NOTE);
		await expect.element(items.filter({ hasText: 'Aperol' })).not.toHaveTextContent(NOTE);
		await expect.element(items.filter({ hasText: '8008 2 — Base' })).not.toHaveTextContent(NOTE);
	});

	it('flags the keyboard when it is the one mykeebs-api rejected', async () => {
		await renderForm({
			keyboardId: 'kb',
			switchIds: new Set(),
			ecPartIds: new Set(),
			kitKeys: new Set(),
			artisanIds: new Set()
		});

		await expect.element(page.getByText(NOTE)).toBeInTheDocument();
	});

	it("doesn't flag a keyboard other than the rejected one", async () => {
		await renderForm({
			keyboardId: 'replaced',
			switchIds: new Set(),
			ecPartIds: new Set(),
			kitKeys: new Set(),
			artisanIds: new Set()
		});

		await expect.element(page.getByText('Manta')).toBeInTheDocument();
		await expect.element(page.getByText(NOTE)).not.toBeInTheDocument();
	});

	it('flags nothing without a stale-reference error', async () => {
		await renderForm(null);

		await expect.element(page.getByText('Manta')).toBeInTheDocument();
		await expect.element(page.getByText(NOTE)).not.toBeInTheDocument();
	});
});

describe('BuildForm.svelte pickers', () => {
	it.each([
		['keyboard', 'Change', () => keyboardsApi.listKeyboards],
		['switch', '+ Add switch', () => switchesApi.listSwitches],
		['keycap set', '+ Add keycap kit', () => keycapSetsApi.listKeycapSets]
	])('loads the %s picker a full page at a time', async (_, button, list) => {
		await renderForm(null);

		await page.getByRole('button', { name: button, exact: true }).click();

		await vi.waitFor(() =>
			expect(list()).toHaveBeenCalledWith({ userId: 'user-1', cursor: undefined, limit: 100 })
		);
	});
});

describe('BuildForm.svelte focus', () => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });

	it('returns focus to the trigger when a picker is closed', async () => {
		await renderForm(null);

		await button('+ Add switch').click();
		await button('Done').click();
		await expect.element(button('+ Add switch')).toHaveFocus();

		await button('Change').click();
		await button('Cancel').first().click();
		await expect.element(button('Change')).toHaveFocus();
	});

	it('focuses the count of a picked switch', async () => {
		vi.mocked(switchesApi.listSwitches).mockResolvedValueOnce({
			items: [{ id: 'sw-c', brand: 'Cherry', name: 'Black', type: 'Linear', availableQuantity: 1 }]
		});
		await renderForm(null);

		await button('+ Add switch').click();
		await page.getByRole('option', { name: /Black/ }).click();

		await expect.element(page.getByLabelText('Count of Black (Cherry)')).toHaveFocus();
	});

	it("moves focus to the section's add button after a row is removed", async () => {
		await renderForm(null);

		await page.getByRole('button', { name: 'Remove Aperol (HMX)' }).click();
		await expect.element(button('+ Add switch')).toHaveFocus();

		await page.getByRole('button', { name: 'Remove 8008 2 — Base' }).click();
		await expect.element(button('+ Add keycap kit')).toHaveFocus();
	});
});

describe('BuildForm.svelte cleared stabilizer price', () => {
	async function renderWithStabs(stabs: Build['stabs']) {
		const onSubmit = vi.fn();
		await render(BuildFormWithUser, {
			formProps: {
				initial: { ...build, stabs },
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit,
				onCancel: vi.fn()
			}
		});
		return onSubmit;
	}

	it('leaves the form clean once the price is typed into and cleared', async () => {
		await renderWithStabs({ name: 'Durock V2' });
		const dirty = page.getByTestId('dirty');
		const price = page.getByLabelText('Price');

		await price.fill('15');
		await expect.element(dirty).toHaveTextContent('true');
		await price.fill('');

		await expect.element(dirty).toHaveTextContent('false');
	});

	it('drops a cleared price rather than keeping the old value', async () => {
		const onSubmit = await renderWithStabs({ name: 'Durock V2', price: 15 });

		await page.getByLabelText('Price').fill('');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0].stabs?.price).toBeNullable();
	});
});

describe('BuildForm.svelte switch counts', () => {
	async function renderBuild() {
		const onSubmit = vi.fn();
		await render(BuildFormWithUser, {
			formProps: {
				initial: build,
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit,
				onCancel: vi.fn()
			}
		});
		return onSubmit;
	}

	const countFor = (label: string) => page.getByRole('spinbutton', { name: `Count of ${label}` });

	it('refuses to save a switch whose count was cleared', async () => {
		const onSubmit = await renderBuild();

		await countFor('Oil King (Gateron)').fill('');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await expect
			.element(
				page.getByRole('alert').filter({ hasText: 'Every switch needs a count of at least 1.' })
			)
			.toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
		await expect.element(countFor('Oil King (Gateron)')).toBeInvalid();
		await expect
			.element(countFor('Oil King (Gateron)'))
			.toHaveAccessibleDescription('Every switch needs a count of at least 1.');
		await expect.element(countFor('Aperol (HMX)')).not.toBeInvalid();
	});

	it('saves once every switch has a count again', async () => {
		const onSubmit = await renderBuild();

		await countFor('Oil King (Gateron)').fill('');
		await page.getByRole('button', { name: 'Save changes' }).click();
		await countFor('Oil King (Gateron)').fill('6');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0].switches).toEqual([
			{ _switch: 'sw-a', count: 70 },
			{ _switch: 'sw-b', count: 6 }
		]);
		await expect
			.element(
				page.getByRole('alert').filter({ hasText: 'Every switch needs a count of at least 1.' })
			)
			.not.toBeInTheDocument();
	});
});

describe('BuildForm.svelte switch rows', () => {
	it('names each count field after its switch and keeps the switch name visible', async () => {
		await renderForm(null);

		for (const label of ['Aperol (HMX)', 'Oil King (Gateron)']) {
			await expect
				.element(page.getByRole('spinbutton', { name: `Count of ${label}` }))
				.toBeInTheDocument();
			await expect.element(page.getByText(label)).toBeVisible();
		}
	});
});

describe('BuildForm.svelte remove buttons', () => {
	it('names each remove button after its row and removes only that row', async () => {
		await renderForm(null);

		await page.getByRole('button', { name: 'Remove Oil King (Gateron)' }).click();
		await page.getByRole('button', { name: 'Remove 8008 2 — Aesthetic' }).click();

		await expect.element(page.getByText('Oil King (Gateron)')).not.toBeInTheDocument();
		await expect.element(page.getByText('8008 2 — Aesthetic')).not.toBeInTheDocument();
		await expect.element(page.getByText('Aperol (HMX)')).toBeInTheDocument();
		await expect.element(page.getByText('8008 2 — Base')).toBeInTheDocument();
	});
});

describe('BuildForm.svelte image remove buttons', () => {
	it('numbers each image remove button and removes the right image', async () => {
		const onImageRemove = vi.fn(async () => {});
		await render(BuildFormWithUser, {
			formProps: {
				initial: {
					...build,
					images: [
						{ imageId: 'img-1', url: 'https://img.example/1.png' },
						{ imageId: 'img-2', url: 'https://img.example/2.png' }
					]
				},
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit: vi.fn(),
				onCancel: vi.fn(),
				onImageRemove
			}
		});

		await expect
			.element(page.getByRole('button', { name: 'Remove image 1 of 2' }))
			.toBeInTheDocument();
		await page.getByRole('button', { name: 'Remove image 2 of 2' }).click();

		expect(onImageRemove).toHaveBeenCalledWith('img-2');
	});
});

describe('BuildForm.svelte removing a photo', () => {
	it('says so when the removal fails, and lets you try again', async () => {
		await render(BuildFormWithUser, {
			formProps: {
				initial: { ...build, images: [{ imageId: 'img-1', url: 'https://img.example/1.png' }] },
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit: vi.fn(),
				onCancel: vi.fn(),
				onImageRemove: vi.fn().mockRejectedValue(new Error('network'))
			}
		});

		await page.getByRole('button', { name: 'Remove image 1 of 1' }).click();

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Could not remove the image.' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: 'Remove image 1 of 1' }))
			.not.toBeDisabled();
	});
});

describe('BuildForm.svelte photo limit', () => {
	const fileInput = () => page.elementLocator(document.querySelector('input[type="file"]')!);
	const jpg = (name: string) => new File([name], name, { type: 'image/jpeg' });
	const withImages = (count: number): Build => ({
		...build,
		images: Array.from({ length: count }, (_, i) => ({
			imageId: `img-${i}`,
			url: `https://img.example/${i}.png`
		}))
	});

	async function renderWith(props: Partial<Parameters<typeof BuildFormWithUser>[1]['formProps']>) {
		await render(BuildFormWithUser, {
			formProps: {
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit: vi.fn(),
				onCancel: vi.fn(),
				...props
			}
		});
	}

	it('holds Save until a photo finishes uploading', async () => {
		let finish = () => {};
		const onImageUpload = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
		await renderWith({ initial: withImages(1), onImageUpload });
		const save = page.getByRole('button', { name: 'Save changes' });

		await userEvent.upload(fileInput(), jpg('a.jpg'));
		await expect.element(save).toBeDisabled();

		finish();
		await expect.element(save).toBeEnabled();
	});

	it('says uploads are unavailable when mykeebs-api refuses with a 429', async () => {
		await renderWith({
			initial: withImages(1),
			onImageUpload: vi.fn().mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			)
		});

		await userEvent.upload(fileInput(), [jpg('a.jpg')]);

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Uploads unavailable, try again later.' }))
			.toBeInTheDocument();
	});

	it('uploads the rest of a pick past a photo in an unsupported format', async () => {
		const onImageUpload = vi.fn(async (file: File) => {
			if (file.name === 'a.heic') throw new UnsupportedImageError();
		});
		await renderWith({ initial: withImages(1), onImageUpload });
		const [a, b] = [new File(['heic'], 'a.heic', { type: 'image/heic' }), jpg('b.jpg')];

		await userEvent.upload(fileInput(), [a, b]);

		await expect
			.element(
				page.getByRole('alert').filter({
					hasText:
						"1 of 2 photos wasn't added. It's in a format this browser can't read. Add a different one."
				})
			)
			.toBeInTheDocument();
		expect(onImageUpload.mock.calls).toEqual([[a], [b]]);
	});

	it('shows pending and rejected photos as placeholders, and counts the rejected one toward the limit', async () => {
		const initial = withImages(MAX_IMAGES - 2);
		initial.images!.push(
			{ imageId: 'pending', url: 'https://img.example/p.png', status: ImageStatus.Pending },
			{ imageId: 'rejected', status: ImageStatus.Rejected, rejectionReason: 'unprocessable' }
		);
		await renderWith({ initial });

		await expect.element(page.getByRole('img', { name: 'Photo pending review' })).toBeVisible();
		expect(document.querySelector('img[src="https://img.example/p.png"]')).toBeNull();
		await expect
			.element(page.getByRole('img', { name: "Photo couldn't be processed" }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
	});

	it(`disables adding photos once there are ${MAX_IMAGES}`, async () => {
		await renderWith({ initial: withImages(MAX_IMAGES) });

		await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
		await expect
			.element(page.getByText(`Up to ${MAX_IMAGES} photos. Remove one to add another.`))
			.toBeInTheDocument();
	});

	it('uploads only the picked photos that fit, and says how many were left out', async () => {
		const onImageUpload = vi.fn(async () => {});
		await renderWith({ initial: withImages(MAX_IMAGES - 1), onImageUpload });
		const [a, b] = [jpg('a.jpg'), jpg('b.jpg')];

		await userEvent.upload(fileInput(), [a, b]);

		await expect
			.element(
				page
					.getByRole('alert')
					.filter({ hasText: `Up to ${MAX_IMAGES} photos are allowed, so 1 was not added.` })
			)
			.toBeInTheDocument();
		expect(onImageUpload.mock.calls).toEqual([[a]]);
	});

	it(`stages at most ${MAX_IMAGES} photos on a new build`, async () => {
		await renderWith({});
		const picked = Array.from({ length: MAX_IMAGES + 1 }, (_, i) => jpg(`${i}.jpg`));

		await userEvent.upload(fileInput(), picked);

		await expect
			.element(
				page
					.getByRole('alert')
					.filter({ hasText: `Up to ${MAX_IMAGES} photos are allowed, so 1 was not added.` })
			)
			.toBeInTheDocument();
		expect(page.getByAltText('Selected build').elements()).toHaveLength(MAX_IMAGES);
		await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
	});

	it('moves focus to + Add photo after a photo is removed', async () => {
		await renderWith({ initial: withImages(2), onImageRemove: vi.fn(async () => {}) });

		await page.getByRole('button', { name: 'Remove image 2 of 2' }).click();

		await expect.element(page.getByRole('button', { name: '+ Add photo' })).toHaveFocus();
	});
});

describe('BuildForm.svelte keyboard', () => {
	it('points the keyboard button at the error when no keyboard was chosen', async () => {
		await render(BuildFormWithUser, {
			formProps: {
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit: vi.fn(),
				onCancel: vi.fn()
			}
		});

		await page.getByRole('button', { name: 'Add build' }).click();

		await expect
			.element(page.getByRole('button', { name: 'Choose keyboard…' }))
			.toHaveAccessibleDescription('A keyboard is required.');
	});
});

describe('BuildForm.svelte plate and PCB', () => {
	async function renderParts(getKeyboard: () => Promise<unknown>) {
		vi.mocked(keyboardsApi.getKeyboard).mockImplementationOnce(getKeyboard as never);
		const onSubmit = vi.fn();
		await render(BuildFormWithUser, {
			formProps: {
				initial: {
					...build,
					plate: { id: 'p2', material: 'POM', color: 'Black', thickness: 1.2 },
					pcb: { id: 'c1', assembly: 'Hotswap', firmware: 'QMK' }
				},
				saving: false,
				error: null,
				onSubmit,
				onCancel: vi.fn()
			}
		});
		return onSubmit;
	}

	const plate = () => page.getByLabelText('Plate', { exact: false });
	const pcb = () => page.getByLabelText('PCB', { exact: false });

	it("offers the keyboard's parts by id, labelled to tell same-material plates apart", async () => {
		const onSubmit = await renderParts(async () => ({
			id: 'kb',
			brand: 'Bowl',
			name: 'Manta',
			plates: [
				{ id: 'p1', material: 'POM', thickness: 1.5 },
				{ id: 'p2', material: 'POM', color: 'Black', thickness: 1.2 }
			],
			pcbs: [
				{ id: 'c1', assembly: 'Hotswap', firmware: 'QMK' },
				{ id: 'c2', assembly: 'Solder', connectivity: 'Wireless' }
			]
		}));

		await expect.element(plate().getByRole('option', { name: 'POM · 1.5mm' })).toBeInTheDocument();
		await expect.element(plate()).toHaveValue('p2');
		await expect.element(pcb()).toHaveValue('c1');
		await expect.element(page.getByTestId('dirty')).toHaveTextContent('false');

		await plate().selectOptions('POM · 1.5mm');
		await pcb().selectOptions('Solder · Wireless');
		await expect.element(page.getByTestId('dirty')).toHaveTextContent('true');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0]).toMatchObject({ plate: 'p1', pcb: 'c2' });
	});

	it("keeps the build's own plate and PCB when the keyboard can't be loaded", async () => {
		const onSubmit = await renderParts(() => Promise.reject(new Error('network')));

		await expect.element(plate()).toHaveValue('p2');
		await expect.element(pcb()).toHaveValue('c1');
		await page.getByRole('button', { name: 'Save changes' }).click();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0]).toMatchObject({ plate: 'p2', pcb: 'c1' });
	});

	describe('picking a keyboard again', () => {
		const manta = {
			id: 'kb',
			brand: 'Bowl',
			name: 'Manta',
			plates: [{ id: 'p2', material: 'POM', color: 'Black', thickness: 1.2 }],
			pcbs: [{ id: 'c1', assembly: 'Hotswap', firmware: 'QMK' }]
		};
		const other = { id: 'kb-2', brand: 'Bowl', name: 'Other' };

		async function pick(name: RegExp) {
			vi.mocked(keyboardsApi.listKeyboards).mockResolvedValueOnce({
				items: [manta, other]
			} as never);
			const onSubmit = await renderParts(async () => manta);
			await expect.element(plate()).toHaveValue('p2');
			await page.getByRole('button', { name: 'Change', exact: true }).click();
			await page.getByRole('option', { name }).click();
			return onSubmit;
		}

		it('keeps the plate and PCB when it is the same keyboard', async () => {
			const onSubmit = await pick(/Manta/);

			await expect.element(plate()).toHaveValue('p2');
			await expect.element(pcb()).toHaveValue('c1');
			await expect.element(page.getByTestId('dirty')).toHaveTextContent('false');
			await page.getByRole('button', { name: 'Save changes' }).click();

			await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
			expect(onSubmit.mock.calls[0][0]).toMatchObject({ plate: 'p2', pcb: 'c1' });
		});

		it('clears them when it is a different keyboard', async () => {
			const onSubmit = await pick(/Other/);

			await expect.element(page.getByText('Other')).toBeInTheDocument();
			await page.getByRole('button', { name: 'Save changes' }).click();

			await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
			expect(onSubmit.mock.calls[0][0]).toMatchObject({ keyboard: 'kb-2' });
			expect(onSubmit.mock.calls[0][0].plate).toBeUndefined();
			expect(onSubmit.mock.calls[0][0].pcb).toBeUndefined();
		});
	});
});

describe('BuildForm.svelte EC builds', () => {
	const ecBuild: Build = {
		...build,
		buildType: 'EC',
		switches: undefined,
		ecParts: [
			{
				ecPart: { id: 'ec-d', brand: 'Deskeys', name: 'Silicone domes', partType: 'domes' },
				count: 68
			}
		]
	};

	async function renderBuild(initial: Build, staleRefs: StaleBuildRefs | null = null) {
		const onSubmit = vi.fn();
		await render(BuildFormWithUser, {
			formProps: { initial, saving: false, error: null, staleRefs, onSubmit, onCancel: vi.fn() }
		});
		return onSubmit;
	}

	const buildType = () => page.getByRole('combobox', { name: 'Build type' });
	const save = () => page.getByRole('button', { name: 'Save changes' }).click();

	it('swaps the switches for EC parts, and saves only the EC parts', async () => {
		const onSubmit = await renderBuild(build);
		await expect.element(page.getByText('Aperol (HMX)')).toBeInTheDocument();

		await buildType().selectOptions('EC');
		await expect.element(page.getByText('Aperol (HMX)')).not.toBeInTheDocument();
		await page.getByRole('button', { name: '+ Add EC part' }).click();
		await page.getByRole('option', { name: /Silicone domes/ }).click();
		await page.getByRole('spinbutton', { name: 'Count of Silicone domes (Deskeys)' }).fill('68');
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		const [input] = onSubmit.mock.calls[0];
		expect(input).toMatchObject({ buildType: 'EC', ecParts: [{ ecPart: 'ec-d', count: 68 }] });
		expect(input.switches).toBeUndefined();
	});

	it('loads the EC part picker a full page at a time, labelled with each part type', async () => {
		await renderBuild(ecBuild);

		await page.getByRole('button', { name: '+ Add EC part' }).click();

		await expect
			.element(page.getByRole('option', { name: /MX sliders/ }))
			.toMatchTextContent(/Keebwerk\W+Sliders/);
		expect(ecPartsApi.listECParts).toHaveBeenCalledWith({
			userId: 'user-1',
			cursor: undefined,
			limit: 100
		});
	});

	it('keeps the switches for a build switched away from EC and back', async () => {
		const onSubmit = await renderBuild(build);

		await buildType().selectOptions('EC');
		await buildType().selectOptions('MX');
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		const [input] = onSubmit.mock.calls[0];
		expect(input.buildType).toBe('MX');
		expect(input.switches).toHaveLength(2);
		expect(input.ecParts).toBeUndefined();
	});

	it('closes an open part picker when the build type changes', async () => {
		await renderBuild(build);

		await page.getByRole('button', { name: '+ Add switch' }).click();
		await expect.element(page.getByPlaceholder('Search switches…')).toBeInTheDocument();
		await buildType().selectOptions('EC');
		await buildType().selectOptions('MX');

		await expect.element(page.getByPlaceholder('Search switches…')).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: '+ Add switch' })).toBeInTheDocument();
	});

	it('round-trips an EC build, and is dirty only once its type or parts change', async () => {
		const onSubmit = await renderBuild(ecBuild);
		const dirty = page.getByTestId('dirty');
		const count = page.getByRole('spinbutton', { name: 'Count of Silicone domes (Deskeys)' });
		await expect.element(buildType()).toHaveValue('EC');
		await expect.element(dirty).toHaveTextContent('false');

		await count.fill('70');
		await expect.element(dirty).toHaveTextContent('true');
		await count.fill('68');
		await expect.element(dirty).toHaveTextContent('false');
		await buildType().selectOptions('HE');
		await expect.element(dirty).toHaveTextContent('true');
		await buildType().selectOptions('EC');
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0]).toMatchObject({
			buildType: 'EC',
			ecParts: [{ ecPart: 'ec-d', count: 68 }]
		});
	});

	it('refuses to save an EC part whose count was cleared', async () => {
		const onSubmit = await renderBuild(ecBuild);

		await page.getByRole('spinbutton', { name: 'Count of Silicone domes (Deskeys)' }).fill('');
		await save();

		await expect
			.element(
				page.getByRole('alert').filter({ hasText: 'Every EC part needs a count of at least 1.' })
			)
			.toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('flags an EC part mykeebs-api rejected', async () => {
		await renderBuild(ecBuild, {
			keyboardId: null,
			switchIds: new Set(),
			ecPartIds: new Set(['ec-d']),
			kitKeys: new Set(),
			artisanIds: new Set()
		});

		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Silicone domes' }))
			.toMatchTextContent(NOTE);
	});
});

describe('BuildForm.svelte modded switches', () => {
	it('marks modded switches in the picker and in the chosen switches', async () => {
		vi.mocked(switchesApi.listSwitches).mockResolvedValueOnce({
			items: [
				{ id: 'sw-a', brand: 'HMX', name: 'Aperol', type: 'Linear', availableQuantity: 0 },
				{
					id: 'sw-m',
					brand: 'HMX',
					name: 'Aperol',
					type: 'Linear',
					availableQuantity: 0,
					mods: { stem: { lube: '205g0' } }
				}
			]
		});
		await render(BuildFormWithUser, {
			formProps: {
				initial: {
					...build,
					switches: [
						{ ...build.switches![1], _switch: { ...build.switches![1]._switch, modded: true } }
					]
				},
				saving: false,
				error: null,
				staleRefs: null,
				onSubmit: vi.fn(),
				onCancel: vi.fn()
			}
		});

		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Oil King' }).getByTitle('Modded'))
			.toBeInTheDocument();

		await page.getByRole('button', { name: '+ Add switch' }).click();
		const options = page.getByRole('option', { name: /Aperol/ });
		await expect.element(options.nth(0)).not.toMatchTextContent('Modded');
		await expect.element(options.nth(1)).toMatchTextContent('Modded: Stem lubed 205g0');
		await options.nth(1).click();

		await expect
			.element(
				page
					.getByRole('listitem')
					.filter({ hasText: 'Aperol' })
					.getByTitle('Modded: Stem lubed 205g0')
			)
			.toBeInTheDocument();
	});
});

describe('BuildForm.svelte artisans', () => {
	const koi = {
		id: 'art-koi',
		maker: 'Alpha Keycaps',
		name: 'Koi',
		colorway: 'Kohaku',
		available: true,
		visibility: Visibility.Private,
		image: { imageId: 'i', url: 'https://img/koi.webp' }
	};
	const pond = {
		id: 'art-pond',
		maker: 'Jelly Key',
		name: 'Zen Pond',
		available: false,
		visibility: Visibility.Private
	};
	const olivia = {
		id: 'set-o',
		brand: 'GMK',
		name: 'Olivia',
		available: true,
		visibility: Visibility.Private,
		kits: [
			{ kitId: 'base', name: 'Base' },
			{ kitId: 'novelties', name: 'Novelties' }
		]
	};

	async function renderBuild(initial: Build, staleRefs: StaleBuildRefs | null = null) {
		const onSubmit = vi.fn();
		await render(BuildFormWithUser, {
			formProps: { initial, saving: false, error: null, staleRefs, onSubmit, onCancel: vi.fn() }
		});
		return onSubmit;
	}

	async function pickOlivia() {
		vi.mocked(keycapSetsApi.listKeycapSets).mockResolvedValueOnce({ items: [olivia] });
		await page.getByRole('button', { name: '+ Add keycap kit' }).click();
		await page.getByRole('option', { name: /Olivia/ }).click();
	}

	const save = () => page.getByRole('button', { name: 'Save changes' }).click();

	it("lists a set's artisans under its kits, and saves them apart from the kits", async () => {
		vi.mocked(artisansApi.listArtisans).mockResolvedValueOnce({ items: [koi, pond] });
		const onSubmit = await renderBuild({ ...build, keycapSets: undefined });

		await pickOlivia();

		await vi.waitFor(() =>
			expect(artisansApi.listArtisans).toHaveBeenCalledWith(
				expect.objectContaining({ userId: 'user-1', keycapSetId: 'set-o' })
			)
		);
		await expect.element(page.getByText('Artisans that go with "Olivia":')).toBeInTheDocument();
		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Alpha Keycaps · Kohaku' }))
			.toMatchTextContent('Available');
		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Zen Pond' }))
			.not.toMatchTextContent('Available');
		await page.getByRole('checkbox', { name: 'Novelties' }).click();
		await page.getByRole('checkbox', { name: /^Koi Alpha Keycaps · Kohaku/ }).click();
		await page.getByRole('button', { name: 'Add selected' }).click();
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		const [input] = onSubmit.mock.calls[0];
		expect(input.keycapKits).toEqual([{ keycapSet: 'set-o', kit: 'novelties' }]);
		expect(input.artisans).toEqual(new Set(['art-koi']));
	});

	it('adds only the checked artisans, even with no kit checked', async () => {
		vi.mocked(artisansApi.listArtisans).mockResolvedValueOnce({ items: [koi, pond] });
		const onSubmit = await renderBuild({ ...build, keycapSets: undefined });

		await pickOlivia();
		await page.getByRole('checkbox', { name: /Zen Pond/ }).click();
		await page.getByRole('button', { name: 'Add selected' }).click();
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		const [input] = onSubmit.mock.calls[0];
		expect(input.keycapKits).toBeUndefined();
		expect(input.artisans).toEqual(new Set(['art-pond']));
	});

	it("shows an artisan already on the build as added in the set's checklist", async () => {
		vi.mocked(artisansApi.listArtisans).mockResolvedValueOnce({ items: [koi, pond] });
		await renderBuild({
			...build,
			artisans: [{ id: 'art-koi', maker: 'Alpha Keycaps', name: 'Koi', colorway: 'Kohaku' }]
		});

		await pickOlivia();

		const koiBox = page.getByRole('checkbox', { name: /Koi/ });
		await expect.element(koiBox).toBeChecked();
		await expect.element(koiBox).toBeDisabled();
		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Alpha Keycaps · Kohaku' }).first())
			.toMatchTextContent('Added');
	});

	it("says so when a set's artisans can't be loaded, and still adds its kits", async () => {
		vi.mocked(artisansApi.listArtisans).mockRejectedValueOnce(new Error('offline'));
		const onSubmit = await renderBuild({ ...build, keycapSets: undefined });

		await pickOlivia();

		await expect
			.element(page.getByRole('alert').filter({ hasText: "Could not load this set's artisans." }))
			.toBeInTheDocument();
		await page.getByRole('checkbox', { name: 'Base' }).click();
		await page.getByRole('button', { name: 'Add selected' }).click();
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0].keycapKits).toEqual([{ keycapSet: 'set-o', kit: 'base' }]);
	});

	it('picks any artisan from the Artisans field, marking the available ones', async () => {
		vi.mocked(artisansApi.listArtisans).mockResolvedValueOnce({ items: [koi, pond] });
		const onSubmit = await renderBuild(build);

		await page.getByRole('button', { name: '+ Add artisan' }).click();
		await vi.waitFor(() =>
			expect(artisansApi.listArtisans).toHaveBeenCalledWith({
				userId: 'user-1',
				cursor: undefined,
				limit: 100
			})
		);
		await expect.element(page.getByRole('option', { name: /Koi/ })).toMatchTextContent('Available');
		await expect
			.element(page.getByRole('option', { name: /Zen Pond/ }))
			.not.toMatchTextContent('Available');
		await page.getByRole('option', { name: /Koi/ }).click();

		await expect
			.element(page.getByRole('button', { name: 'Remove Koi, Alpha Keycaps · Kohaku' }))
			.toBeInTheDocument();
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0].artisans).toEqual(new Set(['art-koi']));
	});

	it('keeps one entry for an artisan picked twice', async () => {
		vi.mocked(artisansApi.listArtisans).mockResolvedValue({ items: [koi, pond] });
		await renderBuild({
			...build,
			artisans: [{ id: 'art-koi', maker: 'Alpha Keycaps', name: 'Koi', colorway: 'Kohaku' }]
		});

		await page.getByRole('button', { name: '+ Add artisan' }).click();
		await expect.element(page.getByRole('option', { name: /Koi/ })).toMatchTextContent('Added');
		await expect
			.element(page.getByRole('option', { name: /Zen Pond/ }))
			.not.toMatchTextContent('Added');
		await page.getByRole('option', { name: /Koi/ }).click();

		await expect.element(page.getByRole('button', { name: /^Remove Koi/ })).toBeInTheDocument();
		expect(page.getByRole('button', { name: /^Remove Koi/ }).elements()).toHaveLength(1);
		vi.mocked(artisansApi.listArtisans).mockResolvedValue({ items: [] });
	});

	it('removes an artisan, and is dirty only once the artisans change', async () => {
		const onSubmit = await renderBuild({
			...build,
			artisans: [
				{ id: 'art-koi', maker: 'Alpha Keycaps', name: 'Koi', colorway: 'Kohaku' },
				{ id: 'art-pond', maker: 'Jelly Key', name: 'Zen Pond' }
			]
		});

		await expect.element(page.getByTestId('dirty')).toHaveTextContent('false');
		await page.getByRole('button', { name: 'Remove Zen Pond, Jelly Key' }).click();
		await expect.element(page.getByTestId('dirty')).toHaveTextContent('true');
		await expect
			.element(page.getByRole('button', { name: 'Remove Zen Pond, Jelly Key' }))
			.not.toBeInTheDocument();
		await save();

		await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
		expect(onSubmit.mock.calls[0][0].artisans).toEqual(new Set(['art-koi']));
	});

	it('flags an artisan mykeebs-api rejected', async () => {
		await renderBuild(
			{
				...build,
				artisans: [
					{ id: 'art-koi', maker: 'Alpha Keycaps', name: 'Koi' },
					{ id: 'art-pond', maker: 'Jelly Key', name: 'Zen Pond' }
				]
			},
			{
				keyboardId: null,
				switchIds: new Set(),
				ecPartIds: new Set(),
				kitKeys: new Set(),
				artisanIds: new Set(['art-pond'])
			}
		);

		const items = page.getByRole('listitem');
		await expect.element(items.filter({ hasText: 'Zen Pond' })).toMatchTextContent(NOTE);
		await expect.element(items.filter({ hasText: 'Koi' })).not.toHaveTextContent(NOTE);
	});
});

describe('BuildForm.svelte undelivered parts', () => {
	const delivered = { orderStatus: 'Delivered' };
	const ordered = { orderStatus: 'Ordered' };

	async function renderNew(buildType = 'MX') {
		await render(BuildFormWithUser, {
			formProps: {
				initial: { ...build, buildType, switches: [], keycapSets: [] },
				saving: false,
				error: null,
				onSubmit: vi.fn(),
				onCancel: vi.fn()
			}
		});
	}

	const option = (name: RegExp) => page.getByRole('option', { name });

	it('offers only keycap sets with a delivered kit, and only those kits', async () => {
		const set = { brand: 'GMK', available: false };
		vi.mocked(keycapSetsApi.listKeycapSets).mockResolvedValueOnce({
			items: [
				{
					...set,
					id: 's1',
					name: 'Fremen',
					kits: [
						{ kitId: 'base', name: 'Base', purchase: delivered },
						{ kitId: 'novelties', name: 'Novelties', purchase: ordered }
					]
				},
				{
					...set,
					id: 's2',
					name: 'Olivia',
					kits: [{ kitId: 'b', name: 'Base', purchase: ordered }]
				},
				{ ...set, id: 's3', name: 'Untracked', kits: [{ kitId: 'b', name: 'Base' }] }
			]
		});
		vi.mocked(artisansApi.listArtisans).mockResolvedValueOnce({
			items: [
				{ id: 'a1', maker: 'Jelly Key', name: 'Koi', available: true, purchase: delivered },
				{ id: 'a2', maker: 'Jelly Key', name: 'Crane', available: false, purchase: ordered }
			]
		});
		await renderNew();
		await page.getByRole('button', { name: '+ Add keycap kit' }).click();

		await expect.element(option(/Untracked/)).toBeInTheDocument();
		await expect.element(option(/Olivia/)).not.toBeInTheDocument();
		await option(/Fremen/).click();

		await expect.element(page.getByRole('checkbox', { name: 'Base' })).toBeInTheDocument();
		await expect.element(page.getByRole('checkbox', { name: 'Novelties' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('checkbox', { name: /Koi/ })).toBeInTheDocument();
		await expect.element(page.getByRole('checkbox', { name: /Crane/ })).not.toBeInTheDocument();
	});

	it('leaves out undelivered switches, and says so when they are all that matches', async () => {
		vi.mocked(switchesApi.listSwitches).mockResolvedValueOnce({
			items: [
				{ id: 's1', brand: 'HMX', name: 'Aperol', purchases: [ordered, delivered] },
				{ id: 's2', brand: 'HMX', name: 'Yogurt', purchases: [ordered] }
			]
		} as never);
		await renderNew();
		await page.getByRole('button', { name: '+ Add switch' }).click();

		await expect.element(option(/Aperol/)).toBeInTheDocument();
		await expect.element(option(/Yogurt/)).not.toBeInTheDocument();

		await page.getByRole('combobox', { name: 'Search switches' }).fill('yogurt');
		await expect.element(page.getByText('No delivered matches.')).toBeInTheDocument();
	});

	it('leaves out undelivered EC parts', async () => {
		vi.mocked(ecPartsApi.listECParts).mockResolvedValueOnce({
			items: [
				{ id: 'e1', brand: 'Deskeys', name: 'Domes', partType: 'domes', purchases: [delivered] },
				{ id: 'e2', brand: 'Deskeys', name: 'Rings', partType: 'rings', purchases: [ordered] }
			]
		} as never);
		await renderNew('EC');
		await page.getByRole('button', { name: '+ Add EC part' }).click();

		await expect.element(option(/Domes/)).toBeInTheDocument();
		await expect.element(option(/Rings/)).not.toBeInTheDocument();
	});

	it('leaves out undelivered artisans', async () => {
		vi.mocked(artisansApi.listArtisans).mockResolvedValueOnce({
			items: [
				{ id: 'a1', maker: 'Jelly Key', name: 'Koi', available: true, purchase: delivered },
				{ id: 'a2', maker: 'Jelly Key', name: 'Crane', available: false, purchase: ordered }
			]
		});
		await renderNew();
		await page.getByRole('button', { name: '+ Add artisan' }).click();

		await expect.element(option(/Koi/)).toBeInTheDocument();
		await expect.element(option(/Crane/)).not.toBeInTheDocument();
	});
});
