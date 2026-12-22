import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { Visibility, type Deskmat, type DeskmatInput } from '@roguekeyboards/mykeebs-api-client';
import { keycapSetsApi, lookupsApi } from '#lib/api/client.js';
import { MAX_IMAGES } from '#lib/image-limit.js';
import DeskmatForm from './DeskmatForm.svelte';
import FormWithDirty from '#lib/test-support/FormWithDirty.svelte';
import { png } from '#lib/test-support/fixtures.js';

vi.mock('#lib/api/client.js', () => ({
	lookupsApi: { getLookup: vi.fn() },
	keycapSetsApi: { listKeycapSets: vi.fn() }
}));

const lookups: Record<string, string[]> = {
	deskmat_material: ['Cloth', 'Cork', 'Leather'],
	vendor: ['CannonKeys', 'NovelKeys'],
	order_status: ['Planned', 'Ordered', 'Delivered']
};

const olivia: Deskmat = {
	id: 'd-1',
	brand: 'GMK',
	name: 'Olivia Deskpad',
	widthMm: 900,
	heightMm: 400,
	thicknessMm: 4,
	material: 'Suede',
	stitchedEdges: true,
	keycapSet: { id: 'set-gone', brand: 'GMK', name: 'Olivia' },
	purchase: { vendor: 'NovelKeys', price: 30, orderStatus: 'Delivered' },
	notes: 'Pairs with the base kit.',
	visibility: Visibility.Public,
	images: [{ imageId: 'img-1', url: 'https://img.example/1.png' }]
};

async function renderForm(props: Partial<Parameters<typeof DeskmatForm>[1]> = {}) {
	const mocks = { onSubmit: vi.fn(), onCancel: vi.fn() };
	await render(FormWithDirty, {
		form: DeskmatForm,
		formProps: { userId: 'user-1', saving: false, error: null, ...mocks, ...props }
	});
	return mocks;
}

async function submit(name = 'Add deskmat') {
	await page.getByRole('button', { name }).click();
}

function submitted(onSubmit: ReturnType<typeof vi.fn>): [DeskmatInput, File[] | undefined] {
	expect(onSubmit).toHaveBeenCalledOnce();
	return onSubmit.mock.calls[0].slice(0, 2) as [DeskmatInput, File[] | undefined];
}

async function fillRequired() {
	await page.getByLabelText('Brand', { exact: false }).fill('GMK');
	await page.getByLabelText('Name', { exact: false }).fill('Olivia Deskpad');
}

const keycapSet = () => page.getByLabelText('Matching keycap set', { exact: false });
const dirty = () => page.getByTestId('dirty');

function fileInput() {
	return page.elementLocator(document.querySelector('input[type="file"]')!);
}

