import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	Visibility,
	type KeycapSet,
	type KeycapSetInput
} from '@roguekeyboards/mykeebs-api-client';
import { lookupsApi } from '#lib/api/client.js';
import KeycapSetForm from './KeycapSetForm.svelte';
import FormWithDirty from '#lib/test-support/FormWithDirty.svelte';

vi.mock('#lib/api/client.js', () => ({
	lookupsApi: { getLookup: vi.fn() }
}));

const lookups: Record<string, string[]> = {
	keycap_profile: ['Cherry', 'SA'],
	keycap_material: ['ABS', 'PBT'],
	keycap_legend_method: ['Doubleshot', 'Dye-Sublimation', 'Blank']
};

const olivia: KeycapSet = {
	id: 's-1',
	brand: 'GMK',
	name: 'Olivia',
	profile: 'Cherry',
	material: 'ABS',
	legendMethod: 'Doubleshot',
	visibility: Visibility.Public,
	available: true
};

async function renderForm(initial?: KeycapSet) {
	const onSubmit = vi.fn();
	await render(FormWithDirty, {
		form: KeycapSetForm,
		formProps: { initial, saving: false, error: null, onSubmit, onCancel: () => {} }
	});
	return onSubmit;
}

function submitted(onSubmit: ReturnType<typeof vi.fn>): KeycapSetInput {
	expect(onSubmit).toHaveBeenCalledOnce();
	return onSubmit.mock.calls[0][0] as KeycapSetInput;
}

const legends = () => page.getByLabelText('Legends', { exact: false });
const dirty = () => page.getByTestId('dirty');

describe('KeycapSetForm.svelte', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
		vi.mocked(lookupsApi.getLookup).mockImplementation(
			async ({ category }) => ({ category, values: lookups[category] }) as never
		);
	});

	it('offers the legend methods from the lookup, with none as the default', async () => {
		await renderForm();

		await expect.element(legends()).toHaveValue('');
		await vi.waitFor(() =>
			expect(
				[...(legends().element() as HTMLSelectElement).options].map((o) => o.textContent)
			).toEqual(['—', 'Doubleshot', 'Dye-Sublimation', 'Blank'])
		);
		expect(lookupsApi.getLookup).toHaveBeenCalledWith({ category: 'keycap_legend_method' });
	});

	it('still offers profiles and materials when the legend method lookup fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.mocked(lookupsApi.getLookup).mockImplementation(async ({ category }) => {
			if (category === 'keycap_legend_method') throw new Error('unknown category');
			return { category, values: lookups[category] } as never;
		});
		await renderForm();

		const options = (label: string) =>
			[
				...(page.getByLabelText(label, { exact: false }).element() as HTMLSelectElement).options
			].map((o) => o.textContent);
		await vi.waitFor(() => expect(options('Material')).toEqual(['—', 'ABS', 'PBT']));
		expect(options('Profile')).toEqual(['—', 'Cherry', 'SA']);
		expect(options('Legends')).toEqual(['—']);
	});

	it('submits the picked legend method', async () => {
		const onSubmit = await renderForm();

		await page.getByLabelText('Brand', { exact: false }).fill('GMK');
		await page.getByLabelText('Name', { exact: false }).fill('Olivia');
		await page.getByLabelText('Material', { exact: false }).selectOptions('PBT');
		await legends().selectOptions('Dye-Sublimation');
		await page.getByRole('button', { name: 'Add keycap set' }).click();

		expect(submitted(onSubmit)).toMatchObject({ material: 'PBT', legendMethod: 'Dye-Sublimation' });
	});

	it('round-trips an existing set, keeping a legend method the lookup no longer offers', async () => {
		const onSubmit = await renderForm({ ...olivia, legendMethod: 'Hand Painted' });

		await expect.element(legends()).toHaveValue('Hand Painted');
		await expect.element(dirty()).toHaveTextContent('false');
		await page.getByRole('button', { name: 'Save changes' }).click();

		expect(submitted(onSubmit)).toEqual({
			brand: 'GMK',
			name: 'Olivia',
			profile: 'Cherry',
			material: 'ABS',
			legendMethod: 'Hand Painted',
			notes: undefined,
			visibility: Visibility.Public
		});
	});

	it('clears the legend method when the blank option is picked, marking the form dirty', async () => {
		const onSubmit = await renderForm(olivia);

		await expect.element(legends()).toHaveValue('Doubleshot');
		await legends().selectOptions('—');
		await expect.element(dirty()).toHaveTextContent('true');
		await page.getByRole('button', { name: 'Save changes' }).click();

		expect(submitted(onSubmit).legendMethod).toBeUndefined();
	});

	it('does not submit the form when Enter is pressed in a text field', async () => {
		const onSubmit = vi.fn();
		await render(KeycapSetForm, { saving: false, error: null, onSubmit, onCancel: () => {} });

		const brand = page.getByLabelText('Brand', { exact: false });
		await brand.fill('Drop');
		await brand.click();
		await userEvent.keyboard('{Enter}');

		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('marks brand and name required, and flags the empty ones after a failed save', async () => {
		await render(KeycapSetForm, {
			saving: false,
			error: null,
			onSubmit: vi.fn(),
			onCancel: () => {}
		});
		const brand = page.getByLabelText('Brand', { exact: false });
		const name = page.getByLabelText('Name', { exact: false });
		await expect.element(brand).toBeRequired();
		await expect.element(name).toBeRequired();
		await expect.element(brand).not.toBeInvalid();

		await brand.fill('GMK');
		await page.getByRole('button', { name: 'Add keycap set' }).click();

		await expect.element(name).toBeInvalid();
		await expect.element(name).toHaveAccessibleDescription('Brand and name are required.');
		await expect.element(brand).not.toBeInvalid();
	});
});
