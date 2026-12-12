import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Build, Switch } from '@roguekeyboards/mykeebs-api-client';
import { lookupsApi } from '#lib/api/client.js';
import SwitchModsForm from './SwitchModsForm.svelte';
import FormWithDirty from '#lib/test-support/FormWithDirty.svelte';

vi.mock('#lib/api/client.js', () => ({ lookupsApi: { getLookup: vi.fn() } }));

const lookups: Record<string, string[]> = {
	switch_film_brand: ['Deskeys', 'TX'],
	switch_film_material: ['PC', 'PET'],
	switch_material: ['POM', 'UPE'],
	switch_spring_material: ['Stainless steel'],
	switch_lube: ['205g0', '105']
};

const yellows: Switch = {
	id: 'sw-1',
	brand: 'Gateron',
	name: 'Yellow',
	type: 'Linear',
	availableQuantity: 3,
	purchases: [
		{
			vendor: 'Divinikey',
			quantity: 70,
			orderStatus: 'Delivered',
			deliveryDate: new Date('2025-03-10T12:00:00Z')
		}
	]
};

const ref = { id: 'sw-1', brand: 'Gateron', name: 'Yellow', type: 'Linear', modded: false };
const athena = { id: 'kb-1', brand: 'NyxKeys', name: 'Athena' };
const oldBuild: Build = {
	id: 'b-1',
	keyboard: athena,
	buildType: 'MX',
	buildDate: new Date('2025-04-01T12:00:00Z'),
	switches: [{ _switch: ref, count: 67 }]
};
const rebuild: Build = {
	...oldBuild,
	id: 'b-2',
	buildDate: new Date('2026-01-01T12:00:00Z'),
	switches: []
};
const currentBuild: Build = {
	id: 'b-3',
	keyboard: { id: 'kb-2', brand: 'Mode', name: 'Envoy' },
	buildType: 'MX',
	switches: [{ _switch: ref, count: 67 }]
};

async function renderForm(sw: Switch = yellows, builds: Promise<Build[]> = Promise.resolve([])) {
	const mocks = { onSubmit: vi.fn(), onCancel: vi.fn() };
	await render(FormWithDirty, {
		form: SwitchModsForm,
		formProps: { sw, loadBuilds: () => builds, saving: false, error: null, ...mocks }
	});
	return mocks;
}

const save = () => page.getByRole('button', { name: 'Save mods' }).click();
const status = () => page.getByRole('status').first();

