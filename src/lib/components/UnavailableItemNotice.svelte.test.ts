import { page } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import UnavailableItemNotice from './UnavailableItemNotice.svelte';

const auth = vi.hoisted(() => ({ status: 'signed-out' }));
vi.mock('#lib/auth/auth.svelte.js', () => ({ auth }));

describe('UnavailableItemNotice.svelte', () => {
	it('suggests signing in to someone signed out', async () => {
		auth.status = 'signed-out';
		await render(UnavailableItemNotice, { noun: 'build', onDismiss: () => {} });

		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent(
				"That build isn't available. You may need to sign in, or it may be private or deleted."
			);
	});

	it("doesn't suggest signing in to someone signed in", async () => {
		auth.status = 'signed-in';
		await render(UnavailableItemNotice, { noun: 'item', onDismiss: () => {} });

		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent(
				"That item isn't available. It may be private, or it may have been deleted."
			);
	});

	it('dismisses', async () => {
		const onDismiss = vi.fn();
		await render(UnavailableItemNotice, { noun: 'item', onDismiss });

		await page.getByRole('button', { name: 'Dismiss' }).click();

		expect(onDismiss).toHaveBeenCalledOnce();
	});
});
