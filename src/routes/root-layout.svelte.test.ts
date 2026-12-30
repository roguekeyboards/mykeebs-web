import { page, userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { createRawSnippet } from 'svelte';
import { dismissSignInFailure } from '#lib/auth/auth.svelte.js';
import { goTo } from '#lib/test-support/fake-page.svelte.js';
import Layout from './+layout.svelte';
import './layout.css';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
const authState = vi.hoisted(() => ({
	status: 'signed-out',
	user: null,
	signInFailed: false
}));
vi.mock('#lib/auth/auth.svelte.js', () => ({
	initAuth: vi.fn(async () => {}),
	dismissSignInFailure: vi.fn(),
	signIn: vi.fn(),
	signOut: vi.fn(),
	auth: authState
}));
vi.mock('#lib/profile/profile.svelte.js', () => ({
	initProfile: vi.fn(),
	profile: { status: 'idle', data: null }
}));
vi.mock('#lib/api/client.js', () => ({ profilesApi: { listProfiles: vi.fn() } }));

goTo('/discover');

const content = createRawSnippet(() => ({ render: () => '<p>Page content</p>' }));

async function renderLayout() {
	await render(Layout, { children: content });
}

describe('root layout', () => {
	it('puts the page content inside the main landmark', async () => {
		await renderLayout();

		await expect.element(page.getByRole('main')).toHaveTextContent('Page content');
	});

	it('offers a skip link as the first stop, and it moves focus to the content', async () => {
		await renderLayout();
		const skip = page.getByRole('link', { name: 'Skip to content' });

		await userEvent.keyboard('{Tab}');
		await expect.element(skip).toHaveFocus();
		await userEvent.keyboard('{Enter}');

		await expect.element(page.getByRole('main')).toHaveFocus();
	});

	it('names the site navigation and marks the current page', async () => {
		await page.viewport(1024, 768);
		try {
			await renderLayout();

			await expect
				.element(
					page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Discover' })
				)
				.toHaveAttribute('aria-current', 'page');
		} finally {
			await page.viewport(414, 896);
		}
	});

	it("links mykeebs.com's landing page, guides, contact page from the footer navigation", async () => {
		await renderLayout();
		const nav = page.getByRole('navigation', { name: 'Footer' });

		for (const [name, href] of [
			['Use with AI Assistants', 'https://mykeebs.com/help/mcp'],
			['How AI Is Used', 'https://mykeebs.com/about/ai'],
			['About', 'https://mykeebs.com/'],
			['Contact', 'https://mykeebs.com/contact']
		]) {
			await expect.element(nav.getByRole('link', { name })).toHaveAttribute('href', href);
		}
	});

	it('puts About and Contact on their own line together on phones, and keeps one line from sm up', async () => {
		const nav = page.getByRole('navigation', { name: 'Footer' });
		const top = (name: string) =>
			nav.getByRole('link', { name }).element().getBoundingClientRect().top;
		await page.viewport(390, 844);
		try {
			await renderLayout();
			await vi.waitFor(() => {
				expect(top('About')).toBeGreaterThan(top('How AI Is Used'));
				expect(top('About')).toBe(top('Contact'));
			});

			await page.viewport(1024, 768);
			await vi.waitFor(() => expect(top('About')).toBe(top('Use with AI Assistants')));
		} finally {
			await page.viewport(414, 896);
		}
	});

	it('invites people to the Discord server on its own first row, above the links and the legal row', async () => {
		await renderLayout();
		const discord = page.getByRole('contentinfo').getByRole('link', { name: 'Join the Discord' });

		await expect.element(discord).toHaveAttribute('href', 'https://discord.gg/3xs65baqhd');
		const links = page.getByRole('navigation', { name: 'Footer' }).element();
		const legal = page.getByRole('navigation', { name: 'Legal' }).element();
		const box = discord.element().getBoundingClientRect();
		expect(links.getBoundingClientRect().top).toBeGreaterThan(box.bottom - 1);
		expect(legal.getBoundingClientRect().top).toBeGreaterThan(
			links.getBoundingClientRect().bottom - 1
		);
	});

	it('underlines the Rogue Keyboards credit link, which sits in running text', async () => {
		await renderLayout();
		const credit = page.getByRole('contentinfo').getByRole('link', { name: 'Rogue Keyboards LLC' });

		await expect.element(credit).toBeVisible();
		expect(getComputedStyle(credit.element()).textDecorationLine).toBe('underline');
	});

	it("credits Rogue Keyboards and links the legal pages in the footer's bottom row", async () => {
		await renderLayout();
		const footer = page.getByRole('contentinfo');
		const legal = page.getByRole('navigation', { name: 'Legal' });

		await expect
			.element(footer.getByText(`© ${new Date().getFullYear()}`, { exact: false }))
			.toBeVisible();
		await expect
			.element(footer.getByRole('link', { name: 'Rogue Keyboards LLC' }))
			.toHaveAttribute('href', 'https://roguekeyboards.com');
		await expect
			.element(legal.getByRole('link', { name: 'Privacy' }))
			.toHaveAttribute('href', 'https://mykeebs.com/privacy');
		await expect
			.element(legal.getByRole('link', { name: 'Terms' }))
			.toHaveAttribute('href', 'https://mykeebs.com/terms');
	});

	it('shows the square brand mark on small screens and the wide logo from sm up', async () => {
		const brandShape = () => {
			const box = page.getByRole('img', { name: 'mykeebs' }).element().getBoundingClientRect();
			return box.width / box.height;
		};
		await page.viewport(390, 844);
		try {
			await renderLayout();
			await vi.waitFor(() => expect(brandShape()).toBeCloseTo(1, 0));

			await page.viewport(1024, 768);
			await vi.waitFor(() => expect(brandShape()).toBeGreaterThan(3));
		} finally {
			await page.viewport(414, 896);
		}
	});

	it('says when sign-in could not be reached, and can be dismissed', async () => {
		authState.signInFailed = true;
		try {
			await renderLayout();
			const notice = page.getByRole('alert').filter({ hasText: "Couldn't reach sign-in." });

			await expect.element(notice).toBeInTheDocument();
			expect(notice.element().getBoundingClientRect().left).toBe(16);
			await notice.getByRole('button', { name: 'Dismiss' }).click();

			expect(dismissSignInFailure).toHaveBeenCalledOnce();
		} finally {
			authState.signInFailed = false;
		}
	});

	it('shows no sign-in notice otherwise', async () => {
		await renderLayout();

		await expect.element(page.getByRole('alert')).not.toBeInTheDocument();
	});
});
