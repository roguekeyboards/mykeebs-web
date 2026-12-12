<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { ECPart, ECPartInput } from '@roguekeyboards/mykeebs-api-client';
	import { ecPartsApi, buildsApi } from '#lib/api/client.js';
	import { CollectionPage, singleImage } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { ecPartFields } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import ECPartDetails from '#lib/components/ECPartDetails.svelte';
	import ECPartForm from '#lib/components/ECPartForm.svelte';
	import { ecPartSpecs, ecPartTypeLabel } from '#lib/ec-parts.js';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);
	const userId = userContext.userId;

	let grid = $state<ReturnType<typeof CollectionGrid<ECPart>> | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const collection = new CollectionPage<ECPart, ECPartInput>({
		noun: 'EC part',
		key: (part) => part.id,
		get: (ecPartId) => ecPartsApi.getECPart({ userId, ecPartId }),
		create: (eCPartInput) => ecPartsApi.createECPart({ userId, eCPartInput }),
		update: (ecPartId, eCPartInput) => ecPartsApi.updateECPart({ userId, ecPartId, eCPartInput }),
		delete: (ecPartId) => ecPartsApi.deleteECPart({ userId, ecPartId }),
		uploadImage: (ecPartId, file) =>
			uploadImage(file, (imageUploadRequest) =>
				ecPartsApi.setECPartImage({ userId, ecPartId, imageUploadRequest })
			),
		deleteImage: (ecPartId) => ecPartsApi.deleteECPartImage({ userId, ecPartId }),
		list: () => grid,
		images: singleImage(),
		getBuild: (buildId) => buildsApi.getBuild({ userId, buildId })
	});
	const failedImages = collection.failedImages;
	const viewerUrl = $derived(
		collection.modal.mode === 'view' ? shownUrl(collection.modal.item.image) : undefined
	);
</script>

<svelte:head><title>{pageTitle('EC parts', `@${userContext.username}`)}</title></svelte:head>

{#if collection.notice}
	<PageNotice onDismiss={() => (collection.notice = null)}>{collection.notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		ecPartsApi.listECParts({ userId, ...request })}
	itemKey={(part) => part.id}
	emptyMessage="No EC parts yet."
	getName={(part) => part.name}
	searchFields={ecPartFields}
	getOrderStatus={(part) => part.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add EC part"
	onOpen={(part) => collection.open(part)}
	sortOptions={userContext.isOwnProfile
		? [
				{ label: 'Name', getValue: (part) => part.name },
				{ label: 'Brand', getValue: (part) => part.brand },
				{ label: 'Part type', getValue: (part) => ecPartTypeLabel(part.partType) },
				{ label: 'Order status', getValue: (part) => part.orderStatus },
				{ label: 'Order date', getValue: (part) => earliestDate(part, 'orderDate') },
				{ label: 'Delivery date', getValue: (part) => earliestDate(part, 'deliveryDate') },
				{
					label: 'Estimated delivery',
					getValue: (part) => earliestDate(part, 'estimatedDeliveryDate')
				},
				{ label: 'Price', getValue: (part) => part.totalCost },
				{ label: 'Visibility', getValue: (part) => part.visibility }
			]
		: [
				{ label: 'Name', getValue: (part) => part.name },
				{ label: 'Brand', getValue: (part) => part.brand },
				{ label: 'Part type', getValue: (part) => ecPartTypeLabel(part.partType) },
				{ label: 'Order status', getValue: (part) => part.orderStatus },
				{ label: 'Order date', getValue: (part) => earliestDate(part, 'orderDate') },
				{ label: 'Delivery date', getValue: (part) => earliestDate(part, 'deliveryDate') },
				{
					label: 'Estimated delivery',
					getValue: (part) => earliestDate(part, 'estimatedDeliveryDate')
				}
			]}
>
	{#snippet card(part)}
		{@const imageUrl = shownUrl(part.image)}
		{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
		<button
			type="button"
			class="kc-card flex w-full items-start gap-3 p-4 text-left"
			onclick={() => collection.open(part)}
		>
			{#if imageUrl && !imageFailed}
				<img
					src={imageUrl}
					alt={part.name}
					class="kc-thumb h-16 w-16 shrink-0 object-contain"
					loading="lazy"
					decoding="async"
					onerror={() => failedImages.add(imageUrl)}
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<h2 class="heading-lg truncate text-lg" title={part.name}>{part.name}</h2>
				<p class="text-muted truncate text-sm" title={part.brand}>{part.brand}</p>
				<p class="text-faint truncate font-mono text-xs">
					{[ecPartTypeLabel(part.partType), ...ecPartSpecs(part)].join(' · ')}
				</p>
				{#if formatPrice(part.totalCost, part.currency) || part.orderStatus || part.visibility}
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<p class="text-faint font-mono text-xs">
							{formatPrice(part.totalCost, part.currency)}
						</p>
						<div class="ml-auto flex shrink-0 items-center gap-1.5">
							{#if part.orderStatus}
								<OrderStatusBadge status={part.orderStatus} />
							{/if}
							<VisibilityBadge visibility={part.visibility} />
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
		{@const part = collection.modal.item}
		<ECPartDetails
			{part}
			onImageClick={() => (collection.viewerOpen = true)}
			onImageError={() => collection.refetchImages(part.id)}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<DeleteControls
				question={`Delete "${part.name}"?`}
				onEdit={() => collection.openEdit(part)}
				onDelete={() => collection.delete(part.id)}
			/>
		{/if}
	{:else if collection.modal.mode === 'create'}
		<ECPartForm
			saving={collection.saving}
			error={collection.saveError}
			onSubmit={(input, image) => collection.create(input, image ? [image] : [])}
			onCancel={() => collection.close()}
			bind:this={form}
		/>
	{:else if collection.modal.mode === 'edit'}
		{@const part = collection.modal.item}
		<ECPartForm
			initial={part}
			saving={collection.saving}
			error={collection.formError}
			onSubmit={(input) => collection.update(part.id, input)}
			onCancel={() => (collection.modal = { mode: 'view', item: part })}
			onImageUpload={(file) => collection.addPhoto(part.id, file)}
			onImageRemove={() => collection.removePhoto(part.id)}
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
