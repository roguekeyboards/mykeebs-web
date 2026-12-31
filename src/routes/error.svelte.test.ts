import { page } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page as appPage } from '#lib/test-support/fake-page.svelte.js';
import ErrorPage from './+error.svelte';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));

afterEach(() => {
	appPage.status = 200;
});

describe('error page', () => {
	it('says when there is no page at the address', async () => {
		appPage.status = 404;
		await render(ErrorPage);

		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Page not found' }))
			.toBeInTheDocument();
		await expect.element(page.getByText("There's no page at this address.")).toBeInTheDocument();
		await vi.waitFor(() => expect(document.title).toBe('Page not found · mykeebs'));
	});

	it('says something went wrong for any other error', async () => {
		appPage.status = 500;
		await render(ErrorPage);

		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Something went wrong' }))
			.toBeInTheDocument();
		await expect
			.element(page.getByText("This page couldn't be shown. Reloading it may help."))
			.toBeInTheDocument();
		await vi.waitFor(() => expect(document.title).toBe('Something went wrong · mykeebs'));
	});

	it.each([404, 500])('links home from a %i', async (status) => {
		appPage.status = status;
		await render(ErrorPage);

		await expect.element(page.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/');
	});
});
