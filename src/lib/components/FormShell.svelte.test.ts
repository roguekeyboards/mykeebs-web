import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import FormShellHarness from '#lib/test-support/FormShellHarness.svelte';

async function renderShell(props: { busy?: boolean; validationError?: string | null } = {}) {
	const mocks = { onSubmit: vi.fn(), onCancel: vi.fn(), onComboboxEnter: vi.fn() };
	await render(FormShellHarness, { ...props, ...mocks });
	return mocks;
}

describe('FormShell.svelte', () => {
	it('submits from the button, and cancels', async () => {
		const { onSubmit, onCancel } = await renderShell();

		await expect.element(page.getByRole('heading', { name: 'Add thing' })).toBeInTheDocument();
		await page.getByRole('button', { name: 'Add thing' }).click();
		await page.getByRole('button', { name: 'Cancel' }).click();

		expect(onSubmit).toHaveBeenCalledTimes(1);
		expect(onCancel).toHaveBeenCalledTimes(1);
	});

	it('does not submit on Enter in a field, but leaves Enter to a combobox', async () => {
		const { onSubmit, onComboboxEnter } = await renderShell();

		await page.getByLabelText('Brand', { exact: false }).fill('GMK');
		await userEvent.keyboard('{Enter}');
		expect(onSubmit).not.toHaveBeenCalled();

		await page.getByRole('combobox', { name: 'Search' }).click();
		await userEvent.keyboard('{Enter}');
		await vi.waitFor(() => expect(onComboboxEnter).toHaveBeenCalledWith(false));
	});

	it('holds the submit button while busy', async () => {
		await renderShell({ busy: true });

		await expect.element(page.getByRole('button', { name: 'Add thing' })).toBeDisabled();
		await expect.element(page.getByRole('button', { name: 'Cancel' })).toBeEnabled();
	});

	it('points an empty required field at the validation message', async () => {
		await renderShell({ validationError: 'Brand is required.' });

		const brand = page.getByLabelText('Brand', { exact: false });
		await expect.element(brand).toHaveAttribute('aria-invalid', 'true');
		await expect.element(brand).toHaveAccessibleDescription('Brand is required.');
		await expect.element(page.getByLabelText('Finish')).not.toHaveAttribute('aria-invalid');
	});
});
