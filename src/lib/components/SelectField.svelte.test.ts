import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { lookupsApi } from '#lib/api/client.js';
import SelectField from './SelectField.svelte';

vi.mock('#lib/api/client.js', () => ({ lookupsApi: { getLookup: vi.fn() } }));

const optionTexts = () =>
	[...(page.getByLabelText('Material').element() as HTMLSelectElement).options].map(
		(o) => o.textContent
	);

describe('SelectField.svelte', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
		vi.mocked(lookupsApi.getLookup).mockResolvedValue({
			category: 'deskmat_material',
			values: ['Cloth', 'Rubber']
		} as never);
	});

	it("loads its category's values, keeping a saved value the lookup no longer has", async () => {
		await render(SelectField, {
			label: 'Material',
			name: 'material',
			category: 'deskmat_material',
			value: 'Suede'
		});

		await vi.waitFor(() => expect(optionTexts()).toEqual(['—', 'Suede', 'Cloth', 'Rubber']));
		await expect.element(page.getByLabelText('Material')).toHaveValue('Suede');
		expect(lookupsApi.getLookup).toHaveBeenCalledWith({ category: 'deskmat_material' });
	});

	it('lists given options under their labels, behind a placeholder', async () => {
		await render(SelectField, {
			label: 'Material',
			name: 'material',
			options: ['pom', 'upe'],
			optionLabel: (option: string) => option.toUpperCase(),
			placeholder: 'Pick one…',
			placeholderDisabled: true,
			value: ''
		});

		await expect.element(page.getByRole('option', { name: 'Pick one…' })).toBeDisabled();
		expect(optionTexts()).toEqual(['Pick one…', 'POM', 'UPE']);
		expect(lookupsApi.getLookup).not.toHaveBeenCalled();
	});
});
