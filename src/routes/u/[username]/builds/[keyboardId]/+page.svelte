<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type {
		Artisan,
		Build,
		BuildInput,
		ECPart,
		Keyboard,
		Purchase,
		Image,
		Switch as SwitchModel
	} from '@roguekeyboards/mykeebs-api-client';
	import { ResponseError } from '@roguekeyboards/mykeebs-api-client';
	import {
		artisansApi,
		buildsApi,
		ecPartsApi,
		keyboardsApi,
		switchesApi,
		keycapSetsApi
	} from '#lib/api/client.js';
	import { buildSaveFailure, type StaleBuildRefs } from '#lib/build-refs.js';
	import { formatDate, formatPrice } from '#lib/format.js';
	import { perItemImageRefetcher, updateWhere, withFreshImages } from '#lib/stale-images.js';
	import { pollPendingImages } from '#lib/pending-images.svelte.js';
	import { newestFirst } from '#lib/build-groups.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import { stepIndex } from '#lib/step-index.js';
	import { uploadImage } from '#lib/upload.js';
	import { anyPending, primaryImageUrl, shownUrl, viewableImages } from '#lib/image-moderation.js';
	import { getUserContext } from '#lib/user-context.js';
	import Modal from '#lib/components/Modal.svelte';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import BuildDetails from '#lib/components/BuildDetails.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import UnavailableItemNotice from '#lib/components/UnavailableItemNotice.svelte';
	import BuildForm from '#lib/components/BuildForm.svelte';
	import KeyboardDetails from '#lib/components/KeyboardDetails.svelte';
	import SwitchDetails from '#lib/components/SwitchDetails.svelte';
	import ECPartDetails from '#lib/components/ECPartDetails.svelte';
	import KeycapKitDetails from '#lib/components/KeycapKitDetails.svelte';
	import ArtisanDetails from '#lib/components/ArtisanDetails.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);

	const keyboardId = $derived(page.params.keyboardId ?? '');

	type ViewState =
		| { status: 'loading' }
		| { status: 'error'; message: string }
		| { status: 'ready'; keyboard: Keyboard | null; builds: Build[] };

	let view = $state<ViewState>({ status: 'loading' });

	const buildsHeading = $derived(
		view.status === 'ready' ? `${view.keyboard?.name ?? 'Deleted keyboard'} builds` : 'Builds'
	);

	const failedImages = new SvelteSet<string>();
	function mergeFreshImages(fresh: Build, buildId: string) {
		if (selectedBuild?.id === buildId) selectedBuild = withFreshImages(selectedBuild, fresh);
		if (formMode.mode === 'edit' && formMode.build.id === buildId)
			formMode = { mode: 'edit', build: withFreshImages(formMode.build, fresh) };
		if (view.status !== 'ready') return;
		view = {
			...view,
			builds: updateWhere(
				view.builds,
				(build) => build.id === buildId,
				(build) => withFreshImages(build, fresh)
			)
		};
	}
	const fetchBuild = (buildId: string) =>
		buildsApi.getBuild({ userId: userContext.userId, buildId });
	const refetchStaleImages = perItemImageRefetcher(fetchBuild, mergeFreshImages);
	const pendingImages = pollPendingImages(
		{
			key: (build) => build.id,
			hasPending: (build) => anyPending(build.images),
			fetchItem: fetchBuild,
			onFresh: mergeFreshImages
		},
		() => (view.status === 'ready' ? view.builds : [])
	);

	let loadToken = 0;
	let shownKey = '';
	let refreshFailed = $state(false);
	let missingBuild = $state(false);

	async function load(userId: string, kId: string) {
		const token = ++loadToken;
		const key = `${userId}/${kId}`;
		const firstShow = key !== shownKey;
		refreshFailed = false;
		if (firstShow) {
			shownKey = '';
			view = { status: 'loading' };
		}
		try {
			const [keyboard, builds] = await Promise.all([
				keyboardsApi.getKeyboard({ userId, keyboardId: kId }).catch(() => null),
				fetchAllPages((request) => buildsApi.listBuilds({ userId, keyboardId: kId, ...request }))
			]);
			if (token !== loadToken) return;
			builds.sort(newestFirst);
			view = { status: 'ready', keyboard, builds };
			shownKey = key;
			if (firstShow) openRequestedBuild(builds);
		} catch {
			if (token !== loadToken) return;
			if (key === shownKey) refreshFailed = true;
			else view = { status: 'error', message: 'Could not load builds for this keyboard.' };
		}
	}

	function openRequestedBuild(builds: Build[]) {
		missingBuild = false;
		const buildId = page.url.searchParams.get('open');
		if (buildId === null) return;
		const url = new URL(page.url.href);
		url.searchParams.delete('open');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, query only
		replaceState(url, page.state);
		if (builds.some((build) => build.id === buildId)) openBuild(buildId);
		else missingBuild = true;
	}

	$effect(() => {
		if (userContext.userId && keyboardId) load(userContext.userId, keyboardId);
	});

	type FormMode = { mode: 'edit'; build: Build } | { mode: 'closed' };

	let selectedBuild = $state<Build | null>(null);
	let detailError = $state<string | null>(null);
	let detailLoading = $state(false);
	let formMode = $state<FormMode>({ mode: 'closed' });
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let staleRefs = $state<StaleBuildRefs | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let confirmingDelete = $state(false);
	let form = $state<{ isDirty(): boolean } | null>(null);

	let galleryViewerOpen = $state(false);
	let galleryIndex = $state(0);
	const buildGalleryImages = $derived(viewableImages(selectedBuild?.images));

	let keyboardDetail = $state<Keyboard | null>(null);
	let keyboardDetailError = $state<string | null>(null);
	let keyboardDetailLoading = $state(false);
	let keyboardGalleryViewerOpen = $state(false);
	let keyboardGalleryIndex = $state(0);
	const keyboardGalleryImages = $derived(viewableImages(keyboardDetail?.images));

	let switchDetail = $state<SwitchModel | null>(null);
	let switchDetailError = $state<string | null>(null);
	let switchDetailLoading = $state(false);
	let switchViewerOpen = $state(false);
	const switchImageUrl = $derived(shownUrl(switchDetail?.image));

	let ecPartDetail = $state<ECPart | null>(null);
	let ecPartDetailError = $state<string | null>(null);
	let ecPartDetailLoading = $state(false);
	let ecPartViewerOpen = $state(false);
	const ecPartImageUrl = $derived(shownUrl(ecPartDetail?.image));

	let kitDetail = $state<{
		name: string;
		image: Image | undefined;
		purchase: Purchase | undefined;
	} | null>(null);
	let kitDetailError = $state<string | null>(null);
	let kitDetailLoading = $state(false);
	let kitViewerOpen = $state(false);
	const kitImageUrl = $derived(shownUrl(kitDetail?.image));

	let artisanDetail = $state<Artisan | null>(null);
	let artisanDetailError = $state<string | null>(null);
	let artisanDetailLoading = $state(false);
	let artisanViewerOpen = $state(false);
	const artisanImageUrl = $derived(shownUrl(artisanDetail?.image));

	let detailToken = 0;
	let keyboardDetailToken = 0;
	let switchDetailToken = 0;
	let ecPartDetailToken = 0;
	let kitDetailToken = 0;
	let artisanDetailToken = 0;

	async function openBuild(buildId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		const token = ++detailToken;
		detailError = null;
		detailLoading = true;
		selectedBuild = null;
		try {
			const build = await buildsApi.getBuild({ userId, buildId });
			if (token !== detailToken) return;
			mergeFreshImages(build, buildId);
			selectedBuild = build;
		} catch {
			if (token === detailToken) detailError = 'Could not load this build.';
		} finally {
			if (token === detailToken) detailLoading = false;
		}
	}

	function closeModal() {
		detailToken++;
		selectedBuild = null;
		staleRefs = null;
		detailError = null;
		detailLoading = false;
		galleryViewerOpen = false;
		galleryIndex = 0;
		formMode = { mode: 'closed' };
		saveError = null;
		deleteError = null;
		confirmingDelete = false;
	}

	function openEdit(build: Build) {
		saveError = null;
		staleRefs = null;
		formMode = { mode: 'edit', build };
	}

	async function handleUpdate(buildId: string, input: BuildInput) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		try {
			const build = await buildsApi.updateBuild({ userId, buildId, buildInput: input });
			await load(userId, keyboardId);
			if (selectedBuild?.id === buildId) {
				selectedBuild = build;
				formMode = { mode: 'closed' };
			}
		} catch (err) {
			const failure = await buildSaveFailure(err, input, 'Could not save your changes.');
			staleRefs = failure.staleRefs;
			if (err instanceof ResponseError) {
				const body = await err.response.json().catch(() => null);
				console.error('updateBuild failed', err.response.status, body);
			} else {
				console.error('updateBuild failed', err);
			}
			saveError = failure.message;
		} finally {
			saving = false;
		}
	}

	async function refreshEditingBuild(buildId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		const build = await buildsApi.getBuild({ userId, buildId });
		await load(userId, keyboardId);
		if (selectedBuild?.id === buildId) selectedBuild = build;
		if (formMode.mode === 'edit' && formMode.build.id === buildId) {
			formMode = { mode: 'edit', build };
		}
	}

	async function uploadBuildImage(buildId: string, file: File) {
		const userId = userContext.userId;
		if (!userId) return;

		await uploadImage(file, (imageUploadRequest) =>
			buildsApi.createBuildImage({ userId, buildId, imageUploadRequest })
		);
	}

	async function handleImageUpload(buildId: string, file: File) {
		await pendingImages.pause(buildId, async () => {
			await uploadBuildImage(buildId, file);
			await refreshEditingBuild(buildId).catch(() => {});
		});
	}

	async function handleImageRemove(buildId: string, imageId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		await pendingImages.pause(buildId, async () => {
			await buildsApi.deleteBuildImage({ userId, buildId, imageId });
			galleryIndex = 0;
			await refreshEditingBuild(buildId);
		});
	}

	async function deleteBuild(buildId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		deleting = true;
		deleteError = null;
		try {
			await buildsApi.deleteBuild({ userId, buildId });
			await load(userId, keyboardId);
			closeModal();
		} catch {
			deleteError = 'Could not delete this build.';
		} finally {
			deleting = false;
		}
	}

	async function openKeyboardDetail(kId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		const token = ++keyboardDetailToken;
		keyboardDetailError = null;
		keyboardDetailLoading = true;
		keyboardDetail = null;
		try {
			const keyboard = await keyboardsApi.getKeyboard({ userId, keyboardId: kId });
			if (token === keyboardDetailToken) keyboardDetail = keyboard;
		} catch {
			if (token === keyboardDetailToken) keyboardDetailError = 'Could not load this keyboard.';
		} finally {
			if (token === keyboardDetailToken) keyboardDetailLoading = false;
		}
	}

	function closeKeyboardDetail() {
		keyboardDetailToken++;
		keyboardDetail = null;
		keyboardDetailError = null;
		keyboardDetailLoading = false;
		keyboardGalleryViewerOpen = false;
		keyboardGalleryIndex = 0;
	}

	async function openSwitchDetail(switchId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		const token = ++switchDetailToken;
		switchDetailError = null;
		switchDetailLoading = true;
		switchDetail = null;
		try {
			const sw = await switchesApi.getSwitch({ userId, switchId });
			if (token === switchDetailToken) switchDetail = sw;
		} catch {
			if (token === switchDetailToken) switchDetailError = 'Could not load this switch.';
		} finally {
			if (token === switchDetailToken) switchDetailLoading = false;
		}
	}

	function closeSwitchDetail() {
		switchDetailToken++;
		switchDetail = null;
		switchDetailError = null;
		switchDetailLoading = false;
		switchViewerOpen = false;
	}

	async function openECPartDetail(ecPartId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		const token = ++ecPartDetailToken;
		ecPartDetailError = null;
		ecPartDetailLoading = true;
		ecPartDetail = null;
		try {
			const part = await ecPartsApi.getECPart({ userId, ecPartId });
			if (token === ecPartDetailToken) ecPartDetail = part;
		} catch {
			if (token === ecPartDetailToken) ecPartDetailError = 'Could not load this EC part.';
		} finally {
			if (token === ecPartDetailToken) ecPartDetailLoading = false;
		}
	}

	function closeECPartDetail() {
		ecPartDetailToken++;
		ecPartDetail = null;
		ecPartDetailError = null;
		ecPartDetailLoading = false;
		ecPartViewerOpen = false;
	}

	async function openKitDetail(keycapSetId: string, kitId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		const token = ++kitDetailToken;
		kitDetailError = null;
		kitDetailLoading = true;
		kitDetail = null;
		try {
			const set = await keycapSetsApi.getKeycapSet({ userId, keycapSetId });
			if (token !== kitDetailToken) return;
			const kit = set.kits?.find((k) => k.kitId === kitId);
			if (!kit) {
				kitDetailError = 'This kit no longer exists.';
			} else {
				kitDetail = { name: kit.name, image: kit.image, purchase: kit.purchase };
			}
		} catch {
			if (token === kitDetailToken) kitDetailError = 'Could not load this kit.';
		} finally {
			if (token === kitDetailToken) kitDetailLoading = false;
		}
	}

	function closeKitDetail() {
		kitDetailToken++;
		kitDetail = null;
		kitDetailError = null;
		kitDetailLoading = false;
		kitViewerOpen = false;
	}

	async function openArtisanDetail(artisanId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		const token = ++artisanDetailToken;
		artisanDetailError = null;
		artisanDetailLoading = true;
		artisanDetail = null;
		try {
			const artisan = await artisansApi.getArtisan({ userId, artisanId });
			if (token === artisanDetailToken) artisanDetail = artisan;
		} catch {
			if (token === artisanDetailToken) artisanDetailError = 'Could not load this artisan.';
		} finally {
			if (token === artisanDetailToken) artisanDetailLoading = false;
		}
	}

	function closeArtisanDetail() {
		artisanDetailToken++;
		artisanDetail = null;
		artisanDetailError = null;
		artisanDetailLoading = false;
		artisanViewerOpen = false;
	}

	const anyNestedOpen = $derived(
		keyboardDetailLoading ||
			keyboardDetailError !== null ||
			keyboardDetail !== null ||
			switchDetailLoading ||
			switchDetailError !== null ||
			switchDetail !== null ||
			ecPartDetailLoading ||
			ecPartDetailError !== null ||
			ecPartDetail !== null ||
			kitDetailLoading ||
			kitDetailError !== null ||
			kitDetail !== null ||
			artisanDetailLoading ||
			artisanDetailError !== null ||
			artisanDetail !== null ||
			galleryViewerOpen
	);
