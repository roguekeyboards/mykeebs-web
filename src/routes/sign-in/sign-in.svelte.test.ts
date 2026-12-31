import { page } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { getAccessToken, signIn } from '#lib/auth/auth.svelte.js';
import SignInPage from './+page.svelte';

const auth = vi.hoisted(() => ({ status: 'signed-out' as string, signInFailed: false }));

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('#lib/auth/auth.svelte.js', () => ({
	auth,
	getAccessToken: vi.fn(),
	signIn: vi.fn()
}));

const button = () => page.getByRole('button', { name: 'Sign in or create an account' });

beforeEach(() => {
	vi.resetAllMocks();
	auth.status = 'signed-out';
	auth.signInFailed = false;
	vi.mocked(getAccessToken).mockResolvedValue('token');
});

describe('sign-in page', () => {
	it('starts sign-in by itself, leaving itself out of history', async () => {
		await render(SignInPage);

		await expect.element(page.getByText('Taking you to sign-in…')).toBeInTheDocument();
		expect(signIn).toHaveBeenCalledExactlyOnceWith({ replace: true });
		await expect.element(button()).not.toBeInTheDocument();
	});

	it('sends someone already signed in to the home page, which opens their collection', async () => {
		auth.status = 'signed-in';
		await render(SignInPage);

		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/', { replace: true }));
		expect(signIn).not.toHaveBeenCalled();
	});

	it('starts sign-in when the stored session turns out to have ended', async () => {
		auth.status = 'signed-in';
		vi.mocked(getAccessToken).mockImplementationOnce(async () => {
			auth.status = 'signed-out';
			throw new Error('refresh refused');
		});
		await render(SignInPage);

		await vi.waitFor(() => expect(signIn).toHaveBeenCalledExactlyOnceWith({ replace: true }));
		expect(goto).not.toHaveBeenCalled();
	});

	it('goes home when the session could not be checked but still stands', async () => {
		auth.status = 'signed-in';
		vi.mocked(getAccessToken).mockRejectedValueOnce(new Error('offline'));
		await render(SignInPage);

		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/', { replace: true }));
		expect(signIn).not.toHaveBeenCalled();
	});

	it('waits until it knows whether they are signed in', async () => {
		auth.status = 'loading';
		await render(SignInPage);

		await expect.element(page.getByText('Taking you to sign-in…')).toBeInTheDocument();
		expect(signIn).not.toHaveBeenCalled();
		expect(goto).not.toHaveBeenCalled();
	});

	it('offers a button to try again when sign-in cannot be reached', async () => {
		vi.mocked(signIn).mockImplementationOnce(async () => {
			auth.signInFailed = true;
		});
		await render(SignInPage);
		await expect.element(button()).toBeInTheDocument();
		expect(signIn).toHaveBeenCalledOnce();

		auth.signInFailed = false;
		await button().click();

		expect(signIn).toHaveBeenCalledTimes(2);
		await expect.element(button()).not.toBeInTheDocument();
	});
});
