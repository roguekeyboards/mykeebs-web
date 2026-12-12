import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { deferred } from '#lib/test-support/deferred.js';
import type { DeleteFailure } from '#lib/delete-blocked.js';
import DeleteControls from './DeleteControls.svelte';

const props = (overrides = {}) => ({
	question: 'Delete "Base"?',
	onEdit: vi.fn(),
	onDelete: vi.fn(async (): Promise<DeleteFailure | undefined> => undefined),
	...overrides
});

describe('DeleteControls.svelte', () => {
	it('asks before deleting, and Cancel backs out', async () => {
		const p = props();
		await render(DeleteControls, p);

		await page.getByRole('button', { name: 'Delete' }).click();
		await expect.element(page.getByText('Delete "Base"?')).toBeInTheDocument();
		await page.getByRole('button', { name: 'Cancel' }).click();

		await expect.element(page.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
		expect(p.onDelete).not.toHaveBeenCalled();
	});

	it('disables both buttons while the delete runs', async () => {
		const running = deferred<DeleteFailure | undefined>();
		await render(DeleteControls, props({ onDelete: () => running.promise }));

		await page.getByRole('button', { name: 'Delete' }).click();
		await page.getByRole('button', { name: 'Confirm delete' }).click();

		await expect.element(page.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
		await expect.element(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
		running.resolve(undefined);
	});

	it('shows why a delete failed', async () => {
		await render(DeleteControls, props({ onDelete: async () => ({ error: 'Could not delete.' }) }));

		await page.getByRole('button', { name: 'Delete' }).click();
		await page.getByRole('button', { name: 'Confirm delete' }).click();

		await expect.element(page.getByRole('alert')).toHaveTextContent('Could not delete.');
	});

	it('names the builds that block the delete', async () => {
		await render(DeleteControls, props({ onDelete: async () => ({ blockingBuilds: ['Manta'] }) }));

		await page.getByRole('button', { name: 'Delete' }).click();
		await page.getByRole('button', { name: 'Confirm delete' }).click();

		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Used in: Manta. Remove it from those builds first.');
	});

	it('uses the labels it is given, and edits', async () => {
		const p = props({ editLabel: 'Edit kit', deleteLabel: 'Delete kit' });
		await render(DeleteControls, p);

		await expect.element(page.getByRole('button', { name: 'Delete kit' })).toBeInTheDocument();
		await page.getByRole('button', { name: 'Edit kit' }).click();

		expect(p.onEdit).toHaveBeenCalled();
	});
});
