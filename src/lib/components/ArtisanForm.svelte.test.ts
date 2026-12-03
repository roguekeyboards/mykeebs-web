import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	Visibility,
	type Artisan,
	type ArtisanInput
} from '@roguekeyboards/mykeebs-api-client';
import { keycapSetsApi, lookupsApi } from '#lib/api/client.js';
import ArtisanForm from './ArtisanForm.svelte';
import FormWithDirty from './test-support/FormWithDirty.svelte';

vi.mock('#lib/api/client.js', () => ({
	lookupsApi: { getLookup: vi.fn() },
	keycapSetsApi: { listKeycapSets: vi.fn() }
}));

const lookups: Record<string, string[]> = {
	keycap_size: ['1U', '1.25U', '2.25U'],
	keycap_profile: ['Cherry/CYL', 'SA', 'DSA'],
	keycap_row: ['R1', 'R2', 'R3'],
	artisan_material: ['Resin', 'Brass'],
	vendor: ['Jelly Key', 'NovelKeys'],
	order_status: ['Planned', 'Ordered', 'Delivered']
};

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
	material: 'Wood',
	keycapSet: { id: 'set-gone', brand: 'GMK', name: 'Olivia' },
	purchase: { vendor: 'Jelly Key', price: 90, orderStatus: 'Delivered' },
	notes: 'Escape key.',
	visibility: Visibility.Public,
	image: { url: PIXEL }
};

async function renderForm(props: Partial<Parameters<typeof ArtisanForm>[1]> = {}) {
	const mocks = { onSubmit: vi.fn(), onCancel: vi.fn() };
	await render(FormWithDirty, {
		form: ArtisanForm,
		formProps: { userId: 'user-1', saving: false, error: null, ...mocks, ...props }
	});
	return mocks;
}

async function submit(name = 'Add artisan') {
	await page.getByRole('button', { name }).click();
}

function submitted(onSubmit: ReturnType<typeof vi.fn>): [ArtisanInput, File | undefined] {
	expect(onSubmit).toHaveBeenCalledOnce();
	return onSubmit.mock.calls[0] as [ArtisanInput, File | undefined];
}

async function fillRequired() {
	await page.getByLabelText('Maker', { exact: false }).fill('Jelly Key');
	await page.getByLabelText('Name', { exact: false }).fill('Koi');
}

const field = (label: string) => page.getByLabelText(label, { exact: false });
const keycapSet = () => field('Keycap set');
const dirty = () => page.getByTestId('dirty');
const fileInput = () => page.elementLocator(document.querySelector('input[type="file"]')!);
const png = (name: string) => new File(['png'], name, { type: 'image/png' });

const optionsOf = (label: string) =>
	[...(field(label).element() as HTMLSelectElement).options].map((o) => o.textContent);

