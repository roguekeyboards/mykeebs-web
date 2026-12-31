import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { signIn } from '#lib/auth/auth.svelte.js';
import HomePage from './+page.svelte';

const state = vi.hoisted(() => ({
	auth: { status: 'signed-out' as string },
	profile: { status: 'idle' as string, data: null as { username: string } | null }
}));

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('#lib/auth/auth.svelte.js', () => ({ auth: state.auth, signIn: vi.fn() }));
vi.mock('#lib/profile/profile.svelte.js', () => ({ profile: state.profile }));

beforeEach(() => {
	vi.clearAllMocks();
	state.auth.status = 'signed-out';
	state.profile.status = 'idle';
	state.profile.data = null;
});

describe('home page', () => {
	describe('signed out', () => {
		it('introduces the site instead of redirecting', async () => {
			await render(HomePage);

			await expect
				.element(
					page.getByRole('heading', {
						level: 1,
						name: 'Track your keyboards from group buy to finished build.'
					})
				)
				.toBeInTheDocument();
			expect(goto).not.toHaveBeenCalled();
		});

		it('signs in, or creates an account, from one button', async () => {
			await render(HomePage);

			await page.getByRole('button', { name: 'Sign in or create an account' }).click();

			expect(signIn).toHaveBeenCalledOnce();
		});

		it('shows a captioned photo of a build, with its size set before it loads', async () => {
			await render(HomePage);

			const photo = page.getByRole('img', { name: /60% keyboard/ });
			await expect.element(photo).toHaveAttribute('width', '1200');
			await expect.element(photo).toHaveAttribute('height', '800');
			await vi.waitFor(() =>
				expect((photo.element() as HTMLImageElement).naturalWidth).toBeGreaterThan(0)
			);
			await expect
				.element(page.getByRole('figure'))
				.toMatchTextContent('Derivative R1 by JJW Concepts');
		});

		it('links to Discover', async () => {
			await render(HomePage);

			await expect
				.element(page.getByRole('link', { name: /Discover builders/ }))
				.toHaveAttribute('href', '/discover');
		});
	});

	describe('signed in', () => {
		beforeEach(() => {
			state.auth.status = 'signed-in';
		});

		it('goes to the collection once the profile is ready', async () => {
			state.profile.status = 'ready';
			state.profile.data = { username: 'rogue.serenity' };

			await render(HomePage);

			await vi.waitFor(() =>
				expect(goto).toHaveBeenCalledWith('/u/rogue.serenity/keyboards', { replace: true })
			);
		});

		it('goes to profile setup when there is no profile yet', async () => {
			state.profile.status = 'none';

			await render(HomePage);

			await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/profile/edit', { replace: true }));
		});

		it('waits, showing nothing, while the profile loads', async () => {
			state.profile.status = 'loading';

			await render(HomePage);

			await expect
				.element(page.getByRole('button', { name: 'Sign in or create an account' }))
				.not.toBeInTheDocument();
			expect(goto).not.toHaveBeenCalled();
		});
	});

	it('shows nothing while sign-in state is still loading', async () => {
		state.auth.status = 'loading';

		await render(HomePage);

		await expect.element(page.getByRole('heading')).not.toBeInTheDocument();
		expect(goto).not.toHaveBeenCalled();
	});
});