describe('DeskmatForm.svelte', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
		vi.mocked(lookupsApi.getLookup).mockImplementation(
			async ({ category }) => ({ category, values: lookups[category] }) as never
		);
		vi.mocked(keycapSetsApi.listKeycapSets).mockReset();
		vi.mocked(keycapSetsApi.listKeycapSets).mockResolvedValue({
			items: [
				{ id: 'set-2', brand: 'SA', name: 'Bliss', available: true },
				{ id: 'set-1', brand: 'GMK', name: 'Botanical', available: true }
			]
		});
	});

	it('requires a brand and name', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Brand', { exact: false }).fill('GMK');
		await submit();

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Brand and name are required.' }))
			.toBeInTheDocument();
		await expect.element(page.getByLabelText('Name', { exact: false })).toBeInvalid();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('submits a minimal deskmat trimmed, private, and with nothing else set', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Brand', { exact: false }).fill('  GMK ');
		await page.getByLabelText('Name', { exact: false }).fill(' Olivia Deskpad  ');
		await submit();

		expect(submitted(onSubmit)).toEqual([
			{
				brand: 'GMK',
				name: 'Olivia Deskpad',
				widthMm: undefined,
				heightMm: undefined,
				thicknessMm: undefined,
				material: undefined,
				stitchedEdges: undefined,
				keycapSetId: undefined,
				purchase: undefined,
				notes: undefined,
				visibility: Visibility.Private
			},
			undefined
		]);
	});

	it('submits every field it was given', async () => {
		const { onSubmit } = await renderForm();

		await fillRequired();
		await page.getByRole('radio', { name: 'Public' }).click();
		await page.getByLabelText('Width (mm)').fill('900');
		await page.getByLabelText('Height (mm)').fill('400');
		await page.getByLabelText('Thickness (mm)').fill('3.5');
		await page.getByLabelText('Material', { exact: false }).selectOptions('Cork');
		await page.getByLabelText('Stitched edges', { exact: false }).selectOptions('No');
		await keycapSet().selectOptions('SA Bliss');
		await page.getByText(/^Purchase —/).click();
		await page.getByLabelText('Vendor', { exact: false }).selectOptions('CannonKeys');
		await page.getByLabelText('Price', { exact: false }).fill('35');
		await page.getByLabelText('Notes').fill(' Matches the alphas ');
		await submit();

		const [input] = submitted(onSubmit);
		expect(input).toEqual({
			brand: 'GMK',
			name: 'Olivia Deskpad',
			widthMm: 900,
			heightMm: 400,
			thicknessMm: 3.5,
			material: 'Cork',
			stitchedEdges: false,
			keycapSetId: 'set-2',
			purchase: { vendor: 'CannonKeys', price: 35 },
			notes: 'Matches the alphas',
			visibility: Visibility.Public
		});
	});

	it("offers the owner's keycap sets by name, with none as the default", async () => {
		await renderForm();

		await expect.element(keycapSet()).toHaveValue('');
		await vi.waitFor(() =>
			expect(
				[...(keycapSet().element() as HTMLSelectElement).options].map((o) => o.textContent)
			).toEqual(['None', 'GMK Botanical', 'SA Bliss'])
		);
		expect(keycapSetsApi.listKeycapSets).toHaveBeenCalledWith(
			expect.objectContaining({ userId: 'user-1' })
		);
	});

	it('round-trips an existing deskmat, keeping a set and material the lists no longer offer', async () => {
		const { onSubmit } = await renderForm({ initial: olivia });

		await expect.element(page.getByRole('heading', { name: 'Edit deskmat' })).toBeInTheDocument();
		await expect.element(keycapSet()).toHaveValue('set-gone');
		await expect.element(page.getByLabelText('Material', { exact: false })).toHaveValue('Suede');
		await expect
			.element(page.getByLabelText('Stitched edges', { exact: false }))
			.toHaveValue('yes');
		await expect.element(page.getByText('— NovelKeys · Delivered')).toBeVisible();
		await submit('Save changes');

		const [input] = submitted(onSubmit);
		expect(input).toEqual({
			brand: 'GMK',
			name: 'Olivia Deskpad',
			widthMm: 900,
			heightMm: 400,
			thicknessMm: 4,
			material: 'Suede',
			stitchedEdges: true,
			keycapSetId: 'set-gone',
			purchase: { vendor: 'NovelKeys', price: 30, orderStatus: 'Delivered' },
			notes: 'Pairs with the base kit.',
			visibility: Visibility.Public
		});
	});

	it('unlinks the keycap set when None is picked', async () => {
		const { onSubmit } = await renderForm({ initial: olivia });

		await keycapSet().selectOptions('None');
		await submit('Save changes');

		expect(submitted(onSubmit)[0].keycapSetId).toBeUndefined();
	});

	it('clears dimensions that are emptied', async () => {
		const { onSubmit } = await renderForm({ initial: olivia });

		await page.getByLabelText('Width (mm)').clear();
		await submit('Save changes');

		expect(submitted(onSubmit)[0]).toMatchObject({ widthMm: undefined, heightMm: 400 });
	});

	it('refuses a size of zero', async () => {
		const { onSubmit } = await renderForm();

		await fillRequired();
		await page.getByLabelText('Thickness (mm)').fill('0');
		await submit();

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Thickness must be more than 0' }))
			.toBeInTheDocument();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('says so when the keycap sets do not load, and still saves', async () => {
		vi.mocked(keycapSetsApi.listKeycapSets).mockRejectedValue(new Error('down'));
		const { onSubmit } = await renderForm({ initial: olivia });

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Could not load your keycap sets.' }))
			.toBeInTheDocument();
		await submit('Save changes');

		expect(submitted(onSubmit)[0].keycapSetId).toBe('set-gone');
	});

	describe('dirty', () => {
		it('starts clean for an existing deskmat', async () => {
			await renderForm({ initial: olivia });

			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('turns dirty on an edit and clean again when it is undone', async () => {
			await renderForm({ initial: olivia });

			await page.getByLabelText('Height (mm)').fill('450');
			await expect.element(dirty()).toHaveTextContent('true');
			await page.getByLabelText('Height (mm)').fill('400');
			await expect.element(dirty()).toHaveTextContent('false');

			await keycapSet().selectOptions('GMK Botanical');
			await expect.element(dirty()).toHaveTextContent('true');
		});

		it('turns dirty when photos are reordered and clean again when they are moved back', async () => {
			await renderForm({
				initial: { ...olivia, images: [{ imageId: 'img-1' }, { imageId: 'img-2' }] }
			});

			await page.getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await expect.element(dirty()).toHaveTextContent('true');
			await page.getByRole('button', { name: 'Move image 1 of 2 later' }).click();
			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('turns dirty when a photo is staged', async () => {
			await renderForm();

			await userEvent.upload(fileInput(), [png('a.png')]);

			await expect.element(dirty()).toHaveTextContent('true');
		});
	});

	describe('photos', () => {
		it('stages picked photos on a new deskmat and submits them with it', async () => {
			const { onSubmit } = await renderForm();

			await userEvent.upload(fileInput(), [png('a.png'), png('b.png')]);
			await page.getByRole('button', { name: 'Remove image 1 of 2' }).click();
			await fillRequired();
			await submit();

			expect(submitted(onSubmit)[1]?.map((f) => f.name)).toEqual(['b.png']);
		});

		it(`stops at ${MAX_IMAGES} photos`, async () => {
			await renderForm({
				initial: {
					...olivia,
					images: Array.from({ length: MAX_IMAGES }, (_, i) => ({
						imageId: `img-${i}`,
						url: `https://img.example/${i}.png`
					}))
				}
			});

			await expect.element(page.getByRole('button', { name: '+ Add photo' })).toBeDisabled();
		});

		it('uploads a photo picked for an existing deskmat straight away', async () => {
			const onImageUpload = vi.fn(async () => {});
			await renderForm({ initial: olivia, onImageUpload });
			const a = png('a.png');

			await userEvent.upload(fileInput(), [a]);

			await vi.waitFor(() => expect(onImageUpload).toHaveBeenCalledWith(a));
		});

		it('removes an existing photo', async () => {
			const onImageRemove = vi.fn(async () => {});
			await renderForm({ initial: olivia, onImageRemove });

			await page.getByRole('button', { name: 'Remove image 1 of 1' }).click();

			expect(onImageRemove).toHaveBeenCalledWith('img-1');
		});
	});
});