</script>

<svelte:head><title>{pageTitle(buildsHeading, `@${userContext.username}`)}</title></svelte:head>

<div class="p-4">
	<a
		href={resolve('/u/[username]/builds', { username: userContext.username })}
		class="text-muted text-sm hover:underline"
	>
		&larr; All builds
	</a>
</div>

{#if view.status === 'loading'}
	<p class="text-muted p-16 text-center font-mono text-sm tracking-wide" role="status">
		Loading&hellip;
	</p>
{:else if view.status === 'error'}
	<p class="p-16 text-center text-lg" role="alert" style="color: var(--danger)">{view.message}</p>
{:else}
	{@const { keyboard, builds } = view}
	{@const headerImageUrl = primaryImageUrl(keyboard?.images)}
	{#if missingBuild}
		<UnavailableItemNotice noun="build" onDismiss={() => (missingBuild = false)} />
	{/if}
	{#if refreshFailed}
		<p class="px-4 pb-4 text-center text-sm" role="alert" style="color: var(--danger)">
			Could not refresh this list, so it may be out of date.
		</p>
	{/if}
	<div class="flex items-center gap-3 px-4">
		{#if keyboard && headerImageUrl}
			<img
				src={headerImageUrl}
				alt={keyboard.name}
				class="kc-thumb h-16 w-16 shrink-0 object-contain"
				decoding="async"
			/>
		{/if}
		<div>
			<h2 class="heading-lg text-2xl">{keyboard?.name ?? 'Deleted keyboard'}</h2>
			{#if keyboard?.brand}
				<p class="text-muted">{keyboard.brand}</p>
			{/if}
		</div>
	</div>

	{#if builds.length === 0}
		<p class="text-muted p-16 text-center text-xl font-semibold">No builds for this keyboard.</p>
	{:else}
		<ol class="kc-build-timeline mt-8 px-4">
			{#each builds as build, index (build.id)}
				{@const imageUrl = primaryImageUrl(build.images)}
				<li class="kc-build-timeline-item">
					<button
						type="button"
						class="kc-build-timeline-dot"
						class:kc-build-timeline-dot-current={index === 0}
						aria-hidden="true"
						tabindex="-1"
						onclick={() => openBuild(build.id)}
					></button>
					<button
						type="button"
						class="kc-card flex w-full items-center gap-3 overflow-hidden p-3 text-left"
						onclick={() => openBuild(build.id)}
					>
						{#if imageUrl && !failedImages.has(imageUrl)}
							<img
								src={imageUrl}
								alt={keyboard?.name ?? 'Build'}
								class="kc-thumb h-20 w-20 shrink-0 object-contain"
								loading="lazy"
								decoding="async"
								onerror={() => {
									failedImages.add(imageUrl);
									refetchStaleImages(build.id);
								}}
							/>
						{/if}
						<div>
							<div class="flex flex-wrap items-center gap-2">
								<span class="heading-lg text-base">{formatDate(build.buildDate) ?? 'Undated'}</span>
								{#if index === 0}
									<span class="status-badge status-default">Current</span>
								{/if}
							</div>
							{#if showPrice && formatPrice(build.totalCost, build.currency)}
								<p class="text-faint font-mono text-xs">
									{formatPrice(build.totalCost, build.currency)}
								</p>
							{/if}
						</div>
					</button>
				</li>
			{/each}
		</ol>
	{/if}
{/if}

<Modal
	open={detailLoading || detailError !== null || selectedBuild !== null}
	label="Build"
	onClose={closeModal}
	wide
	obscured={anyNestedOpen && formMode.mode !== 'edit'}
	isDirty={() => form?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if selectedBuild && formMode.mode !== 'edit'}
			<VisibilityBadge visibility={selectedBuild.visibility} />
			<ShareButton
				id={selectedBuild.id}
				title="{selectedBuild.keyboard.name} build"
				visibility={selectedBuild.visibility}
			/>
		{/if}
	{/snippet}
	{#if detailLoading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if detailError}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">{detailError}</p>
	{:else if formMode.mode === 'edit'}
		{@const build = formMode.build}
		<BuildForm
			initial={build}
			{saving}
			error={saveError}
			{staleRefs}
			onSubmit={(input) => handleUpdate(build.id, input)}
			onCancel={() => {
				formMode = { mode: 'closed' };
			}}
			onImageUpload={(file) => handleImageUpload(build.id, file)}
			onImageRemove={(imageId) => handleImageRemove(build.id, imageId)}
			bind:this={form}
		/>
	{:else if selectedBuild}
		{@const build = selectedBuild}
		<BuildDetails
			{build}
			onKeyboardClick={openKeyboardDetail}
			onSwitchClick={openSwitchDetail}
			onECPartClick={openECPartDetail}
			onKeycapKitClick={openKitDetail}
			onArtisanClick={openArtisanDetail}
			onImageClick={(index) => {
				galleryIndex = index;
				galleryViewerOpen = true;
			}}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<div
				class="mt-6 flex flex-wrap items-center gap-2 border-t pt-4"
				style="border-color: var(--border)"
			>
				<button type="button" class="btn" onclick={() => openEdit(build)}>Edit</button>
				{#if confirmingDelete}
					<span class="text-sm">Delete this build?</span>
					<button
						type="button"
						class="btn"
						style="color: var(--danger)"
						disabled={deleting}
						onclick={() => deleteBuild(build.id)}
					>
						{deleting ? 'Deleting…' : 'Confirm delete'}
					</button>
					<button
						type="button"
						class="btn"
						disabled={deleting}
						onclick={() => (confirmingDelete = false)}
					>
						Cancel
					</button>
				{:else}
					<button
						type="button"
						class="btn"
						style="color: var(--danger)"
						onclick={() => (confirmingDelete = true)}
					>
						Delete
					</button>
				{/if}
			</div>
			{#if deleteError}
				<p class="mt-2 text-sm" role="alert" style="color: var(--danger)">{deleteError}</p>
			{/if}
		{/if}
	{/if}
</Modal>

{#if buildGalleryImages.length > 0}
	{@const images = buildGalleryImages}
	<ImageViewer
		open={galleryViewerOpen}
		src={images[Math.min(galleryIndex, images.length - 1)].url}
		alt="Build"
		index={Math.min(galleryIndex, images.length - 1)}
		count={images.length}
		onClose={() => (galleryViewerOpen = false)}
		onPrev={images.length > 1
			? () => (galleryIndex = stepIndex(galleryIndex, -1, images.length))
			: undefined}
		onNext={images.length > 1
			? () => (galleryIndex = stepIndex(galleryIndex, 1, images.length))
			: undefined}
	/>
{/if}

<Modal
	open={keyboardDetailLoading || keyboardDetailError !== null || keyboardDetail !== null}
	label="Keyboard"
	onClose={closeKeyboardDetail}
	obscured={keyboardGalleryViewerOpen}
>
	{#if keyboardDetailLoading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if keyboardDetailError}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">
			{keyboardDetailError}
		</p>
	{:else if keyboardDetail}
		<KeyboardDetails
			keyboard={keyboardDetail}
			onImageClick={(index) => {
				keyboardGalleryIndex = index;
				keyboardGalleryViewerOpen = true;
			}}
			{showPrice}
		/>
	{/if}
</Modal>

{#if keyboardDetail && keyboardGalleryImages.length > 0}
	{@const images = keyboardGalleryImages}
	<ImageViewer
		open={keyboardGalleryViewerOpen}
		src={images[Math.min(keyboardGalleryIndex, images.length - 1)].url}
		alt={keyboardDetail.name}
		index={Math.min(keyboardGalleryIndex, images.length - 1)}
		count={images.length}
		onClose={() => (keyboardGalleryViewerOpen = false)}
		onPrev={images.length > 1
			? () => (keyboardGalleryIndex = stepIndex(keyboardGalleryIndex, -1, images.length))
			: undefined}
		onNext={images.length > 1
			? () => (keyboardGalleryIndex = stepIndex(keyboardGalleryIndex, 1, images.length))
			: undefined}
	/>
{/if}

<Modal
	open={switchDetailLoading || switchDetailError !== null || switchDetail !== null}
	label="Switch"
	onClose={closeSwitchDetail}
	obscured={switchViewerOpen}
>
	{#if switchDetailLoading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if switchDetailError}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">
			{switchDetailError}
		</p>
	{:else if switchDetail}
		<SwitchDetails sw={switchDetail} onImageClick={() => (switchViewerOpen = true)} {showPrice} />
	{/if}
</Modal>

{#if switchDetail && switchImageUrl}
	<ImageViewer
		open={switchViewerOpen}
		src={switchImageUrl}
		alt={switchDetail.name}
		onClose={() => (switchViewerOpen = false)}
	/>
{/if}

<Modal
	open={ecPartDetailLoading || ecPartDetailError !== null || ecPartDetail !== null}
	label="EC part"
	onClose={closeECPartDetail}
	obscured={ecPartViewerOpen}
>
	{#if ecPartDetailLoading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if ecPartDetailError}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">
			{ecPartDetailError}
		</p>
	{:else if ecPartDetail}
		<ECPartDetails part={ecPartDetail} onImageClick={() => (ecPartViewerOpen = true)} {showPrice} />
	{/if}
</Modal>

{#if ecPartDetail && ecPartImageUrl}
	<ImageViewer
		open={ecPartViewerOpen}
		src={ecPartImageUrl}
		alt={ecPartDetail.name}
		onClose={() => (ecPartViewerOpen = false)}
	/>
{/if}

<Modal
	open={kitDetailLoading || kitDetailError !== null || kitDetail !== null}
	label="Keycap kit"
	onClose={closeKitDetail}
	obscured={kitViewerOpen}
>
	{#if kitDetailLoading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if kitDetailError}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">
			{kitDetailError}
		</p>
	{:else if kitDetail}
		{@const kit = kitDetail}
		<KeycapKitDetails
			name={kit.name}
			image={kit.image}
			imageFailed={false}
			onImageError={() => {}}
			onImageClick={() => (kitViewerOpen = true)}
			purchase={kit.purchase}
			{showPrice}
		/>
	{/if}
</Modal>

{#if kitDetail && kitImageUrl}
	<ImageViewer
		open={kitViewerOpen}
		src={kitImageUrl}
		alt={kitDetail.name}
		onClose={() => (kitViewerOpen = false)}
	/>
{/if}

<Modal
	open={artisanDetailLoading || artisanDetailError !== null || artisanDetail !== null}
	label="Artisan"
	onClose={closeArtisanDetail}
	obscured={artisanViewerOpen}
>
	{#if artisanDetailLoading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if artisanDetailError}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">
			{artisanDetailError}
		</p>
	{:else if artisanDetail}
		<ArtisanDetails
			artisan={artisanDetail}
			username={userContext.username}
			onImageClick={() => (artisanViewerOpen = true)}
			{showPrice}
		/>
	{/if}
</Modal>

{#if artisanDetail && artisanImageUrl}
	<ImageViewer
		open={artisanViewerOpen}
		src={artisanImageUrl}
		alt={artisanDetail.name}
		onClose={() => (artisanViewerOpen = false)}
	/>
{/if}
