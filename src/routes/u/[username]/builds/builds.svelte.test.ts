import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	ImageStatus,
	ResponseError,
	Visibility,
	type Build,
	type GalleryImage
} from '@roguekeyboards/mykeebs-api-client';
import { buildsApi, keyboardsApi } from '#lib/api/client.js';
import WithUserContext from '#lib/test-support/WithUserContext.svelte';
import BuildsPage from './+page.svelte';
import { goTo } from '#lib/test-support/fake-page.svelte.js';
import { activePolls, resetPolls, runPollChecks } from '#lib/test-support/fake-moderation-poll.js';
import { PIXEL } from '#lib/test-support/fixtures.js';
import '../../../layout.css';

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/test-support/fake-navigation.js'));
vi.mock('#lib/moderation-poll.js', () => import('#lib/test-support/fake-moderation-poll.js'));
vi.mock('#lib/image-resize.js', () => import('#lib/test-support/fake-image-resize.js'));
vi.mock('#lib/api/client.js', () => ({
	buildsApi: {
		listBuilds: vi.fn(),
		getBuild: vi.fn(),
		createBuild: vi.fn(),
		createBuildImage: vi.fn()
	},
	keyboardsApi: { listKeyboards: vi.fn(), getKeyboard: vi.fn() },
	switchesApi: { listSwitches: vi.fn() },
	keycapSetsApi: { listKeycapSets: vi.fn() },
	lookupsApi: { getLookup: vi.fn(async () => ({ values: [] })) }
}));

const builds = vi.mocked(buildsApi);
const manta = { id: 'kb-1', brand: 'Bowl', name: 'Manta' };

const mantaBuild: Build = {
	id: 'b-1',
	visibility: Visibility.Public,
	keyboard: manta,
	buildType: 'MX',
	buildDate: new Date('2026-09-10T12:00:00Z')
};

async function renderPage(isOwnProfile = true) {
	await render(WithUserContext, { component: BuildsPage, isOwnProfile });
}

const dialog = () => page.getByRole('dialog').last();
const jpg = (name: string) => new File([name], name, { type: 'image/jpeg' });

async function startBuildWithPhotos(...files: File[]) {
	await page.getByRole('button', { name: 'Add build' }).click();
	await dialog().getByRole('button', { name: 'Choose keyboard…' }).click();
	await dialog().getByRole('option', { name: /Manta/ }).click();
	await userEvent.upload(page.elementLocator(document.querySelector('input[type="file"]')!), files);
	await dialog().getByRole('button', { name: 'Add build' }).click();
}

beforeEach(() => {
	vi.clearAllMocks();
	builds.listBuilds.mockResolvedValue({ items: [mantaBuild] });
	builds.createBuild.mockResolvedValue({ ...mantaBuild, id: 'b-2' });
	vi.mocked(keyboardsApi.listKeyboards).mockResolvedValue({ items: [manta] } as never);
	vi.mocked(keyboardsApi.getKeyboard).mockResolvedValue(manta);
});

afterEach(() => {
	resetPolls();
	vi.unstubAllGlobals();
});

