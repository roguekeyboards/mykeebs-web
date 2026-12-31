import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Profile } from '@roguekeyboards/mykeebs-api-client';
import { ImageStatus, ResponseError } from '@roguekeyboards/mykeebs-api-client';
import { profilesApi } from '#lib/api/client.js';
import { deferred, settled } from '#lib/test-support/deferred.js';
import { goTo as goToPath } from '#lib/test-support/fake-page.svelte.js';
import RootWithProfile from '#lib/test-support/RootWithProfile.svelte';
import { PIXEL } from '#lib/test-support/fixtures.js';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
const { auth, profile } = vi.hoisted(() => ({
	auth: {
		status: 'signed-out',
		user: null as { id: string } | null,
		signInFailed: false
	},
	profile: {
		status: 'ready',
		data: { username: 'jay' } as Pick<Profile, 'username' | 'avatar'> | undefined
	}
}));
vi.mock('#lib/auth/auth.svelte.js', () => ({
	initAuth: vi.fn(async () => {}),
	dismissSignInFailure: vi.fn(),
	signIn: vi.fn(),
	signOut: vi.fn(),
	auth
}));
vi.mock('#lib/profile/profile.svelte.js', () => ({
	initProfile: vi.fn(),
	profile
}));
vi.mock('#lib/api/client.js', () => ({
	profilesApi: { getProfile: vi.fn(), listProfiles: vi.fn() }
}));

const getProfile = vi.mocked(profilesApi.getProfile);

const goTo = (pathname: string, username = 'jay') => goToPath(pathname, { username });

function profileOf(username: string): Profile {
	return { userId: `id-${username}`, username, discoverable: true };
}

const current = (nav: string, name: string) =>
	page.getByRole('navigation', { name }).getByRole('link', { name: nav, exact: true });

async function expectCurrent(navName: string, expected: string[], all: string[]) {
	for (const name of all) {
		const link = current(name, navName);
		if (expected.includes(name)) await expect.element(link).toHaveAttribute('aria-current', 'page');
		else await expect.element(link).not.toHaveAttribute('aria-current');
	}
}

const TABS = [
	'Overview',
	'Keyboards',
	'Switches',
	'EC Parts',
	'Keycap Sets',
	'Artisans',
	'Deskmats',
	'Builds'
];

beforeEach(() => {
	getProfile.mockReset();
	getProfile.mockImplementation(async ({ identifier }) => profileOf(identifier));
});

describe('site navigation', () => {
	describe('on a wide screen', () => {
		beforeEach(async () => {
			await page.viewport(1024, 768);
		});
		afterEach(async () => {
			await page.viewport(414, 896);
		});

		it.each([
			['/u/jay', 'Overview'],
			['/u/jay/keyboards', 'Keyboards'],
			['/u/jay/switches', 'Switches'],
			['/u/jay/ec-parts', 'EC Parts'],
			['/u/jay/keycap-sets', 'Keycap Sets'],
			['/u/jay/deskmats', 'Deskmats'],
			['/u/jay/builds', 'Builds'],
			['/u/jay/builds/kb-1', 'Builds']
		])('at %s marks My Collection and the %s tab', async (pathname, tab) => {
			goTo(pathname);

			await render(RootWithProfile);

			await expect
				.element(current('My Collection', 'Main'))
				.toHaveAttribute('aria-current', 'page');
			await expect
				.element(current('My Collection', 'Main'))
				.toHaveAttribute('href', '/u/jay/keyboards');
			await expectCurrent('Profile', [tab], TABS);
		});

		it("doesn't mark My Collection on another builder's profile", async () => {
			goTo('/u/jay2/keyboards', 'jay2');

			await render(RootWithProfile);

			await expect.element(current('Keyboards', 'Profile')).toHaveAttribute('aria-current', 'page');
			await expect.element(current('My Collection', 'Main')).not.toHaveAttribute('aria-current');
		});
	});

	it('fits every profile tab on one row just above the mobile breakpoint', async () => {
		await page.viewport(768, 768);
		try {
			goTo('/u/jay');
			await render(RootWithProfile);
			await expect.element(current('Builds', 'Profile')).toBeVisible();

			const tops = TABS.map(
				(name) => (current(name, 'Profile').element() as HTMLElement).getBoundingClientRect().top
			);
			expect(new Set(tops).size).toBe(1);
		} finally {
			await page.viewport(414, 896);
		}
	});

	it('marks the Builds tab under a keyboard in the mobile menu too', async () => {
		goTo('/u/jay/builds/kb-1');
		await render(RootWithProfile);
		await expect.element(page.getByText('@jay')).toBeInTheDocument();

		await page.getByRole('button', { name: 'Open menu' }).click();

		await expectCurrent('Profile', ['Builds'], TABS);
		await expect.element(current('My Collection', 'Main')).toHaveAttribute('aria-current', 'page');
	});
});

