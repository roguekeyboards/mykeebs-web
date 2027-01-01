<script lang="ts">
	import PageStatus from '#lib/components/PageStatus.svelte';
	import { logApiError } from '#lib/api/problem.js';
	import { pageTitle } from '#lib/page-title.js';
	import { Plus } from '@lucide/svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { currentUrl } from '#lib/current-url.js';
	import { replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type {
		Artisan,
		Build,
		BuildInput,
		ECPart,
		Keyboard,
		KeycapKit,
		Switch as SwitchModel
	} from '@roguekeyboards/mykeebs-api-client';
	import {
		artisansApi,
		buildsApi,
		ecPartsApi,
		keyboardsApi,
		switchesApi,
		keycapSetsApi
	} from '#lib/api/client.js';
	import { buildSaveFailure, type StaleBuildRefs } from '#lib/build-refs.js';
	import { nextBuildPrefill, type BuildPrefill } from '#lib/build-form.js';
	import { formatDate, formatPrice } from '#lib/format.js';
	import { perItemImageRefetcher, updateWhere, withFreshImages } from '#lib/stale-images.js';
	import { pollPendingImages } from '#lib/pending-images.svelte.js';
	import { newestFirst } from '#lib/build-groups.js';
	import { countSuffix } from '#lib/collection-count.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import { stagedUploadOutcome, uploadEach, uploadImage } from '#lib/upload.js';
	import { anyPending, primaryImageUrl, viewableImages } from '#lib/image-moderation.js';
	import { ORDER_NOT_SAVED, withImageOrder, withImagesFrom } from '#lib/image-order.js';
	import { getUserContext } from '#lib/user-context.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import DetailModal from '#lib/components/DetailModal.svelte';
	import { detailLoader } from '#lib/detail-loader.svelte.js';
	import GalleryViewer from '#lib/components/GalleryViewer.svelte';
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
	let loadToken = 0;
	let shownKey = '';
	let refreshFailed = $state(false);
	let missingBuild = $state(false);

	const buildsHeading = $derived(
		view.status === 'ready' ? `${view.keyboard?.name ?? 'Deleted keyboard'} builds` : 'Builds'
	);

	type FormMode =
		{ mode: 'create'; prefill: BuildPrefill } | { mode: 'edit'; build: Build } | { mode: 'closed' };

	let selectedBuild = $state<Build | null>(null);
	let detailError = $state<string | null>(null);
	let detailLoading = $state(false);
	let formMode = $state<FormMode>({ mode: 'closed' });
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let photoNotice = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let staleRefs = $state<StaleBuildRefs | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	let galleryViewerOpen = $state(false);
	let galleryIndex = $state(0);
	const buildGalleryImages = $derived(viewableImages(selectedBuild?.images));

	let detailToken = 0;

	const keyboardDetail = detailLoader<Keyboard>({ failed: 'Could not load this keyboard.' });
	const switchDetail = detailLoader<SwitchModel>({ failed: 'Could not load this switch.' });
	const ecPartDetail = detailLoader<ECPart>({ failed: 'Could not load this EC part.' });
	const kitDetail = detailLoader<KeycapKit>({
		failed: 'Could not load this kit.',
		missing: 'This kit no longer exists.'
	});
	const artisanDetail = detailLoader<Artisan>({ failed: 'Could not load this artisan.' });

	const failedImages = new SvelteSet<string>();
	function mergeFreshImages(fresh: Build, buildId: string) {
		if (selectedBuild?.id === buildId) selectedBuild = withFreshImages(selectedBuild, fresh);
		if (formMode.mode === 'edit' && formMode.build.id === buildId)
			formMode = { mode: 'edit', build: withFreshImages(formMode.build, fresh) };
		updateBuildRow(buildId, (build) => withFreshImages(build, fresh));
	}
	function updateBuildRow(buildId: string, update: (build: Build) => Build) {
		if (view.status !== 'ready') return;
		view = {
			...view,
			builds: updateWhere(view.builds, (build) => build.id === buildId, update)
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
		const address = currentUrl();
		const buildId = address.searchParams.get('open');
		if (buildId === null) return;
		const url = new URL(address.href);
		url.searchParams.delete('open');
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- same page, query only
		replaceState(url, page.state);
		if (builds.some((build) => build.id === buildId)) openBuild(buildId);
		else missingBuild = true;
	}

	$effect(() => {
		if (userContext.userId && keyboardId) load(userContext.userId, keyboardId);
	});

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
		photoNotice = null;
	}

	function openCreate(keyboard: Keyboard, previous: Build | undefined) {
		notice = null;
		saveError = null;
		photoNotice = null;
		staleRefs = null;
		formMode = { mode: 'create', prefill: nextBuildPrefill(keyboard, previous) };
	}

	async function handleCreate(input: BuildInput, stagedImages: File[] = []) {
		const userId = userContext.userId;
		if (!userId) return;

		const opened = formMode;
		const stillOpen = () => formMode === opened;
		saving = true;
		saveError = null;
		try {
			const build = await buildsApi.createBuild({ userId, buildInput: input });
			const photoFailure = await pendingImages.pause(build.id, async () => {
				const failure = await uploadEach(stagedImages, (file) => uploadBuildImage(build.id, file));
				await load(userId, keyboardId);
				return failure;
			});
			const photos = stagedUploadOutcome('build', photoFailure, true);
			if (stillOpen() && photos.reopen) {
				const fresh = await fetchBuild(build.id).catch(() => build);
				if (stillOpen()) {
					selectedBuild = fresh;
					openEdit(fresh);
					photoNotice = photos.message;
					return;
				}
			}
			if (stillOpen()) closeModal();
			notice = photos.message;
		} catch (err) {
			void logApiError('createBuild', err);
			const failure = await buildSaveFailure(err, input, 'Could not create this build.');
			if (!stillOpen()) {
				notice = failure.message;
				return;
			}
			staleRefs = failure.staleRefs;
			saveError = failure.message;
		} finally {
			saving = false;
		}
	}

	function openEdit(build: Build) {
		saveError = null;
		photoNotice = null;
		staleRefs = null;
		formMode = { mode: 'edit', build };
	}

	async function handleUpdate(buildId: string, input: BuildInput, imageOrder?: string[]) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		try {
			let build = await buildsApi.updateBuild({ userId, buildId, buildInput: input });
			if (imageOrder) {
				if (!(await saveImageOrder(buildId, imageOrder))) {
					await showOrderNotSaved(build);
					return;
				}
				build = withImageOrder(build, imageOrder);
			}
			await load(userId, keyboardId);
			// mykeebs-api's reads can lag a write, so the reloaded list may still have the old order.
			if (imageOrder) updateBuildRow(buildId, (row) => withImageOrder(row, imageOrder));
			if (selectedBuild?.id === buildId) {
				selectedBuild = build;
				formMode = { mode: 'closed' };
			}
		} catch (err) {
			void logApiError('updateBuild', err);
			const failure = await buildSaveFailure(err, input, 'Could not save your changes.');
			if (formMode.mode !== 'edit' || formMode.build.id !== buildId) return;
			staleRefs = failure.staleRefs;
			saveError = failure.message;
		} finally {
			saving = false;
		}
	}

	// Only the photos come from the re-fetch: it can lag the save, and the rest is known.
	async function showOrderNotSaved(saved: Build) {
		const isEditing = () => formMode.mode === 'edit' && formMode.build.id === saved.id;
		if (isEditing()) {
			staleRefs = null;
			saveError = ORDER_NOT_SAVED;
		}
		const show = (build: Build) => {
			updateBuildRow(build.id, () => build);
			if (selectedBuild?.id === build.id) selectedBuild = build;
			if (isEditing()) formMode = { mode: 'edit', build };
		};
		show(saved);
		const fresh = await fetchBuild(saved.id).catch(() => null);
		if (fresh) show(withImagesFrom(saved, fresh));
	}

	async function saveImageOrder(buildId: string, imageIds: string[]): Promise<boolean> {
		const userId = userContext.userId;
		try {
			await pendingImages.pause(buildId, () =>
				buildsApi.reorderBuildImages({
					userId,
					buildId,
					imageOrder: { imageIds: new Set(imageIds) }
				})
			);
			return true;
		} catch (err) {
			void logApiError('reorderBuildImages', err);
			return false;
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
		photoNotice = null;
		await pendingImages.pause(buildId, async () => {
			await uploadBuildImage(buildId, file);
			await refreshEditingBuild(buildId).catch(() => {});
		});
	}

	async function handleImageRemove(buildId: string, imageId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		photoNotice = null;
		await pendingImages.pause(buildId, async () => {
			await buildsApi.deleteBuildImage({ userId, buildId, imageId });
			galleryIndex = 0;
			await refreshEditingBuild(buildId);
		});
	}

	async function deleteBuild(buildId: string) {
		const userId = userContext.userId;
		try {
			await buildsApi.deleteBuild({ userId, buildId });
			await load(userId, keyboardId);
			if (selectedBuild?.id === buildId) closeModal();
		} catch {
			return { error: 'Could not delete this build.' };
		}
	}

	function openKeyboardDetail(kId: string) {
		const userId = userContext.userId;
		if (userId)
			void keyboardDetail.load(() => keyboardsApi.getKeyboard({ userId, keyboardId: kId }));
	}

	function openSwitchDetail(switchId: string) {
		const userId = userContext.userId;
		if (userId) void switchDetail.load(() => switchesApi.getSwitch({ userId, switchId }));
	}

	function openECPartDetail(ecPartId: string) {
		const userId = userContext.userId;
		if (userId) void ecPartDetail.load(() => ecPartsApi.getECPart({ userId, ecPartId }));
	}

	function openKitDetail(keycapSetId: string, kitId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		void kitDetail.load(async () => {
			const set = await keycapSetsApi.getKeycapSet({ userId, keycapSetId });
			return set.kits?.find((kit) => kit.kitId === kitId) ?? null;
		});
	}

	function openArtisanDetail(artisanId: string) {
		const userId = userContext.userId;
		if (userId) void artisanDetail.load(() => artisansApi.getArtisan({ userId, artisanId }));
	}

	const anyNestedOpen = $derived(
		[keyboardDetail, switchDetail, ecPartDetail, kitDetail, artisanDetail].some(
			(detail) => detail.open
		) || galleryViewerOpen
	);
</script>

<svelte:head><title>{pageTitle(buildsHeading, `@${userContext.username}`)}</title></svelte:head>

<div class="py-4">
	<a
		href={resolve('/u/[username]/builds', { username: userContext.username })}
		class="text-muted text-sm hover:underline"
	>
		&larr; All builds
	</a>
</div>

{#if view.status === 'loading'}
	<PageStatus />
{:else if view.status === 'error'}
	<PageStatus kind="error">{view.message}</PageStatus>
{:else}
	{@const { keyboard, builds } = view}
	{@const headerImageUrl = primaryImageUrl(keyboard?.images)}
	{#if missingBuild}
		<UnavailableItemNotice class="mb-4" noun="build" onDismiss={() => (missingBuild = false)} />
	{/if}
	{#if notice}
		<PageNotice class="mb-4" onDismiss={() => (notice = null)}>{notice}</PageNotice>
	{/if}
	{#if refreshFailed}
		<p class="pb-4 text-center text-sm" role="alert" style="color: var(--danger)">
			Could not refresh this list, so it may be out of date.
		</p>
	{/if}
	<div class="flex items-center gap-3">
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
		{#if keyboard && userContext.isOwnProfile}
			<button
				type="button"
				class="btn-icon btn-accent ml-auto shrink-0"
				aria-label="Add build"
				onclick={() => openCreate(keyboard, builds[0])}
			>
				<Plus class="mx-auto h-5 w-5" />
			</button>
		{/if}
	</div>

	{#if builds.length === 0}
		<PageStatus kind="empty">No builds for this keyboard.</PageStatus>
	{:else}
		<p class="collection-count mt-8">
			<span class="collection-count-number">{builds.length}</span>
			{countSuffix(builds.length, false, { one: 'build', other: 'builds' })}
		</p>
		<ol class="kc-build-timeline mt-3">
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
	open={detailLoading ||
		detailError !== null ||
		selectedBuild !== null ||
		formMode.mode === 'create'}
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
		<PageStatus compact />
	{:else if detailError}
		<PageStatus kind="error" compact>{detailError}</PageStatus>
	{:else if formMode.mode === 'create'}
		<BuildForm
			prefill={formMode.prefill}
			{saving}
			error={saveError}
			{staleRefs}
			onSubmit={handleCreate}
			onCancel={closeModal}
			bind:this={form}
		/>
	{:else if formMode.mode === 'edit'}
		{@const build = formMode.build}
		<BuildForm
			initial={build}
			{saving}
			error={[saveError, photoNotice].filter(Boolean).join(' ') || null}
			{staleRefs}
			onSubmit={(input, _images, imageOrder) => handleUpdate(build.id, input, imageOrder)}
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
			onImageError={() => refetchStaleImages(build.id)}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			{#key build.id}
				<DeleteControls
					question="Delete this build?"
					onEdit={() => openEdit(build)}
					onDelete={() => deleteBuild(build.id)}
				/>
			{/key}
		{/if}
	{/if}
</Modal>

<GalleryViewer
	open={galleryViewerOpen}
	images={buildGalleryImages}
	alt="Build"
	bind:index={galleryIndex}
	onClose={() => (galleryViewerOpen = false)}
/>

<DetailModal
	detail={keyboardDetail}
	label="Keyboard"
	images={(keyboard) => viewableImages(keyboard.images)}
	alt={(keyboard) => keyboard.name}
>
	{#snippet children(keyboard, view)}
		<KeyboardDetails {keyboard} onImageClick={view} {showPrice} />
	{/snippet}
</DetailModal>

<DetailModal
	detail={switchDetail}
	label="Switch"
	images={(sw) => viewableImages(sw.image && [sw.image])}
	alt={(sw) => sw.name}
>
	{#snippet children(sw, view)}
		<SwitchDetails {sw} onImageClick={() => view(0)} {showPrice} />
	{/snippet}
</DetailModal>

<DetailModal
	detail={ecPartDetail}
	label="EC part"
	images={(part) => viewableImages(part.image && [part.image])}
	alt={(part) => part.name}
>
	{#snippet children(part, view)}
		<ECPartDetails {part} onImageClick={() => view(0)} {showPrice} />
	{/snippet}
</DetailModal>

<DetailModal
	detail={kitDetail}
	label="Keycap kit"
	images={(kit) => viewableImages(kit.image && [kit.image])}
	alt={(kit) => kit.name}
>
	{#snippet children(kit, view)}
		<KeycapKitDetails
			name={kit.name}
			image={kit.image}
			imageFailed={false}
			onImageError={() => {}}
			onImageClick={() => view(0)}
			purchase={kit.purchase}
			{showPrice}
		/>
	{/snippet}
</DetailModal>

<DetailModal
	detail={artisanDetail}
	label="Artisan"
	images={(artisan) => viewableImages(artisan.image && [artisan.image])}
	alt={(artisan) => artisan.name}
>
	{#snippet children(artisan, view)}
		<ArtisanDetails
			{artisan}
			username={userContext.username}
			onImageClick={() => view(0)}
			{showPrice}
		/>
	{/snippet}
</DetailModal>