describe('builds page', () => {
	it('lists builds grouped by keyboard', async () => {
		await renderPage();

		await expect.element(page.getByRole('link', { name: /Manta/ })).toBeInTheDocument();
	});

	it('shows the latest build, the build count and mixed visibility on a card', async () => {
		builds.listBuilds.mockResolvedValue({
			items: [
				{ ...mantaBuild, totalCost: 405.45, currency: 'USD' },
				{
					...mantaBuild,
					id: 'b-0',
					buildDate: new Date('2025-01-01T12:00:00Z'),
					visibility: Visibility.Private
				}
			]
		});
		await renderPage();
		const card = page.getByRole('link', { name: /Manta/ });

		await expect.element(card).toHaveAttribute('href', expect.stringMatching(/\/builds\/kb-1$/));
		await expect.element(card.getByText('Sep 10, 2026 · 2 builds')).toBeInTheDocument();
		await expect.element(card.getByText('$405.45')).toBeInTheDocument();
		await expect.element(card.getByText('Mixed')).toBeInTheDocument();
	});

	it('fetches a build again when its photo link has expired', async () => {
		const photo = { imageId: 'img-1', status: ImageStatus.Approved };
		builds.listBuilds.mockResolvedValue({
			items: [{ ...mantaBuild, images: [{ ...photo, url: 'data:image/png;base64,broken' }] }]
		});
		builds.getBuild.mockResolvedValue({ ...mantaBuild, images: [{ ...photo, url: PIXEL }] });
		await renderPage();

		await expect.element(page.getByRole('img', { name: 'Manta' })).toHaveAttribute('src', PIXEL);
		expect(builds.getBuild).toHaveBeenCalledWith(expect.objectContaining({ buildId: 'b-1' }));
	});

	it('counts the keyboards built, not the builds', async () => {
		builds.listBuilds.mockResolvedValue({
			items: [mantaBuild, { ...mantaBuild, id: 'b-2', buildDate: new Date('2026-10-01') }]
		});
		await renderPage();

		await expect
			.element(page.getByRole('status').filter({ hasText: /^\d+ keyboards?$/ }))
			.toHaveTextContent('1 keyboard');
	});

	it("finds a keyboard by a past build's switches, with a filter or plain text", async () => {
		const yogurt = { id: 'sw-y', brand: 'HMX', name: 'Yogurt S', type: 'Linear', modded: false };
		const pastBuild: Build = {
			...mantaBuild,
			id: 'b-0',
			buildDate: new Date('2025-01-01T12:00:00Z'),
			switches: [{ _switch: yogurt, count: 68 }]
		};
		const agarBuild: Build = {
			id: 'b-9',
			visibility: Visibility.Public,
			keyboard: { id: 'kb-2', brand: 'KBDFans', name: 'Agar' },
			buildType: 'MX'
		};
		builds.listBuilds.mockResolvedValue({ items: [mantaBuild, pastBuild, agarBuild] });
		await renderPage();
		await expect.element(page.getByRole('link', { name: /Agar/ })).toBeInTheDocument();

		await page.getByRole('button', { name: 'Filter' }).click();
		await page.getByRole('option', { name: /switches:/ }).click();
		await page.getByRole('option', { name: 'Yogurt S' }).click();
		await expect.element(page.getByRole('link', { name: /Agar/ })).not.toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: /Manta/ })).toBeInTheDocument();

		await userEvent.keyboard('{Backspace}yogurt');
		await expect.element(page.getByRole('link', { name: /Agar/ })).not.toBeInTheDocument();
		await expect.element(page.getByRole('link', { name: /Manta/ })).toBeInTheDocument();
	});

	it('creates a build and uploads its staged photos as WebP, in order', async () => {
		const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		builds.createBuildImage
			.mockResolvedValueOnce({ uploadUrl: 'https://bucket.example/a' } as never)
			.mockResolvedValueOnce({ uploadUrl: 'https://bucket.example/b' } as never);
		await renderPage();

		await startBuildWithPhotos(jpg('a.jpg'), jpg('b.jpg'));

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		expect(builds.createBuild).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: 'user-1',
				buildInput: expect.objectContaining({ keyboard: 'kb-1' })
			})
		);
		expect(builds.createBuildImage).toHaveBeenCalledWith({
			userId: 'user-1',
			buildId: 'b-2',
			imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
		});
		expect(fetchMock.mock.calls.map(([url, init]) => [url, (init?.body as File).name])).toEqual([
			['https://bucket.example/a', 'a.webp'],
			['https://bucket.example/b', 'b.webp']
		]);
	});

	it('closes and says which photos failed, linking to the build', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async (url: string) => new Response(null, { status: url.endsWith('/b') ? 403 : 200 }))
		);
		builds.createBuildImage
			.mockResolvedValueOnce({ uploadUrl: 'https://bucket.example/a' } as never)
			.mockResolvedValueOnce({ uploadUrl: 'https://bucket.example/b' } as never);
		await renderPage();

		await startBuildWithPhotos(jpg('a.jpg'), jpg('b.jpg'));

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		const notice = page.getByRole('alert').filter({
			hasText:
				"The build was added, but 1 of its 2 photos wasn't. Add it again by editing the build."
		});
		await expect.element(notice).toBeInTheDocument();
		await expect
			.element(notice.getByRole('link', { name: "See this keyboard's builds" }))
			.toHaveAttribute('href', expect.stringMatching(/\/builds\/kb-1$/));
	});

	it("doesn't call a created build a failed create when reloading the list fails", async () => {
		builds.createBuildImage.mockRejectedValue(
			new ResponseError(
				new Response(null, { status: 429, headers: { 'Content-Type': 'application/problem+json' } })
			)
		);
		await renderPage();
		await expect.element(page.getByRole('button', { name: 'Add build' })).toBeInTheDocument();
		builds.listBuilds.mockRejectedValue(new Error('network'));

		await startBuildWithPhotos(jpg('a.jpg'));

		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Uploads unavailable' }))
			.toBeInTheDocument();
	});

	it('stops uploading and says so when uploads are unavailable', async () => {
		builds.createBuildImage.mockRejectedValue(
			new ResponseError(
				new Response(null, { status: 429, headers: { 'Content-Type': 'application/problem+json' } })
			)
		);
		await renderPage();

		await startBuildWithPhotos(jpg('a.jpg'), jpg('b.jpg'));

		await expect
			.element(
				page.getByRole('alert').filter({
					hasText:
						"The build was added, but its photos weren't. Uploads unavailable, try again later."
				})
			)
			.toBeInTheDocument();
		expect(builds.createBuildImage).toHaveBeenCalledTimes(1);
	});

	it('asks before closing a new build with unsaved edits', async () => {
		await renderPage();
		await page.getByRole('button', { name: 'Add build' }).click();
		await dialog().getByRole('button', { name: 'Choose keyboard…' }).click();
		await dialog().getByRole('option', { name: /Manta/ }).click();

		await userEvent.keyboard('{Escape}');

		await expect
			.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
			.toBeInTheDocument();
		expect(builds.createBuild).not.toHaveBeenCalled();
	});
});