describe('ArtisanForm.svelte', () => {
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

	it('requires a maker and name', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Name', { exact: false }).fill('Koi');
		await submit();

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Maker and name are required.' }))
			.toBeInTheDocument();
		await expect.element(page.getByLabelText('Maker', { exact: false })).toBeInvalid();
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('submits a minimal artisan trimmed, private, and with nothing else set', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('Maker', { exact: false }).fill(' Jelly Key ');
		await page.getByLabelText('Name', { exact: false }).fill('Koi  ');
		await submit();

		expect(submitted(onSubmit)).toEqual([
			{
				maker: 'Jelly Key',
				name: 'Koi',
				colorway: undefined,
				size: undefined,
				profile: undefined,
				row: undefined,
				material: undefined,
				keycapSetId: undefined,
				purchase: undefined,
				notes: undefined,
				visibility: Visibility.Private
			},
			undefined
		]);
	});

	it('offers each lookup as a closed list, with row left free of the profile', async () => {
		await renderForm();

		await vi.waitFor(() => expect(optionsOf('Size')).toEqual(['—', '1U', '1.25U', '2.25U']));
		expect(optionsOf('Profile')).toEqual(['—', 'Cherry/CYL', 'SA', 'DSA']);
		expect(optionsOf('Row')).toEqual(['—', 'R1', 'R2', 'R3']);
		expect(optionsOf('Material')).toEqual(['—', 'Resin', 'Brass']);

		await field('Profile').selectOptions('DSA');
		await expect.element(field('Row')).toBeEnabled();
		await expect.element(field('Row')).toHaveValue('');
	});

	it('submits every field it was given', async () => {
		const { onSubmit } = await renderForm();

		await fillRequired();
		await page.getByRole('radio', { name: 'Public' }).click();
		await field('Colorway').fill(' Ocean ');
		await vi.waitFor(() => expect(optionsOf('Size')).toContain('2.25U'));
		await field('Size').selectOptions('2.25U');
		await field('Profile').selectOptions('SA');
		await field('Row').selectOptions('R3');
		await field('Material').selectOptions('Brass');
		await keycapSet().selectOptions('SA Bliss');
		await page.getByText(/^Purchase —/).click();
		await page.getByLabelText('Vendor', { exact: false }).selectOptions('NovelKeys');
		await page.getByLabelText('Price', { exact: false }).fill('120');
		await page.getByLabelText('Notes').fill(' Spacebar ');
		await submit();

		expect(submitted(onSubmit)[0]).toEqual({
			maker: 'Jelly Key',
			name: 'Koi',
			colorway: 'Ocean',
			size: '2.25U',
			profile: 'SA',
			row: 'R3',
			material: 'Brass',
			keycapSetId: 'set-2',
			purchase: { vendor: 'NovelKeys', price: 120 },
			notes: 'Spacebar',
			visibility: Visibility.Public
		});
	});

	it("offers the owner's keycap sets by name, with none as the default", async () => {
		await renderForm();

		await expect.element(keycapSet()).toHaveValue('');
		await vi.waitFor(() =>
			expect(optionsOf('Keycap set')).toEqual(['None', 'GMK Botanical', 'SA Bliss'])
		);
		expect(keycapSetsApi.listKeycapSets).toHaveBeenCalledWith(
			expect.objectContaining({ userId: 'user-1' })
		);
	});

	it('round-trips an existing artisan, keeping a set and material the lists no longer offer', async () => {
		const { onSubmit } = await renderForm({ initial: koi });

		await expect.element(page.getByRole('heading', { name: 'Edit artisan' })).toBeInTheDocument();
		await expect.element(keycapSet()).toHaveValue('set-gone');
		await expect.element(field('Material')).toHaveValue('Wood');
		await submit('Save changes');

		expect(submitted(onSubmit)[0]).toEqual({
			maker: 'Jelly Key',
			name: 'Koi',
			colorway: 'Ocean',
			size: '1U',
			profile: 'SA',
			row: 'R1',
			material: 'Wood',
			keycapSetId: 'set-gone',
			purchase: { vendor: 'Jelly Key', price: 90, orderStatus: 'Delivered' },
			notes: 'Escape key.',
			visibility: Visibility.Public
		});
	});

	it('starts on the keycap set it was given, without counting as an edit', async () => {
		const { onSubmit } = await renderForm({ keycapSetId: 'set-1' });

		await vi.waitFor(() => expect(optionsOf('Keycap set')).toContain('GMK Botanical'));
		await expect.element(keycapSet()).toHaveValue('set-1');
		await expect.element(dirty()).toHaveTextContent('false');
		await fillRequired();
		await submit();

		expect(submitted(onSubmit)[0].keycapSetId).toBe('set-1');
	});

	it('unlinks the keycap set when None is picked', async () => {
		const { onSubmit } = await renderForm({ initial: koi });

		await keycapSet().selectOptions('None');
		await submit('Save changes');

		expect(submitted(onSubmit)[0].keycapSetId).toBeUndefined();
	});

	it('says so when the keycap sets do not load, and still saves', async () => {
		vi.mocked(keycapSetsApi.listKeycapSets).mockRejectedValue(new Error('down'));
		const { onSubmit } = await renderForm({ initial: koi });

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Could not load your keycap sets.' }))
			.toBeInTheDocument();
		await submit('Save changes');

		expect(submitted(onSubmit)[0].keycapSetId).toBe('set-gone');
	});

	describe('dirty', () => {
		it('starts clean, turns dirty on an edit, and clean again when it is undone', async () => {
			await renderForm({ initial: koi });

			await expect.element(dirty()).toHaveTextContent('false');
			await field('Colorway').fill('Sunset');
			await expect.element(dirty()).toHaveTextContent('true');
			await field('Colorway').fill('Ocean');
			await expect.element(dirty()).toHaveTextContent('false');
		});

		it('turns dirty when a photo is staged', async () => {
			await renderForm();

			await userEvent.upload(fileInput(), png('a.png'));

			await expect.element(dirty()).toHaveTextContent('true');
		});
	});

	describe('photo', () => {
		it('stages one picked photo on a new artisan, replacing it on a second pick', async () => {
			const { onSubmit } = await renderForm();

			await userEvent.upload(fileInput(), png('a.png'));
			await expect.element(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
			await userEvent.upload(fileInput(), png('b.png'));
			await fillRequired();
			await submit();

			expect(submitted(onSubmit)[1]?.name).toBe('b.png');
		});

		it('drops the staged photo when it is removed', async () => {
			const { onSubmit } = await renderForm();

			await userEvent.upload(fileInput(), png('a.png'));
			await page.getByRole('button', { name: 'Remove' }).click();
			await fillRequired();
			await submit();

			expect(submitted(onSubmit)[1]).toBeUndefined();
			await expect.element(page.getByRole('button', { name: 'Add photo' })).toBeVisible();
		});

		it('uploads a photo picked for an existing artisan straight away', async () => {
			const onImageUpload = vi.fn(async () => {});
			await renderForm({ initial: koi, onImageUpload });
			const a = png('a.png');

			await userEvent.upload(fileInput(), a);

			await vi.waitFor(() => expect(onImageUpload).toHaveBeenCalledWith(a));
		});

		it('removes the existing photo', async () => {
			const onImageRemove = vi.fn(async () => {});
			await renderForm({ initial: koi, onImageRemove });

			await page.getByRole('button', { name: 'Remove' }).click();

			expect(onImageRemove).toHaveBeenCalledOnce();
		});

		it('shows a rejected photo by its reason, and offers to remove or replace it', async () => {
			await renderForm({
				initial: {
					...koi,
					image: { status: ImageStatus.Rejected, rejectionReason: 'Explicit' }
				}
			});

			await expect
				.element(page.getByRole('img', { name: 'Photo removed by moderation: Explicit' }))
				.toBeInTheDocument();
			await expect.element(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
			await expect.element(page.getByRole('button', { name: 'Remove' })).toBeVisible();
		});
	});
});