describe('SwitchModsForm.svelte', () => {
	beforeEach(() => {
		vi.mocked(lookupsApi.getLookup).mockReset();
		vi.mocked(lookupsApi.getLookup).mockImplementation(
			async ({ category }) => ({ category, values: lookups[category] }) as never
		);
	});

	it('takes every switch of a single purchase by default and saves the mods on the switch', async () => {
		const { onSubmit } = await renderForm();

		await expect.element(page.getByLabelText('How many?')).toHaveValue(70);
		await expect.element(page.getByText('of 70')).toBeInTheDocument();
		await expect.element(status()).toHaveTextContent('Saves these mods on this switch.');
		await page.getByLabelText('Stem lube').selectOptions('205g0');
		await page.getByLabelText('Film thickness (mm)').fill('0.125');
		await save();

		expect(onSubmit).toHaveBeenCalledWith(
			{ kind: 'update' },
			{ film: { thickness: 0.125 }, stem: { lube: '205g0' } }
		);
	});

	it('splits off fewer than all into a new switch, pre-filled from the current mods', async () => {
		const mods = { stem: { lube: '205g0' } };
		const { onSubmit } = await renderForm({ ...yellows, mods });

		await expect.element(page.getByLabelText('Stem lube')).toHaveValue('205g0');
		await page.getByLabelText('How many?').fill('60');
		await expect
			.element(status())
			.toHaveTextContent('Splits 60 off into a new switch with these mods.');
		await page.getByLabelText('Spring name').fill('TX 63.5g');
		await save();

		expect(onSubmit).toHaveBeenCalledWith(
			{ kind: 'split', purchases: [{ purchase: 0, count: 60 }], total: 60 },
			{ stem: { lube: '205g0' }, spring: { name: 'TX 63.5g' } }
		);
	});

	it('removes the mods when every field is cleared and every switch is taken', async () => {
		const { onSubmit } = await renderForm({ ...yellows, mods: { stem: { lube: '205g0' } } });

		await page.getByLabelText('Stem lube').selectOptions('—');
		await save();

		expect(onSubmit).toHaveBeenCalledWith({ kind: 'update' }, undefined);
	});

	it('refuses a split without mods, and a count over the purchase', async () => {
		const { onSubmit } = await renderForm();

		await page.getByLabelText('How many?').fill('60');
		await save();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Add the mods the new switch has.');

		await page.getByLabelText('How many?').fill('71');
		await save();
		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent('Choose between 0 and 70 from Divinikey');

		await page.getByLabelText('How many?').fill('0');
		await save();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Choose how many switches were modded.');
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it('lists each purchase, with the undelivered ones shown but not offered', async () => {
		const { onSubmit } = await renderForm({
			...yellows,
			purchases: [
				...yellows.purchases!,
				{ vendor: 'KBDfans', quantity: 20, orderStatus: 'Delivered' },
				{ vendor: 'NovelKeys', quantity: 90, orderStatus: 'Shipped' }
			]
		});

		await expect.element(page.getByText('Not delivered')).toBeInTheDocument();
		await expect
			.element(page.getByRole('spinbutton', { name: 'How many from NovelKeys' }))
			.not.toBeInTheDocument();
		await page.getByRole('spinbutton', { name: 'How many from KBDfans' }).fill('5');
		await page.getByLabelText('Stem lube').selectOptions('105');
		await save();

		expect(onSubmit).toHaveBeenCalledWith(
			{
				kind: 'split',
				purchases: [
					{ purchase: 0, count: 70 },
					{ purchase: 1, count: 5 }
				],
				total: 75
			},
			{ stem: { lube: '105' } }
		);
	});

	it('updates the switch, purchases on order included, when every delivered switch is taken', async () => {
		const { onSubmit } = await renderForm({
			...yellows,
			purchases: [
				...yellows.purchases!,
				{ vendor: 'NovelKeys', quantity: 90, orderStatus: 'Shipped' }
			]
		});

		await expect
			.element(status())
			.toHaveTextContent('Saves these mods on this switch, including the ones not delivered yet.');
		await page.getByLabelText('Stem lube').selectOptions('105');
		await save();

		expect(onSubmit).toHaveBeenCalledWith({ kind: 'update' }, { stem: { lube: '105' } });
	});

	it('warns that an update rewrites older builds too', async () => {
		await renderForm(yellows, Promise.resolve([oldBuild, rebuild, currentBuild]));

		const current = page.getByRole('listitem').filter({ hasText: 'Envoy' });
		const older = page.getByRole('listitem').filter({ hasText: 'Athena' });
		await expect.element(current).toMatchTextContent('67 · Current build');
		await expect.element(current).toMatchTextContent('Will show these mods.');
		await expect.element(older).toMatchTextContent('Older build');
		await expect
			.element(older)
			.toMatchTextContent(
				'Will show these mods too, though it may have been built with stock switches.'
			);
	});

	it('warns that a split leaves current builds on the stock switch', async () => {
		await renderForm(yellows, Promise.resolve([oldBuild, rebuild, currentBuild]));

		await page.getByLabelText('How many?').fill('60');

		await expect
			.element(
				page.getByText('Only 3 are free, so at least 57 of the switches being modded', {
					exact: false
				})
			)
			.toBeInTheDocument();
		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Envoy' }))
			.toMatchTextContent('edit it afterward to use the new switch');
		await expect
			.element(page.getByRole('listitem').filter({ hasText: 'Athena' }))
			.toMatchTextContent('Keeps the stock switch.');
	});

	it('still saves when the builds cannot be loaded', async () => {
		const { onSubmit } = await renderForm(yellows, Promise.reject(new Error('offline')));

		await expect
			.element(page.getByText('Could not check which builds use this switch.'))
			.toBeInTheDocument();
		await page.getByLabelText('Stem lube').selectOptions('205g0');
		await save();
		expect(onSubmit).toHaveBeenCalledOnce();
	});

	it('is dirty once a count or a mod changes', async () => {
		await renderForm();
		const dirty = page.getByTestId('dirty');

		await expect.element(dirty).toHaveTextContent('false');
		await page.getByLabelText('Spring lube').selectOptions('105');
		await expect.element(dirty).toHaveTextContent('true');
	});
});
