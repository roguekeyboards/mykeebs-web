<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import { SvelteSet } from 'svelte/reactivity';
	import type { Build, BuildInput } from '@roguekeyboards/mykeebs-api-client';
	import { resolve } from '$app/paths';
	import { buildsApi } from '#lib/api/client.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import { stagedUploadMessage, uploadImage, uploadEach } from '#lib/upload.js';
	import { anyPending, primaryImageUrl } from '#lib/image-moderation.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { groupByKeyboard, type KeyboardBuildGroup } from '#lib/build-groups.js';
	import { perItemImageRefetcher, withFreshImages } from '#lib/stale-images.js';
	import { pollPendingImages } from '#lib/pending-images.svelte.js';
	import { buildSaveFailure, type StaleBuildRefs } from '#lib/build-refs.js';
	import { formatDate, formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionCard from '#lib/components/CollectionCard.svelte';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { buildFields, buildSorts, sortsFor } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import BuildForm from '#lib/components/BuildForm.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);

	// Grouping needs every build up front, so they're handed back as one page.
	async function fetchGroupedBuilds(userId: string) {
		const allBuilds = await fetchAllPages((request) =>
			buildsApi.listBuilds({ userId, ...request })
		);
		return { items: groupByKeyboard(allBuilds) };
	}

	type FormMode = { mode: 'create' } | { mode: 'closed' };

	let failedImages = new SvelteSet<string>();
	const fetchBuild = (buildId: string) =>
		buildsApi.getBuild({ userId: userContext.userId, buildId });

	function mergeFreshImages(fresh: Build, buildId: string) {
		grid?.updateItem(fresh.keyboard.id, (group) =>
			group.current.id === buildId
				? { ...group, current: withFreshImages(group.current, fresh) }
				: group
		);
	}

	const refetchStaleImages = perItemImageRefetcher(fetchBuild, mergeFreshImages);
	pollPendingImages(
		{
			key: (build) => build.id,
			hasPending: (build) => anyPending(build.images),
			fetchItem: fetchBuild,
			onFresh: mergeFreshImages
		},
		() => grid?.getItems().map((group) => group.current)
	);
	let formMode = $state<FormMode>({ mode: 'closed' });
	let grid = $state<ReturnType<typeof CollectionGrid<KeyboardBuildGroup>> | null>(null);
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let notice = $state<{ message: string; keyboardId: string } | null>(null);
	let staleRefs = $state<StaleBuildRefs | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	function closeModal() {
		formMode = { mode: 'closed' };
		saveError = null;
		staleRefs = null;
	}

	function openCreate() {
		notice = null;
		saveError = null;
		staleRefs = null;
		formMode = { mode: 'create' };
	}

	async function handleCreate(input: BuildInput, stagedImages?: File[]) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		try {
			const build = await buildsApi.createBuild({ userId, buildInput: input });
			const photoFailure = await uploadEach(stagedImages ?? [], (file) =>
				uploadBuildImage(build.id, file)
			);
			await grid?.refresh().catch(() => {});
			closeModal();
			if (photoFailure)
				notice = {
					message: stagedUploadMessage('build', photoFailure, false),
					keyboardId: build.keyboard.id
				};
		} catch (err) {
			const failure = await buildSaveFailure(err, input, 'Could not create this build.');
			staleRefs = failure.staleRefs;
			saveError = failure.message;
		} finally {
			saving = false;
		}
	}

	async function uploadBuildImage(buildId: string, file: File) {
		const userId = userContext.userId;
		if (!userId) return;

		await uploadImage(file, (imageUploadRequest) =>
			buildsApi.createBuildImage({ userId, buildId, imageUploadRequest })
		);
	}
</script>

<svelte:head><title>{pageTitle('Builds', `@${userContext.username}`)}</title></svelte:head>

{#if notice}
	<PageNotice onDismiss={() => (notice = null)}>
		{notice.message}
		<a
			class="underline"
			href={resolve('/u/[username]/builds/[keyboardId]', {
				username: userContext.username,
				keyboardId: notice.keyboardId
			})}
		>
			See this keyboard's builds
		</a>
	</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={fetchGroupedBuilds}
	itemKey={(group) => group.keyboardId}
	emptyMessage="No builds yet."
	noun={{ one: 'keyboard', other: 'keyboards' }}
	getName={(group) => group.current.keyboard.name}
	searchFields={buildFields}
	onAdd={userContext.isOwnProfile ? openCreate : undefined}
	addLabel="Add build"
	sortOptions={sortsFor(buildSorts, userContext.isOwnProfile)}
>
	{#snippet card(group)}
		{@const build = group.current}
		<CollectionCard
			name={build.keyboard.name}
			subtitle={build.keyboard.brand}
			imageUrl={primaryImageUrl(build.images)}
			{failedImages}
			onImageError={() => refetchStaleImages(build.id)}
			specs={[
				formatDate(build.buildDate),
				group.buildCount > 1 ? `${group.buildCount} builds` : undefined
			]}
			price={showPrice ? formatPrice(build.totalCost, build.currency) : undefined}
			visibility={build.visibility}
			mixedVisibility={group.mixedVisibility}
			href={resolve('/u/[username]/builds/[keyboardId]', {
				username: userContext.username,
				keyboardId: group.keyboardId
			})}
		/>
	{/snippet}
</CollectionGrid>

<Modal
	open={formMode.mode === 'create'}
	onClose={closeModal}
	wide
	isDirty={() => form?.isDirty() ?? false}
>
	{#if formMode.mode === 'create'}
		<BuildForm
			{saving}
			error={saveError}
			{staleRefs}
			onSubmit={handleCreate}
			onCancel={closeModal}
			bind:this={form}
		/>
	{/if}
</Modal>