describe('builds page sorts', () => {
	const agarBuild: Build = {
		...mantaBuild,
		id: 'b-9',
		keyboard: { id: 'kb-2', brand: 'KBDFans', name: 'Agar' },
		totalCost: 500,
		currency: 'USD'
	};
	const sortSelect = () => page.getByRole('combobox', { name: 'Sort by' });
	const sortLabels = () =>
		[...(sortSelect().element() as HTMLSelectElement).options].map((option) => option.text);
	const cardNames = () =>
		page
			.getByRole('heading', { level: 2 })
			.elements()
			.map((heading) => heading.textContent);

	beforeEach(() => {
		goTo('/u/rogue.serenity/builds?sort=total-cost');
		builds.listBuilds.mockResolvedValue({
			items: [{ ...mantaBuild, totalCost: 100, currency: 'USD' }, agarBuild]
		});
	});
	afterEach(() => goTo('/'));

	it.each([
		['the owner', true],
		['a visitor who can see prices', false]
	])('offers %s a sort by total cost', async (_, isOwnProfile) => {
		await renderPage(isOwnProfile);
		await expect.element(sortSelect()).toBeInTheDocument();

		expect(sortLabels()).toEqual(['Name', 'Build date', 'Total cost']);
		await expect.element(sortSelect()).toHaveDisplayValue('Total cost');
		expect(cardNames()).toEqual(['Manta', 'Agar']);
	});

	it('leaves it out when prices are hidden, and a link to it gets the default order', async () => {
		builds.listBuilds.mockResolvedValue({
			items: [mantaBuild, { ...agarBuild, totalCost: undefined, currency: undefined }]
		});
		await renderPage(false);
		await expect.element(sortSelect()).toBeInTheDocument();

		expect(sortLabels()).toEqual(['Name', 'Build date']);
		await expect.element(sortSelect()).toHaveDisplayValue('Name');
		expect(cardNames()).toEqual(['Agar', 'Manta']);
	});
});

describe('builds page pending photos', () => {
	const withPhoto = (photo: Partial<GalleryImage>): Build => ({
		...mantaBuild,
		images: [{ imageId: 'img-new', ...photo }]
	});
	const pendingBuild = withPhoto({ url: PIXEL, status: ImageStatus.Pending });

	it("shows the photo on its keyboard's card once it is approved, and stops checking", async () => {
		builds.listBuilds.mockResolvedValue({ items: [pendingBuild] });
		builds.getBuild
			.mockResolvedValueOnce(pendingBuild)
			.mockResolvedValue(withPhoto({ url: PIXEL, status: ImageStatus.Approved }));
		await renderPage();
		await expect.element(page.getByRole('link', { name: /Manta/ })).toBeInTheDocument();

		await runPollChecks();
		expect(page.getByRole('img', { name: 'Manta' }).query()).toBeNull();
		await runPollChecks();

		await expect.element(page.getByRole('img', { name: 'Manta' })).toBeInTheDocument();
		expect(activePolls()).toBe(0);
		expect(builds.getBuild).toHaveBeenCalledWith(expect.objectContaining({ buildId: 'b-1' }));
	});
});
