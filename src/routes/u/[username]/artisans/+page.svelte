<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { Artisan, ArtisanInput } from '@roguekeyboards/mykeebs-api-client';
	import { artisansApi, buildsApi } from '#lib/api/client.js';
	import { artisanCalls } from '#lib/artisan-calls.js';
	import { CollectionPage, singleImage } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionCard from '#lib/components/CollectionCard.svelte';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { artisanFields, artisanSorts, sortsFor } from '#lib/collection-fields.js';
	import { artisanSpecs } from '#lib/artisans.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import ArtisanDetails from '#lib/components/ArtisanDetails.svelte';
	import ArtisanForm from '#lib/components/ArtisanForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);

	let grid = $state<ReturnType<typeof CollectionGrid<Artisan>> | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const collection = new CollectionPage<Artisan, ArtisanInput>({
		noun: 'artisan',
		key: (artisan) => artisan.id,
		...artisanCalls(userContext.userId),
		list: () => grid,
		images: singleImage(),
		getBuild: (buildId) => buildsApi.getBuild({ userId: userContext.userId, buildId })
	});
	const failedImages = collection.failedImages;
	const viewerUrl = $derived(
		collection.modal.mode === 'view' ? shownUrl(collection.modal.item.image) : undefined
	);
</script>

<svelte:head><title>{pageTitle('Artisans', `@${userContext.username}`)}</title></svelte:head>

{#if collection.notice}
	<PageNotice onDismiss={() => (collection.notice = null)}>{collection.notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		artisansApi.listArtisans({ userId, ...request })}
	itemKey={(artisan) => artisan.id}
	emptyMessage="No artisans yet."
	noun={{ one: 'artisan', other: 'artisans' }}
	getName={(artisan) => artisan.name}
	searchFields={artisanFields}
	getOrderStatus={(artisan) => artisan.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add artisan"
	onOpen={(artisan) => collection.open(artisan)}
	sortOptions={sortsFor(artisanSorts, userContext.isOwnProfile)}
>
	{#snippet card(artisan)}
		<CollectionCard
			name={artisan.name}
			subtitle={artisan.maker}
			imageUrl={shownUrl(artisan.image)}
			{failedImages}
			specs={artisanSpecs(artisan)}
			price={formatPrice(artisan.purchase?.price, artisan.purchase?.currency)}
			orderStatus={artisan.purchase?.orderStatus}
			visibility={artisan.visibility}
			onclick={() => collection.open(artisan)}
		/>
	{/snippet}
</CollectionGrid>

<Modal
	open={collection.modal.mode !== 'closed'}
	onClose={() => collection.close()}
	obscured={collection.viewerOpen}
	isDirty={() => form?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if collection.modal.mode === 'view'}
			<VisibilityBadge visibility={collection.modal.item.visibility} />
			<ShareButton
				id={collection.modal.item.id}
				title={collection.modal.item.name}
				visibility={collection.modal.item.visibility}
			/>
		{/if}
	{/snippet}
	{#if collection.modal.mode === 'view'}
		{@const artisan = collection.modal.item}
		<ArtisanDetails
			{artisan}
			username={userContext.username}
			onImageError={() => collection.refetchImages(artisan.id)}
			onImageClick={() => (collection.viewerOpen = true)}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<DeleteControls
				question={`Delete "${artisan.name}"?`}
				onEdit={() => collection.openEdit(artisan)}
				onDelete={() => collection.delete(artisan.id)}
			/>
		{/if}
	{:else if collection.modal.mode === 'create'}
		<ArtisanForm
			userId={userContext.userId}
			saving={collection.saving}
			error={collection.saveError}
			onSubmit={(input, image) => collection.create(input, image ? [image] : [])}
			onCancel={() => collection.close()}
			bind:this={form}
		/>
	{:else if collection.modal.mode === 'edit'}
		{@const artisan = collection.modal.item}
		<ArtisanForm
			userId={userContext.userId}
			initial={artisan}
			saving={collection.saving}
			error={collection.formError}
			onSubmit={(input) => collection.update(artisan.id, input)}
			onCancel={() => (collection.modal = { mode: 'view', item: artisan })}
			onImageUpload={(file) => collection.addPhoto(artisan.id, file)}
			onImageRemove={() => collection.removePhoto(artisan.id)}
			bind:this={form}
		/>
	{/if}
</Modal>

{#if collection.modal.mode === 'view' && viewerUrl}
	<ImageViewer
		open={collection.viewerOpen}
		src={viewerUrl}
		alt={collection.modal.item.name}
		onClose={() => (collection.viewerOpen = false)}
	/>
{/if}
