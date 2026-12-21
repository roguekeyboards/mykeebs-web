<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { ECPart, ECPartInput } from '@roguekeyboards/mykeebs-api-client';
	import { ecPartsApi, buildsApi } from '#lib/api/client.js';
	import { CollectionPage, singleImage } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionCard from '#lib/components/CollectionCard.svelte';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { ecPartFields, ecPartSorts, sortsFor } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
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
	noun={{ one: 'EC part', other: 'EC parts' }}
	getName={(part) => part.name}
	searchFields={ecPartFields}
	getOrderStatus={(part) => part.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add EC part"
	onOpen={(part) => collection.open(part)}
	sortOptions={sortsFor(ecPartSorts, userContext.isOwnProfile)}
>
	{#snippet card(part)}
		<CollectionCard
			name={part.name}
			subtitle={part.brand}
			imageUrl={shownUrl(part.image)}
			{failedImages}
			specs={[ecPartTypeLabel(part.partType), ...ecPartSpecs(part)]}
			truncateSpecs
			price={formatPrice(part.totalCost, part.currency)}
			orderStatus={part.orderStatus}
			visibility={part.visibility}
			onclick={() => collection.open(part)}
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
