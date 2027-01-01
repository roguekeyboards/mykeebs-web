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
import {
	artisansApi,
	buildsApi,
	ecPartsApi,
	keyboardsApi,
	keycapSetsApi,
	switchesApi
} from '#lib/api/client.js';
import { replaceState } from '$app/navigation';
import { STALE_REFS_MESSAGE } from '#lib/build-refs.js';
import { deferred, openDialogs, settled } from '#lib/test-support/deferred.js';
import WithUserContext from '#lib/test-support/WithUserContext.svelte';
import { goTo } from '#lib/test-support/fake-page.svelte.js';
import KeyboardBuildsPage from './+page.svelte';
import { activePolls, resetPolls, runPollChecks } from '#lib/test-support/fake-moderation-poll.js';
import { ORDER_NOT_SAVED } from '#lib/image-order.js';
import { conflict } from '#lib/test-support/api-errors.js';
import { PIXEL } from '#lib/test-support/fixtures.js';

vi.mock('#lib/image-resize.js', () => import('#lib/test-support/fake-image-resize.js'));

vi.mock('$app/state', () => import('#lib/test-support/fake-page.svelte.js'));
vi.mock('$app/navigation', () => import('#lib/test-support/fake-navigation.js'));
vi.mock('#lib/moderation-poll.js', () => import('#lib/test-support/fake-moderation-poll.js'));
vi.mock('#lib/api/client.js', () => ({
	buildsApi: {
		listBuilds: vi.fn(),
		getBuild: vi.fn(),
		createBuild: vi.fn(),
		updateBuild: vi.fn(),
		deleteBuild: vi.fn(),
		createBuildImage: vi.fn(),
		deleteBuildImage: vi.fn(),
		reorderBuildImages: vi.fn()
	},
	keyboardsApi: { getKeyboard: vi.fn(), listKeyboards: vi.fn() },
	switchesApi: { getSwitch: vi.fn() },
	ecPartsApi: { getECPart: vi.fn() },
	keycapSetsApi: { getKeycapSet: vi.fn() },
	artisansApi: { getArtisan: vi.fn() },
	lookupsApi: { getLookup: vi.fn(async () => ({ values: [] })) }
}));

const builds = vi.mocked(buildsApi);

const neo65 = { id: 'kb-1', brand: 'Qwertykeys', name: 'Neo65 Cu' };

function build(id: string, buildDate?: string, extra: Partial<Build> = {}): Build {
	return {
		id,
		visibility: Visibility.Public,
		keyboard: neo65,
		buildType: 'MX',
		buildDate: buildDate ? new Date(`${buildDate}T12:00:00Z`) : undefined,
		...extra
	};
}

const current = build('b-new', '2026-06-30', {
	totalCost: 405.45,
	currency: 'USD',
	switches: [
		{
			_switch: { id: 'sw-1', brand: 'Keygeek', name: 'Ding Ding', type: 'Linear', modded: false },
			count: 67
		}
	],
	keycapSets: [
		{ id: 'set-1', brand: 'GMK', name: 'Fremen', kits: [{ kitId: 'base', name: 'Base' }] }
	],
	artisans: [{ id: 'art-1', maker: 'Jelly Key', name: 'Koi', colorway: 'Ocean' }],
	images: [
		{ imageId: 'img-1', url: `${PIXEL}#1` },
		{ imageId: 'img-2', url: `${PIXEL}#2` }
	]
});
const older = build('b-old', '2025-11-02');
const undated = build('b-undated');

async function renderPage(isOwnProfile = true) {
	await render(WithUserContext, { component: KeyboardBuildsPage, isOwnProfile });
}

const dialog = () => page.getByRole('dialog').last();

async function openCurrent() {
	await page.getByRole('button', { name: /Jun 30, 2026/ }).click();
	await expect.element(dialog().getByRole('button', { name: /Ding Ding/ })).toBeInTheDocument();
}

beforeEach(() => {
	vi.clearAllMocks();
	goTo('/u/rogue.serenity/builds/kb-1', { username: 'rogue.serenity', keyboardId: 'kb-1' });
	// A card thumbnail that fails to load refetches its build, even after the test that showed it has ended.
	builds.listBuilds.mockResolvedValue({ items: [older, undated, { ...current, images: [] }] });
	builds.getBuild.mockResolvedValue(current);
	vi.mocked(keyboardsApi.getKeyboard).mockResolvedValue(neo65);
});

afterEach(() => {
	resetPolls();
	vi.unstubAllGlobals();
});