describe('the site header', () => {
	const LONGEST_USERNAME = 'a'.repeat(32);

	afterEach(async () => {
		Object.assign(auth, { status: 'signed-out', user: null, signInFailed: false });
		Object.assign(profile, { status: 'ready', data: { username: 'jay' } });
		await page.viewport(414, 896);
	});

	function signInAs(username: string) {
		Object.assign(auth, { status: 'signed-in', user: { id: `id-${username}` } });
		Object.assign(profile, { status: 'ready', data: { username } });
	}

	function signOutOfApp() {
		Object.assign(auth, { status: 'signed-out', user: null });
		Object.assign(profile, { status: 'idle', data: undefined });
	}

	const box = (locator: { element(): Element }) =>
		(locator.element() as HTMLElement).getBoundingClientRect();

	async function expectOneRowInsideViewport(account: ReturnType<typeof page.getByRole>) {
		const main = page.getByRole('navigation', { name: 'Main' });
		await expect.element(account).toBeVisible();
		const links = main.getByRole('link').all();
		const row = box(links[0]);
		for (const locator of [...links, page.getByRole('searchbox'), account]) {
			const { top, bottom } = box(locator);
			const middle = (top + bottom) / 2;
			expect(middle).toBeGreaterThan(row.top);
			expect(middle).toBeLessThan(row.bottom);
		}
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
	}

	it.each([390, 1024])('links the logo to the home page at %ipx', async (width) => {
		await page.viewport(width, 768);
		goTo('/discover');

		await render(RootWithProfile);

		const logo = page.getByRole('link', { name: 'mykeebs', exact: true });
		await expect.element(logo).toBeVisible();
		await expect.element(logo).toHaveAttribute('href', '/');
	});

	it.each([
		[768, 'rogue.serenity'],
		[860, 'rogue.serenity'],
		[768, LONGEST_USERNAME],
		[1024, LONGEST_USERNAME]
	])('stays on one row at %ipx signed in as %s', async (width, username) => {
		await page.viewport(width, 768);
		signInAs(username);
		goTo('/discover');

		await render(RootWithProfile);

		await expectOneRowInsideViewport(page.getByRole('button', { name: username }));
	});

	it('stays on one row at 768px signed out', async () => {
		await page.viewport(768, 768);
		signOutOfApp();
		goTo('/discover');

		await render(RootWithProfile);

		await expectOneRowInsideViewport(page.getByRole('button', { name: 'Sign in' }));
	});

	it.each([390, 768, 1000])(
		'shows only the avatar at %ipx, naming the account for screen readers',
		async (width) => {
			await page.viewport(width, 768);
			signInAs('rogue.serenity');
			goTo('/discover');

			await render(RootWithProfile);

			const account = page.getByRole('button', { name: 'rogue.serenity' });
			await expect.element(account).toBeVisible();
			expect(box(account.getByText('rogue.serenity')).width).toBeLessThanOrEqual(1);
		}
	);

	it('shows the longest username in full from 1024px', async () => {
		await page.viewport(1024, 768);
		signInAs(LONGEST_USERNAME);
		goTo('/discover');

		await render(RootWithProfile);

		const name = page.getByRole('button', { name: LONGEST_USERNAME }).getByText(LONGEST_USERNAME);
		await expect.element(name).toBeVisible();
		const element = name.element() as HTMLElement;
		expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth);
	});
});

describe('moving between profiles', () => {
	it("doesn't let a slow response for the last profile replace the current one", async () => {
		const slow = deferred<Profile>();
		getProfile.mockImplementationOnce(() => slow.promise);
		goTo('/u/a', 'a');
		await render(RootWithProfile);
		await vi.waitFor(() => expect(getProfile).toHaveBeenCalledOnce());

		goTo('/u/b', 'b');
		await expect.element(page.getByRole('heading', { name: '@b' })).toBeInTheDocument();

		slow.resolve(profileOf('a'));
		await settled();

		await expect.element(page.getByRole('heading', { name: '@b' })).toBeInTheDocument();
		await expect.element(page.getByRole('heading', { name: '@a' })).not.toBeInTheDocument();
	});

	it("doesn't let a slow failure for the last profile replace the current one", async () => {
		let failSlow!: (reason: unknown) => void;
		getProfile.mockImplementationOnce(() => new Promise((_, reject) => (failSlow = reject)));
		goTo('/u/a', 'a');
		await render(RootWithProfile);
		await vi.waitFor(() => expect(getProfile).toHaveBeenCalledOnce());

		goTo('/u/b', 'b');
		await expect.element(page.getByRole('heading', { name: '@b' })).toBeInTheDocument();

		failSlow(new ResponseError(new Response(null, { status: 404 })));
		await settled();

		await expect.element(page.getByRole('heading', { name: '@b' })).toBeInTheDocument();
		await expect.element(page.getByText('No one here.')).not.toBeInTheDocument();
	});
});

describe('your own profile', () => {
	afterEach(() => {
		Object.assign(auth, { status: 'signed-out', user: null });
		Object.assign(profile, { status: 'ready', data: { username: 'jay' } });
	});

	it("shows the photo your profile store has, so it updates once it's approved", async () => {
		Object.assign(auth, { status: 'signed-in', user: { id: 'id-jay' } });
		Object.assign(profile, {
			status: 'ready',
			data: { username: 'jay', avatar: { url: PIXEL, status: ImageStatus.Approved } }
		});
		getProfile.mockResolvedValue({
			...profileOf('jay'),
			avatar: { url: PIXEL, status: ImageStatus.Pending }
		});
		goTo('/u/jay');
		await render(RootWithProfile);

		const heading = page.getByRole('heading', { name: '@jay' });
		await expect.element(heading).toBeInTheDocument();
		expect(heading.element().closest('.items-center')?.querySelector('img')?.src).toBe(PIXEL);
	});
});
