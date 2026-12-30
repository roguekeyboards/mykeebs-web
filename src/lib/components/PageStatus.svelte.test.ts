import { page } from 'vitest/browser';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PageStatus from './PageStatus.svelte';
import '../../routes/layout.css';

const text = (message: string) =>
	createRawSnippet(() => ({ render: () => `<span>${message}</span>` }));

const style = (role: 'status' | 'alert') => getComputedStyle(page.getByRole(role).element());

describe('PageStatus.svelte', () => {
	it('says it is loading by default', async () => {
		await render(PageStatus);

		await expect.element(page.getByRole('status')).toHaveTextContent('Loading…');
		expect(style('status').fontFamily).toMatch(/^"?JetBrains Mono/);
	});

	it('announces an empty state politely', async () => {
		await render(PageStatus, { kind: 'empty', children: text('Nothing on order.') });

		await expect.element(page.getByRole('status')).toHaveTextContent('Nothing on order.');
		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});

	it('announces an error as an alert, in the danger colour', async () => {
		await render(PageStatus, { kind: 'error', children: text('Could not load.') });

		await expect.element(page.getByRole('alert')).toHaveTextContent('Could not load.');
		expect((page.getByRole('alert').element() as HTMLElement).style.color).toBe('var(--danger)');
		await expect.element(page.getByRole('status')).not.toBeInTheDocument();
	});

	it('takes less padding when compact, for dialogs', async () => {
		const { rerender } = await render(PageStatus);
		expect(style('status').padding).toBe('64px');

		await rerender({ compact: true });

		expect(style('status').padding).toBe('32px');
	});
});