describe('keyboard builds page', () => {
	it('heads the page with the keyboard and lists its builds newest first', async () => {
		await renderPage();

		await expect
			.element(page.getByRole('heading', { name: 'Neo65 Cu', level: 2 }))
			.toBeInTheDocument();
		await expect.element(page.getByText('Qwertykeys')).toBeInTheDocument();
		const items = page.getByRole('listitem');
		await expect.element(items.nth(0)).toMatchTextContent(/Jun 30, 2026\s*Current/);
		await expect.element(items.nth(0)).toMatchTextContent('$405.45');
		await expect.element(items.nth(1)).toHaveTextContent('Nov 2, 2025');
		await expect.element(items.nth(2)).toHaveTextContent('Undated');
		expect(builds.listBuilds).toHaveBeenCalledWith({
			userId: 'user-1',
			keyboardId: 'kb-1',
			cursor: undefined,
			limit: 100
		});
	});

	it('counts its builds', async () => {
		await renderPage();

		await expect.element(page.getByText(/^\d+ builds?$/)).toHaveTextContent('3 builds');
	});

	it('counts a single build in the singular', async () => {
		builds.listBuilds.mockResolvedValue({ items: [older] });
		await renderPage();

		await expect.element(page.getByText(/^\d+ builds?$/)).toHaveTextContent('1 build');
	});

	it('follows the cursor to load every build', async () => {
		builds.listBuilds
			.mockResolvedValueOnce({ items: [current], nextCursor: 'c-2' })
			.mockResolvedValueOnce({ items: [older] });
		await renderPage();

		await expect.element(page.getByRole('listitem').nth(1)).toHaveTextContent('Nov 2, 2025');
		expect(builds.listBuilds).toHaveBeenLastCalledWith({
			userId: 'user-1',
			keyboardId: 'kb-1',
			cursor: 'c-2',
			limit: 100
		});
	});

	it('still lists the builds of a keyboard that was deleted', async () => {
		vi.mocked(keyboardsApi.getKeyboard).mockRejectedValue(new Error('not found'));
		await renderPage();

		await expect
			.element(page.getByRole('heading', { name: 'Deleted keyboard', level: 2 }))
			.toBeInTheDocument();
		await expect.element(page.getByRole('listitem')).toHaveLength(3);
	});

	it('says so when the keyboard has no builds', async () => {
		builds.listBuilds.mockResolvedValue({ items: [] });
		await renderPage();

		await expect.element(page.getByText('No builds for this keyboard.')).toBeInTheDocument();
		await expect.element(page.getByText(/^\d+ builds?$/)).not.toBeInTheDocument();
	});

	it('says so when the builds fail to load', async () => {
		builds.listBuilds.mockRejectedValue(new Error('network'));
		await renderPage();

		await expect
			.element(
				page.getByRole('alert').filter({ hasText: 'Could not load builds for this keyboard.' })
			)
			.toBeInTheDocument();
	});

	it("heads the keyboard section one level below the profile's h1", async () => {
		await renderPage();

		await expect
			.element(page.getByRole('heading', { level: 2, name: 'Neo65 Cu' }))
			.toBeInTheDocument();
		expect(document.querySelectorAll('h1')).toHaveLength(0);
	});

	it('keeps the decorative timeline dots out of the Tab order', async () => {
		await renderPage();
		await expect.element(page.getByRole('button', { name: /Jun 30, 2026/ })).toBeInTheDocument();

		const dots = [...document.querySelectorAll<HTMLElement>('.kc-build-timeline-dot')];
		expect(dots.length).toBeGreaterThan(0);
		for (const dot of dots) expect(dot.tabIndex).toBe(-1);
	});

	describe('adding a build', () => {
		const pcb = { id: 'pcb-1', assembly: 'Hotswap', firmware: 'QMK' };
		const stabs = { name: 'TX', mountType: 'Screw-in', price: 20, currency: 'USD' };
		const created = build('b-created', '2026-12-31');
		const addButton = () => page.getByRole('button', { name: 'Add build' });
		const submit = () => dialog().getByRole('button', { name: 'Add build' });

		beforeEach(() => {
			vi.mocked(keyboardsApi.getKeyboard).mockResolvedValue({ ...neo65, pcbs: [pcb] });
			builds.listBuilds.mockResolvedValue({
				items: [
					{ ...older, stabs: { name: 'Old stabs' } },
					{ ...current, images: [], buildType: 'HE', pcb, stabs, foam: true, notes: 'Creamy' }
				]
			});
			builds.createBuild.mockResolvedValue(created);
			builds.getBuild.mockResolvedValue(created);
		});

		async function addWithPhoto() {
			await renderPage();
			await addButton().click();
			await userEvent.upload(
				page.elementLocator(document.querySelector('input[type="file"]')!),
				new File(['photo'], 'build.jpg', { type: 'image/jpeg' })
			);
			await submit().click();
		}

		it('carries over only the build type, PCB and stabs of the latest build', async () => {
			await renderPage();
			await addButton().click();
			await expect.element(dialog().getByText('Neo65 Cu')).toBeInTheDocument();
			await expect
				.element(dialog().getByRole('button', { name: 'Change', exact: true }))
				.not.toBeInTheDocument();
			await expect.element(dialog().getByLabelText('Build date')).not.toHaveValue('2026-06-30');
			await submit().click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(builds.createBuild).toHaveBeenCalledWith({
				userId: 'user-1',
				buildInput: {
					keyboard: 'kb-1',
					buildType: 'HE',
					pcb: 'pcb-1',
					stabs: { name: 'TX', mountType: 'Screw-in', price: 20 },
					buildDate: expect.any(Date),
					visibility: Visibility.Private
				}
			});
			expect(builds.listBuilds).toHaveBeenCalledTimes(2);
		});

		it('closes without asking when nothing was changed', async () => {
			await renderPage();
			await addButton().click();
			await expect.element(submit()).toBeInTheDocument();

			await userEvent.keyboard('{Escape}');

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		});

		it("adds a keyboard's first build", async () => {
			builds.listBuilds.mockResolvedValue({ items: [] });
			await renderPage();
			await addButton().click();
			await submit().click();

			await vi.waitFor(() => expect(builds.createBuild).toHaveBeenCalledOnce());
			const { buildInput } = builds.createBuild.mock.calls[0][0];
			expect(buildInput).toMatchObject({ keyboard: 'kb-1', buildType: 'MX' });
			expect(buildInput.pcb).toBeUndefined();
			expect(buildInput.stabs).toBeUndefined();
		});

		it('is not offered to visitors', async () => {
			await renderPage(false);

			await expect.element(page.getByRole('listitem').first()).toBeInTheDocument();
			await expect.element(addButton()).not.toBeInTheDocument();
		});

		it('is not offered for a deleted keyboard', async () => {
			vi.mocked(keyboardsApi.getKeyboard).mockRejectedValue(new Error('not found'));
			await renderPage();

			await expect.element(page.getByRole('listitem').first()).toBeInTheDocument();
			await expect.element(addButton()).not.toBeInTheDocument();
		});

		it('keeps the form open when the build could not be created', async () => {
			builds.createBuild.mockRejectedValue(new Error('network'));
			await renderPage();
			await addButton().click();
			await submit().click();

			await expect
				.element(dialog().getByRole('alert').filter({ hasText: 'Could not create this build.' }))
				.toBeInTheDocument();
			await expect.element(submit()).toBeInTheDocument();
		});

		it('reopens the new build for editing when a photo fails', async () => {
			builds.createBuildImage.mockRejectedValue(new Error('network'));
			await addWithPhoto();

			await expect
				.element(dialog().getByRole('heading', { name: 'Edit build' }))
				.toBeInTheDocument();
			await expect
				.element(dialog().getByRole('alert'))
				.toMatchTextContent("The build was added, but its photo wasn't.");
			expect(builds.createBuild).toHaveBeenCalledOnce();
		});

		it('closes with a notice when uploads are unavailable', async () => {
			builds.createBuildImage.mockRejectedValue(
				new ResponseError(
					new Response(null, {
						status: 429,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);
			await addWithPhoto();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Uploads unavailable' }))
				.toBeInTheDocument();
		});

		it('says so when a build fails to save after its form was closed', async () => {
			const save = deferred<Build>();
			builds.createBuild.mockReturnValue(save.promise);
			await renderPage();
			await addButton().click();
			await submit().click();
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

			save.reject(new Error('network'));

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not create this build.' }))
				.toBeInTheDocument();
		});

		it("isn't closed by a delete that finishes late", async () => {
			const removal = deferred<void>();
			builds.deleteBuild.mockReturnValue(removal.promise);
			builds.getBuild.mockResolvedValue(current);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Delete' }).click();
			await dialog().getByRole('button', { name: 'Confirm delete' }).click();
			await vi.waitFor(() => expect(builds.deleteBuild).toHaveBeenCalledOnce());
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

			await addButton().click();
			await dialog().getByLabelText('Notes').fill('Creamy');
			removal.resolve();
			await vi.waitFor(() => expect(builds.listBuilds).toHaveBeenCalledTimes(2));
			await settled();

			await expect.element(dialog().getByLabelText('Notes')).toHaveValue('Creamy');
		});

		it("doesn't show the error of an edit that was discarded", async () => {
			const save = deferred<Build>();
			builds.updateBuild.mockReturnValue(save.promise);
			builds.getBuild.mockResolvedValue(current);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');
			await dialog().getByRole('button', { name: 'Save changes' }).click();
			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'Discard' }).click();

			await addButton().click();
			save.reject(new Error('network'));
			await settled();

			await expect.element(submit()).toBeInTheDocument();
			await expect.element(dialog().getByRole('alert')).not.toBeInTheDocument();
		});

		it("doesn't close a form opened since an earlier create was discarded", async () => {
			const save = deferred<Build>();
			builds.createBuild.mockReturnValue(save.promise);
			await renderPage();
			await addButton().click();
			await submit().click();
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

			await addButton().click();
			save.resolve(created);
			await settled();

			await expect.element(submit()).toBeInTheDocument();
		});
	});

	describe('a build', () => {
		it('opens with edit and delete for the owner', async () => {
			await renderPage();
			await openCurrent();

			expect(builds.getBuild).toHaveBeenCalledWith({ userId: 'user-1', buildId: 'b-new' });
			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			await expect.element(dialog().getByRole('button', { name: 'Delete' })).toBeInTheDocument();
		});

		it('opens read-only for a visitor', async () => {
			await renderPage(false);
			await openCurrent();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
			await expect
				.element(dialog().getByRole('button', { name: 'Delete' }))
				.not.toBeInTheDocument();
		});

		it('says so when the build fails to load', async () => {
			builds.getBuild.mockRejectedValue(new Error('network'));
			await renderPage();

			await page.getByRole('button', { name: /Jun 30, 2026/ }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not load this build.' }))
				.toBeInTheDocument();
			await expect.element(page.getByRole('dialog', { name: 'Build' })).toBeInTheDocument();
		});

		it('fetches the build again when one of its photos has expired', async () => {
			builds.getBuild.mockResolvedValueOnce({
				...current,
				images: [{ imageId: 'img-1', url: 'data:image/png;base64,bm90IGFuIGltYWdl' }]
			});
			await renderPage();
			await page.getByRole('button', { name: /Jun 30, 2026/ }).click();

			await vi.waitFor(() => expect(builds.getBuild).toHaveBeenCalledTimes(2));
			await expect
				.element(dialog().getByRole('button', { name: 'View full size image' }))
				.toBeInTheDocument();
		});

		it('opens a photo full size, showing where it is', async () => {
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: 'View full size image', exact: false })
				.nth(1)
				.click();

			await expect.element(page.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
			await expect.element(page.getByText('Photo 2 of 2')).toBeInTheDocument();
		});
	});

	describe('sharing a build', () => {
		it('copies a link that opens it', async () => {
			const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
			await renderPage(false);
			await openCurrent();

			await dialog().getByRole('button', { name: 'Share link to Neo65 Cu build' }).click();

			expect(writeText).toHaveBeenCalledWith(
				'http://localhost/u/rogue.serenity/builds/kb-1?open=b-new'
			);
		});

		it('has no share button for a private build', async () => {
			builds.getBuild.mockResolvedValue({ ...current, visibility: Visibility.Private });
			await renderPage();
			await openCurrent();

			await expect
				.element(dialog().getByRole('button', { name: /Share link/ }))
				.not.toBeInTheDocument();
		});

		it('opens the linked build and drops the request from the address', async () => {
			goTo('/u/rogue.serenity/builds/kb-1?open=b-new', {
				username: 'rogue.serenity',
				keyboardId: 'kb-1'
			});
			await renderPage(false);

			await expect.element(dialog().getByRole('button', { name: /Ding Ding/ })).toBeInTheDocument();
			expect(builds.getBuild).toHaveBeenCalledWith({ userId: 'user-1', buildId: 'b-new' });
			const [url] = vi.mocked(replaceState).mock.calls[0];
			expect(String(url)).toBe('http://localhost/u/rogue.serenity/builds/kb-1');
		});

		it('says so when the linked build is not there', async () => {
			goTo('/u/rogue.serenity/builds/kb-1?open=gone', {
				username: 'rogue.serenity',
				keyboardId: 'kb-1'
			});
			await renderPage(false);

			await expect
				.element(page.getByRole('alert').filter({ hasText: "That build isn't available" }))
				.toBeInTheDocument();
			expect(builds.getBuild).not.toHaveBeenCalled();
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		});

		it("doesn't reopen the linked build when the list reloads", async () => {
			goTo('/u/rogue.serenity/builds/kb-1?open=b-new', {
				username: 'rogue.serenity',
				keyboardId: 'kb-1'
			});
			await renderPage();
			await expect.element(dialog().getByRole('button', { name: 'Delete' })).toBeInTheDocument();

			await dialog().getByRole('button', { name: 'Delete' }).click();
			await dialog().getByRole('button', { name: 'Confirm delete' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			expect(builds.listBuilds).toHaveBeenCalledTimes(2);
			expect(builds.getBuild).toHaveBeenCalledTimes(1);
		});
	});

	describe('refreshing after a change', () => {
		async function deleteCurrentWhileListing(listing: () => Promise<{ items: Build[] }>) {
			builds.deleteBuild.mockResolvedValue(undefined);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Delete' }).click();
			builds.listBuilds.mockImplementationOnce(listing);
			await page.getByRole('button', { name: 'Confirm delete' }).click();
			await vi.waitFor(() => expect(builds.listBuilds).toHaveBeenCalledTimes(2));
		}

		it('keeps the same cards up while the list reloads', async () => {
			const pending = deferred<{ items: Build[] }>();
			const olderCard = () => page.getByRole('button', { name: /Nov 2, 2025/ });
			await deleteCurrentWhileListing(() => pending.promise);
			const card = olderCard().element();

			await settled();

			expect(card.isConnected).toBe(true);
			await expect.element(page.getByText('Loading…')).not.toBeInTheDocument();

			pending.resolve({ items: [older, undated] });

			await expect.element(page.getByRole('listitem')).toHaveLength(2);
			expect(card.isConnected).toBe(true);
		});

		it('keeps the list and says it may be stale when the reload fails', async () => {
			await deleteCurrentWhileListing(() => Promise.reject(new Error('network')));

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'may be out of date' }))
				.toBeInTheDocument();
			await expect.element(page.getByRole('listitem')).toHaveLength(3);
		});
	});

	describe('deleting a build', () => {
		it('asks first, then deletes, reloads, and closes', async () => {
			builds.deleteBuild.mockResolvedValue(undefined);
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Delete' }).click();
			await expect.element(page.getByText('Delete this build?')).toBeInTheDocument();
			builds.listBuilds.mockResolvedValue({ items: [older, undated] });
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			await expect.element(page.getByRole('listitem')).toHaveLength(2);
			expect(builds.deleteBuild).toHaveBeenCalledWith({ userId: 'user-1', buildId: 'b-new' });
		});

		it('says so when the delete fails', async () => {
			builds.deleteBuild.mockRejectedValue(new Error('network'));
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Delete' }).click();
			await page.getByRole('button', { name: 'Confirm delete' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not delete this build.' }))
				.toBeInTheDocument();
		});
	});

	describe('editing a build', () => {
		it('saves, reloads, and returns to the build', async () => {
			builds.updateBuild.mockResolvedValue(current);
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect(builds.updateBuild).toHaveBeenCalledWith(
				expect.objectContaining({ userId: 'user-1', buildId: 'b-new' })
			);
			expect(builds.listBuilds).toHaveBeenCalledTimes(2);
		});

		it('counts a new photo order as unsaved, and Cancel drops it', async () => {
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();

			await userEvent.keyboard('{Escape}');
			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
				.toBeInTheDocument();
			await page.getByRole('button', { name: 'Keep editing' }).click();
			await dialog().getByRole('button', { name: 'Cancel' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			const shown = [...document.querySelectorAll<HTMLImageElement>('[role="dialog"] img')];
			expect(shown.map((img) => img.src.split('#')[1])).toEqual(['1', '2']);
			expect(builds.updateBuild).not.toHaveBeenCalled();
			expect(builds.reorderBuildImages).not.toHaveBeenCalled();
		});

		it('sends no photo order when it did not change', async () => {
			builds.updateBuild.mockResolvedValue(current);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect(builds.updateBuild).toHaveBeenCalledOnce();
			expect(builds.reorderBuildImages).not.toHaveBeenCalled();
		});

		it("shows the new cover on the build's card even when the reload returns the old order", async () => {
			builds.listBuilds.mockResolvedValue({ items: [current] });
			builds.updateBuild.mockResolvedValue(current);
			await renderPage();
			await openCurrent();
			const cover = () =>
				document.querySelector<HTMLImageElement>('.kc-build-timeline img')?.src.split('#')[1];
			expect(cover()).toBe('1');

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect(builds.listBuilds).toHaveBeenCalledTimes(2);
			expect(cover()).toBe('2');
		});

		it('saves a new photo order after the item', async () => {
			builds.updateBuild.mockResolvedValue(current);
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect(builds.reorderBuildImages).toHaveBeenCalledExactlyOnceWith({
				userId: 'user-1',
				buildId: 'b-new',
				imageOrder: { imageIds: new Set(['img-2', 'img-1']) }
			});
			expect([...builds.reorderBuildImages.mock.calls[0][0].imageOrder.imageIds]).toEqual([
				'img-2',
				'img-1'
			]);
			expect(builds.updateBuild.mock.invocationCallOrder[0]).toBeLessThan(
				builds.reorderBuildImages.mock.invocationCallOrder[0]
			);
			const shown = [...document.querySelectorAll<HTMLImageElement>('[role="dialog"] img')];
			expect(shown.map((img) => img.src.split('#')[1])).toEqual(['2', '1']);
		});

		it('keeps the chosen order in the form when it is refused, and sends it with a new photo', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			builds.updateBuild.mockResolvedValue(current);
			builds.reorderBuildImages.mockRejectedValueOnce(conflict());
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			builds.getBuild.mockResolvedValue({
				...current,
				images: [...current.images!, { imageId: 'img-3', url: `${PIXEL}#3` }]
			});
			await dialog().getByRole('button', { name: 'Save changes' }).click();
			await expect
				.element(page.getByRole('alert').filter({ hasText: ORDER_NOT_SAVED }))
				.toBeInTheDocument();
			await expect
				.element(dialog().getByRole('button', { name: 'Remove image 3 of 3' }))
				.toBeInTheDocument();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			expect([...builds.reorderBuildImages.mock.calls[1][0].imageOrder.imageIds]).toEqual([
				'img-2',
				'img-1',
				'img-3'
			]);
		});

		it('returns to the saved build on Cancel when only the photo order failed', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			builds.updateBuild.mockResolvedValue({ ...current, notes: 'Lubed the stabs' });
			builds.reorderBuildImages.mockRejectedValue(new Error('network'));
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();
			await expect
				.element(page.getByRole('alert').filter({ hasText: ORDER_NOT_SAVED }))
				.toBeInTheDocument();

			await dialog().getByRole('button', { name: 'Cancel' }).click();

			await expect.element(dialog().getByText('Lubed the stabs')).toBeInTheDocument();
		});

		it('asks before closing with unsaved edits', async () => {
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');

			await userEvent.keyboard('{Escape}');

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Discard your changes?' }))
				.toBeInTheDocument();
			await expect.element(dialog().getByLabelText('Notes')).toHaveValue('Lubed the stabs');
		});

		it('flags parts that are no longer in the collection', async () => {
			builds.updateBuild.mockRejectedValue(
				new ResponseError(
					new Response(JSON.stringify({ invalid_params: [{ name: 'switches[0].switch' }] }), {
						status: 400,
						headers: { 'Content-Type': 'application/problem+json' }
					})
				)
			);
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: STALE_REFS_MESSAGE }))
				.toBeInTheDocument();
			await expect
				.element(page.getByRole('listitem').filter({ hasText: 'Ding Ding' }))
				.toMatchTextContent('No longer in your collection');
		});

		it('uploads a photo as WebP straight away and refreshes the build', async () => {
			const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
			vi.stubGlobal('fetch', fetchMock);
			builds.createBuildImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/b' } as never);
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			const readsBefore = builds.getBuild.mock.calls.length;
			await userEvent.upload(
				page.elementLocator(document.querySelector('input[type="file"]')!),
				new File(['photo'], 'build.jpg', { type: 'image/jpeg' })
			);

			await vi.waitFor(() => expect(builds.getBuild.mock.calls.length).toBe(readsBefore + 1));
			expect(builds.createBuildImage).toHaveBeenCalledWith({
				userId: 'user-1',
				buildId: 'b-new',
				imageUploadRequest: { contentType: 'image/webp', sizeBytes: expect.any(Number) }
			});
			expect(fetchMock).toHaveBeenCalledWith(
				'https://bucket.example/b',
				expect.objectContaining({
					method: 'PUT',
					headers: { 'Content-Type': 'image/webp', 'If-None-Match': '*' }
				})
			);
		});

		it("doesn't call an uploaded photo failed when reloading the build fails", async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn(async () => new Response(null, { status: 200 }))
			);
			builds.createBuildImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/b' } as never);
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			builds.getBuild.mockRejectedValue(new Error('network'));
			await userEvent.upload(
				page.elementLocator(document.querySelector('input[type="file"]')!),
				new File(['photo'], 'build.jpg', { type: 'image/jpeg' })
			);

			await vi.waitFor(() => expect(builds.getBuild).toHaveBeenCalled());
			await expect
				.element(dialog().getByText("wasn't added", { exact: false }))
				.not.toBeInTheDocument();
			await expect.element(dialog().getByRole('button', { name: '+ Add photo' })).toBeEnabled();
		});

		it('says so when the save fails for another reason', async () => {
			builds.updateBuild.mockRejectedValue(new Error('network'));
			await renderPage();
			await openCurrent();

			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await expect
				.element(page.getByRole('alert').filter({ hasText: 'Could not save your changes.' }))
				.toBeInTheDocument();
		});

		it("doesn't take Escape from the keyboard picker", async () => {
			vi.mocked(keyboardsApi.listKeyboards).mockResolvedValue({ items: [neo65] } as never);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');
			await dialog().getByRole('button', { name: 'Change', exact: true }).click();
			const search = dialog().getByRole('combobox', { name: 'Search keyboards' });
			await search.fill('neo');

			await userEvent.keyboard('{Escape}');
			await expect.element(search).toHaveValue('');
			await expect.element(page.getByText('Discard your changes?')).not.toBeInTheDocument();

			await userEvent.keyboard('{Escape}');
			await expect.element(search).not.toBeInTheDocument();
			await expect.element(page.getByText('Discard your changes?')).not.toBeInTheDocument();
			await expect.element(dialog().getByLabelText('Notes')).toHaveValue('Lubed the stabs');
		});

		it("drops the discard question on leaving the form with the form's own Cancel", async () => {
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByText('Discard your changes?')).toBeInTheDocument();

			await dialog().getByRole('button', { name: 'Cancel' }).click();

			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			await expect.element(page.getByText('Discard your changes?')).not.toBeInTheDocument();
		});

		it('stays closed when a save finishes after discarding', async () => {
			const save = deferred<Build>();
			builds.updateBuild.mockReturnValue(save.promise);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'Discard' }).click();
			save.resolve(current);
			await settled();

			expect(openDialogs()).toBe(0);
		});

		it('stays closed when a photo finishes uploading after closing', async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
			);
			builds.createBuildImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/b' } as never);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			const refresh = deferred<Build>();
			builds.getBuild.mockReturnValueOnce(refresh.promise);
			const readsBefore = builds.getBuild.mock.calls.length;
			await userEvent.upload(
				page.elementLocator(document.querySelector('input[type="file"]')!),
				new File(['photo'], 'build.jpg', { type: 'image/jpeg' })
			);
			await vi.waitFor(() => expect(builds.getBuild.mock.calls.length).toBe(readsBefore + 1));

			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			refresh.resolve(current);
			await settled();

			expect(openDialogs()).toBe(0);
		});
	});

	describe('a late result for a build that was closed', () => {
		it("doesn't retarget the form of the build opened since", async () => {
			vi.stubGlobal(
				'fetch',
				vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
			);
			builds.createBuildImage.mockResolvedValue({ uploadUrl: 'https://bucket.example/b' } as never);
			builds.updateBuild.mockResolvedValue(older);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			const refresh = deferred<Build>();
			builds.getBuild.mockImplementation(({ buildId }) =>
				buildId === older.id ? Promise.resolve(older) : refresh.promise
			);
			await userEvent.upload(
				page.elementLocator(document.querySelector('input[type="file"]')!),
				new File(['photo'], 'build.jpg', { type: 'image/jpeg' })
			);
			await vi.waitFor(() => expect(builds.createBuildImage).toHaveBeenCalled());
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();

			await page.getByRole('button', { name: /Nov 2, 2025/ }).click();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			refresh.resolve(current);
			await settled();
			await dialog().getByRole('button', { name: 'Save changes' }).click();

			await vi.waitFor(() => expect(builds.updateBuild).toHaveBeenCalledOnce());
			expect(builds.updateBuild.mock.calls[0][0].buildId).toBe(older.id);
		});

		it("doesn't close the form of the build opened since when a save finishes", async () => {
			const save = deferred<Build>();
			builds.updateBuild.mockReturnValue(save.promise);
			builds.getBuild.mockImplementation(async ({ buildId }) =>
				buildId === older.id ? older : current
			);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByLabelText('Notes').fill('Lubed the stabs');
			await dialog().getByRole('button', { name: 'Save changes' }).click();
			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'Discard' }).click();

			await page.getByRole('button', { name: /Nov 2, 2025/ }).click();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			save.resolve(current);
			await settled();

			await expect
				.element(dialog().getByRole('heading', { name: 'Edit build' }))
				.toBeInTheDocument();
		});

		it("doesn't show a failed photo order on the form of the build opened since", async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const order = deferred<void>();
			builds.updateBuild.mockResolvedValue(current);
			builds.reorderBuildImages.mockImplementation(async () => {
				await order.promise;
				throw conflict();
			});
			builds.getBuild.mockImplementation(async ({ buildId }) =>
				buildId === older.id ? older : current
			);
			await renderPage();
			await openCurrent();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			await dialog().getByRole('button', { name: 'Move image 2 of 2 earlier' }).click();
			await dialog().getByRole('button', { name: 'Save changes' }).click();
			await vi.waitFor(() => expect(builds.reorderBuildImages).toHaveBeenCalled());
			await userEvent.keyboard('{Escape}');
			await page.getByRole('button', { name: 'Discard' }).click();

			await page.getByRole('button', { name: /Nov 2, 2025/ }).click();
			await dialog().getByRole('button', { name: 'Edit' }).click();
			order.resolve();
			await settled();

			await expect
				.element(dialog().getByRole('heading', { name: 'Edit build' }))
				.toBeInTheDocument();
			await expect.element(page.getByText(ORDER_NOT_SAVED)).not.toBeInTheDocument();
			expect(page.getByRole('button', { name: /^Remove image/ }).elements()).toHaveLength(0);
		});
	});

	describe('closing while loading', () => {
		it('keeps a build closed when its response arrives late', async () => {
			const late = deferred<Build>();
			builds.getBuild.mockReturnValue(late.promise);
			await renderPage();
			await page.getByRole('button', { name: /Jun 30, 2026/ }).click();
			await expect.element(dialog().getByText('Loading…')).toBeInTheDocument();

			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
			late.resolve(current);
			await settled();

			expect(openDialogs()).toBe(0);
		});

		it("doesn't let a late build replace the one opened since", async () => {
			const late = deferred<Build>();
			builds.getBuild.mockImplementation(({ buildId }) =>
				buildId === older.id ? Promise.resolve(older) : late.promise
			);
			await renderPage();
			await page.getByRole('button', { name: /Jun 30, 2026/ }).click();
			await expect.element(dialog().getByText('Loading…')).toBeInTheDocument();
			await userEvent.keyboard('{Escape}');

			await page.getByRole('button', { name: /Nov 2, 2025/ }).click();
			await expect.element(dialog().getByRole('button', { name: 'Edit' })).toBeInTheDocument();
			late.resolve(current);
			await settled();

			await expect.element(page.getByText('Ding Ding')).not.toBeInTheDocument();
		});

		it.each([
			['keyboard', /^Neo65 Cu/, () => vi.mocked(keyboardsApi.getKeyboard), neo65],
			[
				'switch',
				/Ding Ding/,
				() => vi.mocked(switchesApi.getSwitch),
				{ id: 'sw-1', brand: 'Keygeek', name: 'Ding Ding', type: 'Linear' }
			],
			[
				'keycap kit',
				/Fremen — Base/,
				() => vi.mocked(keycapSetsApi.getKeycapSet),
				{ id: 'set-1', brand: 'GMK', name: 'Fremen', kits: [{ kitId: 'base', name: 'Base' }] }
			],
			[
				'artisan',
				/Koi · Ocean/,
				() => vi.mocked(artisansApi.getArtisan),
				{ id: 'art-1', maker: 'Jelly Key', name: 'Koi' }
			]
		] as const)('keeps a %s closed when its response arrives late', async (_, name, api, item) => {
			await renderPage();
			await openCurrent();
			const late = deferred<never>();
			api().mockReturnValueOnce(late.promise);

			await dialog().getByRole('button', { name }).click();
			await expect.element(dialog().getByText('Loading…')).toBeInTheDocument();
			await userEvent.keyboard('{Escape}');
			await vi.waitFor(() => expect(openDialogs()).toBe(1));
			late.resolve(item as never);
			await settled();

			expect(openDialogs()).toBe(1);
		});
	});

	describe('parts of a build', () => {
		it('opens the keyboard', async () => {
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: /^Neo65 Cu/ })
				.click();

			await expect
				.element(page.getByRole('dialog', { name: 'Neo65 Cu' }).last())
				.toBeInTheDocument();
			expect(keyboardsApi.getKeyboard).toHaveBeenLastCalledWith({
				userId: 'user-1',
				keyboardId: 'kb-1'
			});
		});

		it('opens a switch', async () => {
			vi.mocked(switchesApi.getSwitch).mockResolvedValue({
				id: 'sw-1',
				brand: 'Keygeek',
				name: 'Ding Ding',
				type: 'Linear'
			} as never);
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: /Ding Ding/ })
				.click();

			await expect.element(page.getByRole('dialog', { name: /Ding Ding/ })).toBeInTheDocument();
			expect(switchesApi.getSwitch).toHaveBeenCalledWith({ userId: 'user-1', switchId: 'sw-1' });
		});

		it('opens an EC part of an EC build', async () => {
			const ecBuild = build('b-ec', '2026-06-30', {
				buildType: 'EC',
				ecParts: [
					{
						ecPart: { id: 'ec-1', brand: 'Deskeys', name: 'Silicone domes', partType: 'domes' },
						count: 68
					}
				]
			});
			builds.listBuilds.mockResolvedValue({ items: [ecBuild] });
			builds.getBuild.mockResolvedValue(ecBuild);
			vi.mocked(ecPartsApi.getECPart).mockResolvedValue({
				id: 'ec-1',
				brand: 'Deskeys',
				name: 'Silicone domes',
				partType: 'domes',
				domes: { weight: 45 },
				purchases: [{ price: 60, quantity: 110, currency: 'USD' }]
			});
			await renderPage();
			await page.getByRole('button', { name: /Jun 30, 2026/ }).click();

			await dialog().getByRole('button', { name: '68x Silicone domes (Deskeys)' }).click();

			const part = page.getByRole('dialog', { name: 'Silicone domes' });
			await expect.element(part).toBeInTheDocument();
			await expect.element(part).toMatchTextContent('45g');
			await expect.element(part).toMatchTextContent('$60.00');
			expect(ecPartsApi.getECPart).toHaveBeenCalledWith({ userId: 'user-1', ecPartId: 'ec-1' });
		});

		it('opens a keycap kit', async () => {
			vi.mocked(keycapSetsApi.getKeycapSet).mockResolvedValue({
				id: 'set-1',
				brand: 'GMK',
				available: false,
				name: 'Fremen',
				kits: [{ kitId: 'base', name: 'Base' }]
			});
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: /Fremen — Base/ })
				.click();

			await expect.element(page.getByRole('dialog', { name: 'Base' })).toBeInTheDocument();
		});

		it('opens an artisan', async () => {
			vi.mocked(artisansApi.getArtisan).mockResolvedValue({
				id: 'art-1',
				maker: 'Jelly Key',
				name: 'Koi',
				colorway: 'Ocean',
				profile: 'SA',
				available: false,
				visibility: Visibility.Public
			});
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: /Koi · Ocean/ })
				.click();

			const artisan = page.getByRole('dialog', { name: 'Koi' });
			await expect.element(artisan).toBeInTheDocument();
			await expect.element(artisan).toMatchTextContent('SA');
			expect(artisansApi.getArtisan).toHaveBeenCalledWith({ userId: 'user-1', artisanId: 'art-1' });
		});

		it('says so when an artisan fails to load', async () => {
			vi.mocked(artisansApi.getArtisan).mockRejectedValue(new Error('gone'));
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: /Koi · Ocean/ })
				.click();

			await expect.element(page.getByText('Could not load this artisan.')).toBeInTheDocument();
			await expect.element(page.getByRole('dialog', { name: 'Artisan' })).toBeInTheDocument();
		});

		it("pages through the keyboard's photos full size", async () => {
			vi.mocked(keyboardsApi.getKeyboard).mockResolvedValue({
				...neo65,
				images: [
					{ imageId: 'k1', url: `${PIXEL}#k1` },
					{ imageId: 'k2', url: `${PIXEL}#k2` }
				]
			});
			await renderPage();
			await openCurrent();
			await dialog()
				.getByRole('button', { name: /^Neo65 Cu/ })
				.click();

			await page
				.getByRole('dialog', { name: 'Neo65 Cu' })
				.getByRole('button', { name: 'View full size image' })
				.nth(1)
				.click();
			await expect.element(page.getByText('Photo 2 of 2')).toBeInTheDocument();
			await page.getByRole('button', { name: 'Next photo' }).click();

			await expect.element(page.getByText('Photo 1 of 2')).toBeInTheDocument();
		});

		it('says so when a kit has since been deleted', async () => {
			vi.mocked(keycapSetsApi.getKeycapSet).mockResolvedValue({
				id: 'set-1',
				brand: 'GMK',
				available: false,
				name: 'Fremen',
				kits: []
			});
			await renderPage();
			await openCurrent();

			await dialog()
				.getByRole('button', { name: /Fremen — Base/ })
				.click();

			await expect.element(page.getByText('This kit no longer exists.')).toBeInTheDocument();
			await expect.element(page.getByRole('dialog', { name: 'Keycap kit' })).toBeInTheDocument();
		});
	});
});

