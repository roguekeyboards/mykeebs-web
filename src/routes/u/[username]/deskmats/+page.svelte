<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { Deskmat, DeskmatInput } from '@roguekeyboards/mykeebs-api-client';
	import { deskmatsApi } from '#lib/api/client.js';
	import { CollectionPage, galleryImages } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { deskmatFields } from '#lib/collection-fields.js';
	import { deskmatSpecs } from '#lib/deskmats.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import { stepIndex } from '#lib/step-index.js';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { primaryImageUrl, viewableImages } from '#lib/image-moderation.js';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import DeskmatDetails from '#lib/components/DeskmatDetails.svelte';
	import DeskmatForm from '#lib/components/DeskmatForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';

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
	getName={(deskmat) => deskmat.name}
	searchFields={deskmatFields}
	getOrderStatus={(deskmat) => deskmat.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add deskmat"
	onOpen={(deskmat) => collection.open(deskmat)}
	sortOptions={[
		{ label: 'Name', getValue: (deskmat) => deskmat.name },
		{ label: 'Brand', getValue: (deskmat) => deskmat.brand },
		{ label: 'Order status', getValue: (deskmat) => deskmat.purchase?.orderStatus },
		{ label: 'Order date', getValue: (deskmat) => deskmat.purchase?.orderDate?.getTime() },
		{ label: 'Delivery date', getValue: (deskmat) => deskmat.purchase?.deliveryDate?.getTime() },
		{
			label: 'Estimated delivery',
			getValue: (deskmat) =>
				earliestDate({ purchases: [deskmat.purchase ?? {}] }, 'estimatedDeliveryDate')
		},
		...(userContext.isOwnProfile
			? [
					{ label: 'Price', getValue: (deskmat: Deskmat) => deskmat.purchase?.price },
					{ label: 'Visibility', getValue: (deskmat: Deskmat) => deskmat.visibility }
				]
			: [])
	]}
>
	{#snippet card(deskmat)}
		{@const imageUrl = primaryImageUrl(deskmat.images)}
		{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
		{@const price = formatPrice(deskmat.purchase?.price, deskmat.purchase?.currency)}
		{@const specs = deskmatSpecs(deskmat)}
		<button
			type="button"
			class="kc-card flex w-full items-start gap-3 p-4 text-left"
			onclick={() => collection.open(deskmat)}
		>
			{#if imageUrl && !imageFailed}
				<img
					src={imageUrl}
					alt={deskmat.name}
					class="kc-thumb h-16 w-16 shrink-0 object-contain"
					loading="lazy"
					decoding="async"
					onerror={() => failedImages.add(imageUrl)}
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<h2 class="heading-lg truncate text-lg" title={deskmat.name}>{deskmat.name}</h2>
				<p class="text-muted truncate text-sm" title={deskmat.brand}>{deskmat.brand}</p>
				{#if specs.length > 0}
					<p class="text-faint font-mono text-xs">{specs.join(' · ')}</p>
				{/if}
				{#if price || deskmat.purchase?.orderStatus || deskmat.visibility}
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<p class="text-faint font-mono text-xs">{price}</p>
						<div class="ml-auto flex shrink-0 items-center gap-1.5">
							{#if deskmat.purchase?.orderStatus}
								<OrderStatusBadge status={deskmat.purchase.orderStatus} />
							{/if}
							<VisibilityBadge visibility={deskmat.visibility} />
						</div>
					</div>
				{/if}
			</div>
		</button>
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
			onSubmit={(input) => collection.update(deskmat.id, input)}
			onCancel={() => (collection.modal = { mode: 'view', item: deskmat })}
			onImageUpload={(file) => collection.addPhoto(deskmat.id, file)}
			onImageRemove={(imageId) => collection.removePhoto(deskmat.id, imageId)}
			bind:this={form}
		/>
	{/if}
</Modal>

{#if collection.modal.mode === 'view' && shownImages.length > 0}
	{@const images = shownImages}
	{@const index = Math.min(collection.galleryIndex, images.length - 1)}
	<ImageViewer
		open={collection.viewerOpen}
		src={images[index].url}
		alt={collection.modal.item.name}
		{index}
		count={images.length}
		onClose={() => (collection.viewerOpen = false)}
		onPrev={images.length > 1
			? () => (collection.galleryIndex = stepIndex(collection.galleryIndex, -1, images.length))
			: undefined}
		onNext={images.length > 1
			? () => (collection.galleryIndex = stepIndex(collection.galleryIndex, 1, images.length))
			: undefined}
	/>
{/if}
