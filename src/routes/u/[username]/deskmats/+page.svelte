<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { Deskmat, DeskmatInput } from '@roguekeyboards/mykeebs-api-client';
	import { deskmatsApi } from '#lib/api/client.js';
	import { CollectionPage, galleryImages } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionCard from '#lib/components/CollectionCard.svelte';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { deskmatFields, deskmatSorts, sortsFor } from '#lib/collection-fields.js';
	import { deskmatSpecs } from '#lib/deskmats.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { primaryImageUrl, viewableImages } from '#lib/image-moderation.js';
	import GalleryViewer from '#lib/components/GalleryViewer.svelte';
	import DeskmatDetails from '#lib/components/DeskmatDetails.svelte';
	import DeskmatForm from '#lib/components/DeskmatForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);
	const userId = userContext.userId;

	let grid = $state<ReturnType<typeof CollectionGrid<Deskmat>> | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const collection = new CollectionPage<Deskmat, DeskmatInput>({
		noun: 'deskmat',
		key: (deskmat) => deskmat.id,
		get: (deskmatId) => deskmatsApi.getDeskmat({ userId, deskmatId }),
		create: (deskmatInput) => deskmatsApi.createDeskmat({ userId, deskmatInput }),
		update: (deskmatId, deskmatInput) =>
			deskmatsApi.updateDeskmat({ userId, deskmatId, deskmatInput }),
		delete: (deskmatId) => deskmatsApi.deleteDeskmat({ userId, deskmatId }),
		uploadImage: (deskmatId, file) =>
			uploadImage(file, (imageUploadRequest) =>
				deskmatsApi.createDeskmatImage({ userId, deskmatId, imageUploadRequest })
			),
		deleteImage: (deskmatId, imageId) =>
			deskmatsApi.deleteDeskmatImage({ userId, deskmatId, imageId }),
		reorderImages: (deskmatId, imageIds) =>
			deskmatsApi.reorderDeskmatImages({
				userId,
				deskmatId,
				imageOrder: { imageIds: new Set(imageIds) }
			}),
		list: () => grid,
		images: galleryImages()
	});
	const failedImages = collection.failedImages;
	const shownImages = $derived(
		collection.modal.mode === 'view' ? viewableImages(collection.modal.item.images) : []
	);
</script>

<svelte:head><title>{pageTitle('Deskmats', `@${userContext.username}`)}</title></svelte:head>

{#if collection.notice}
	<PageNotice onDismiss={() => (collection.notice = null)}>{collection.notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		deskmatsApi.listDeskmats({ userId, ...request })}
	itemKey={(deskmat) => deskmat.id}
	emptyMessage="No deskmats yet."
	noun={{ one: 'deskmat', other: 'deskmats' }}
	getName={(deskmat) => deskmat.name}
	searchFields={deskmatFields}
	getOrderStatus={(deskmat) => deskmat.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add deskmat"
	onOpen={(deskmat) => collection.open(deskmat)}
	sortOptions={sortsFor(deskmatSorts, userContext.isOwnProfile)}
>
	{#snippet card(deskmat)}
		<CollectionCard
			name={deskmat.name}
			subtitle={deskmat.brand}
			imageUrl={primaryImageUrl(deskmat.images)}
			{failedImages}
			specs={deskmatSpecs(deskmat)}
			price={formatPrice(deskmat.purchase?.price, deskmat.purchase?.currency)}
			orderStatus={deskmat.purchase?.orderStatus}
			visibility={deskmat.visibility}
			onclick={() => collection.open(deskmat)}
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
		{@const deskmat = collection.modal.item}
		<DeskmatDetails
			{deskmat}
			username={userContext.username}
			onImageError={() => collection.refetchImages(deskmat.id)}
			onImageClick={(index) => {
				collection.galleryIndex = index;
				collection.viewerOpen = true;
			}}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<DeleteControls
				question={`Delete "${deskmat.name}"?`}
				onEdit={() => collection.openEdit(deskmat)}
				onDelete={() => collection.delete(deskmat.id)}
			/>
		{/if}
	{:else if collection.modal.mode === 'create'}
		<DeskmatForm
			userId={userContext.userId}
			saving={collection.saving}
			error={collection.saveError}
			onSubmit={(input, images) => collection.create(input, images)}
			onCancel={() => collection.close()}
			bind:this={form}
		/>
	{:else if collection.modal.mode === 'edit'}
		{@const deskmat = collection.modal.item}
		<DeskmatForm
			userId={userContext.userId}
			initial={deskmat}
			saving={collection.saving}
			error={collection.formError}
			onSubmit={(input, _images, imageOrder) =>
				collection.update(deskmat.id, input, { imageOrder })}
			onCancel={() => (collection.modal = { mode: 'view', item: deskmat })}
			onImageUpload={(file) => collection.addPhoto(deskmat.id, file)}
			onImageRemove={(imageId) => collection.removePhoto(deskmat.id, imageId)}
			bind:this={form}
		/>
	{/if}
</Modal>

{#if collection.modal.mode === 'view'}
	<GalleryViewer
		open={collection.viewerOpen}
		images={shownImages}
		alt={collection.modal.item.name}
		bind:index={collection.galleryIndex}
		onClose={() => (collection.viewerOpen = false)}
	/>
{/if}