describe('keyboard builds page image moderation', () => {
	it("doesn't let a build closed before it loaded change its card", async () => {
		const photo = PIXEL;
		builds.listBuilds.mockResolvedValue({
			items: [
				{ ...current, images: [{ imageId: 'img-a', url: photo, status: ImageStatus.Approved }] }
			]
		});
		const late = deferred<Build>();
		builds.getBuild.mockReturnValueOnce(late.promise);
		await renderPage();
		const card = page.getByRole('button', { name: /Jun 30, 2026/ });
		await expect.element(card.getByRole('img')).toHaveAttribute('src', photo);

		await card.click();
		await dialog().getByRole('button', { name: 'Close' }).click();
		late.resolve({
			...current,
			images: [{ imageId: 'img-a', url: photo, status: ImageStatus.Pending }]
		});
		await settled();

		await expect.element(card.getByRole('img')).toHaveAttribute('src', photo);
	});

	it("shows a card's photo once opening the build finds it approved", async () => {
		const photo = PIXEL;
		builds.listBuilds.mockResolvedValue({
			items: [
				{ ...current, images: [{ imageId: 'img-p', url: photo, status: ImageStatus.Pending }] }
			]
		});
		builds.getBuild.mockResolvedValue({
			...current,
			images: [{ imageId: 'img-p', url: photo, status: ImageStatus.Approved }]
		});
		await renderPage();
		const card = page.getByRole('button', { name: /Jun 30, 2026/ });
		await expect.element(card).toBeVisible();
		expect(card.element().querySelector('img')).toBeNull();

		await openCurrent();
		await dialog().getByRole('button', { name: 'Close' }).click();

		await expect.element(card.getByRole('img')).toHaveAttribute('src', photo);
	});

	it('leaves a rejected photo out of the full-size gallery', async () => {
		builds.getBuild.mockResolvedValue({
			...current,
			images: [
				{ imageId: 'img-r', status: ImageStatus.Rejected, rejectionReason: 'Explicit' },
				...current.images!
			]
		});
		await renderPage();
		await openCurrent();

		const shown = () => document.querySelector('img.select-none')?.getAttribute('src');
		await dialog()
			.getByRole('button', { name: 'View full size image', exact: false })
			.first()
			.click();
		await vi.waitFor(() => expect(shown()).toBe(`${PIXEL}#1`));
	});
});

describe('keyboard builds page pending photos', () => {
	const withPhoto = (photo: Partial<GalleryImage>): Build => ({
		...current,
		images: [{ imageId: 'img-new', ...photo }]
	});
	const pendingCurrent = withPhoto({ url: PIXEL, status: ImageStatus.Pending });

	beforeEach(() => {
		builds.listBuilds.mockResolvedValue({ items: [older, pendingCurrent] });
	});

	it('shows the photo on its card once it is approved, and stops checking', async () => {
		builds.getBuild
			.mockResolvedValueOnce(pendingCurrent)
			.mockResolvedValue(withPhoto({ url: PIXEL, status: ImageStatus.Approved }));
		await renderPage();
		const card = page.getByRole('button', { name: /Jun 30, 2026/ });
		await expect.element(card).toBeVisible();

		await runPollChecks();
		expect(card.element().querySelector('img')).toBeNull();
		await runPollChecks();

		await expect.element(card.getByRole('img')).toHaveAttribute('src', PIXEL);
		expect(activePolls()).toBe(0);
	});

	it('updates the open edit form, showing why a photo was rejected', async () => {
		builds.getBuild
			.mockResolvedValueOnce(pendingCurrent)
			.mockResolvedValue(withPhoto({ status: ImageStatus.Rejected, rejectionReason: 'Explicit' }));
		await renderPage();
		await openCurrent();
		await dialog().getByRole('button', { name: 'Edit' }).click();
		await expect.element(dialog().getByTitle('Pending review')).toBeInTheDocument();

		await runPollChecks();

		await expect
			.element(dialog().getByTitle('Removed by moderation: Explicit'))
			.toBeInTheDocument();
		expect(activePolls()).toBe(0);
	});
});
