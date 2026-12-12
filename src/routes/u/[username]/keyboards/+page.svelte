<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { Keyboard, KeyboardInput } from '@roguekeyboards/mykeebs-api-client';
	import { keyboardsApi, buildsApi } from '#lib/api/client.js';
	import { CollectionPage, galleryImages } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { keyboardFields } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import type { KeyboardParts } from '#lib/keyboard-parts.js';
	import { blockedRemovalMessage, removeParts, saveParts } from '#lib/keyboard-parts-save.js';
	import { stepIndex } from '#lib/step-index.js';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { primaryImageUrl, viewableImages } from '#lib/image-moderation.js';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import KeyboardDetails from '#lib/components/KeyboardDetails.svelte';
	import KeyboardForm from '#lib/components/KeyboardForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);
	const userId = userContext.userId;
	const getBuild = (buildId: string) => buildsApi.getBuild({ userId, buildId });

	let grid = $state<ReturnType<typeof CollectionGrid<Keyboard>> | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const collection = new CollectionPage<Keyboard, KeyboardInput>({
		noun: 'keyboard',
		key: (keyboard) => keyboard.id,
		get: (keyboardId) => keyboardsApi.getKeyboard({ userId, keyboardId }),
		create: (keyboardInput) => keyboardsApi.createKeyboard({ userId, keyboardInput }),
		update: (keyboardId, keyboardInput) =>
			keyboardsApi.updateKeyboard({ userId, keyboardId, keyboardInput }),
		delete: (keyboardId) => keyboardsApi.deleteKeyboard({ userId, keyboardId }),
		uploadImage: (keyboardId, file) =>
			uploadImage(file, (imageUploadRequest) =>
				keyboardsApi.createKeyboardImage({ userId, keyboardId, imageUploadRequest })
			),
		deleteImage: (keyboardId, imageId) =>
			keyboardsApi.deleteKeyboardImage({ userId, keyboardId, imageId }),
		list: () => grid,
		images: galleryImages(),
		getBuild
	});
	const failedImages = collection.failedImages;
	const shownImages = $derived(
		collection.modal.mode === 'view' ? viewableImages(collection.modal.item.images) : []
	);

	function handleCreate(
		input: KeyboardInput,
		stagedImages: File[] | undefined,
		parts: KeyboardParts
	) {
		return collection.create(input, stagedImages, (keyboard) =>
			saveParts(keyboardsApi, userId, keyboard, parts).then(
				() => null,
				() =>
					"The keyboard was added, but some of its plates or PCBs weren't. Add them again and save."
			)
		);
	}

	function handleUpdate(saved: Keyboard, input: KeyboardInput, parts: KeyboardParts) {
		return collection.update(saved.id, input, {
			before: async () => {
				const blocked = await removeParts(keyboardsApi, userId, saved, parts);
				return blocked.length > 0 ? blockedRemovalMessage(blocked, getBuild) : null;
			},
			after: () => saveParts(keyboardsApi, userId, saved, parts)
		});
	}
</script>

<svelte:head><title>{pageTitle('Keyboards', `@${userContext.username}`)}</title></svelte:head>

{#if collection.notice}
	<PageNotice onDismiss={() => (collection.notice = null)}>{collection.notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		keyboardsApi.listKeyboards({ userId, ...request })}
	itemKey={(keyboard) => keyboard.id}
	emptyMessage="No keyboards yet."
	getName={(keyboard) => keyboard.name}
	searchFields={keyboardFields}
	getOrderStatus={(keyboard) => keyboard.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add keyboard"
	onOpen={(keyboard) => collection.open(keyboard)}
	sortOptions={userContext.isOwnProfile
		? [
				{ label: 'Name', getValue: (keyboard) => keyboard.name },
				{ label: 'Brand', getValue: (keyboard) => keyboard.brand },
				{ label: 'Order status', getValue: (keyboard) => keyboard.purchase?.orderStatus },
				{ label: 'Order date', getValue: (keyboard) => keyboard.purchase?.orderDate?.getTime() },
				{
					label: 'Delivery date',
					getValue: (keyboard) => keyboard.purchase?.deliveryDate?.getTime()
				},
				{
					label: 'Estimated delivery',
					getValue: (keyboard) =>
						earliestDate({ purchases: [keyboard.purchase ?? {}] }, 'estimatedDeliveryDate')
				},
				{ label: 'Total cost', getValue: (keyboard) => keyboard.totalCost ?? undefined },
				{ label: 'Visibility', getValue: (keyboard) => keyboard.visibility }
			]
		: [
				{ label: 'Name', getValue: (keyboard) => keyboard.name },
				{ label: 'Brand', getValue: (keyboard) => keyboard.brand },
				{ label: 'Order status', getValue: (keyboard) => keyboard.purchase?.orderStatus },
				{ label: 'Order date', getValue: (keyboard) => keyboard.purchase?.orderDate?.getTime() },
				{
					label: 'Delivery date',
					getValue: (keyboard) => keyboard.purchase?.deliveryDate?.getTime()
				},
				{
					label: 'Estimated delivery',
					getValue: (keyboard) =>
						earliestDate({ purchases: [keyboard.purchase ?? {}] }, 'estimatedDeliveryDate')
				}
			]}
>
	{#snippet card(keyboard)}
		{@const imageUrl = primaryImageUrl(keyboard.images)}
		{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
		<button
			type="button"
			class="kc-card flex w-full items-start gap-3 p-4 text-left"
			onclick={() => collection.open(keyboard)}
		>
			{#if imageUrl && !imageFailed}
				<img
					src={imageUrl}
					alt={keyboard.name}
					class="kc-thumb h-16 w-16 shrink-0 object-contain"
					loading="lazy"
					decoding="async"
					onerror={() => failedImages.add(imageUrl)}
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<h2 class="heading-lg truncate text-lg" title={keyboard.name}>{keyboard.name}</h2>
				<p class="text-muted truncate text-sm" title={keyboard.brand}>{keyboard.brand}</p>
				{#if keyboard.size || keyboard.layout}
					<p class="text-faint font-mono text-xs">
						{[keyboard.size, keyboard.layout].filter(Boolean).join(' · ')}
					</p>
				{/if}
				{#if formatPrice(keyboard.totalCost, keyboard.currency) || keyboard.purchase?.orderStatus || keyboard.visibility}
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<p class="text-faint font-mono text-xs">
							{formatPrice(keyboard.totalCost, keyboard.currency)}
						</p>
						<div class="ml-auto flex shrink-0 items-center gap-1.5">
							{#if keyboard.purchase?.orderStatus}
								<OrderStatusBadge status={keyboard.purchase.orderStatus} />
							{/if}
							<VisibilityBadge visibility={keyboard.visibility} />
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
		{@const keyboard = collection.modal.item}
		<KeyboardDetails
			{keyboard}
			onImageError={() => collection.refetchImages(keyboard.id)}
			onImageClick={(index) => {
				collection.galleryIndex = index;
				collection.viewerOpen = true;
			}}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<DeleteControls
				question={`Delete "${keyboard.name}"?`}
				onEdit={() => collection.openEdit(keyboard)}
				onDelete={() => collection.delete(keyboard.id)}
			/>
		{/if}
	{:else if collection.modal.mode === 'create'}
		<KeyboardForm
			saving={collection.saving}
			error={collection.saveError}
			onSubmit={handleCreate}
			onCancel={() => collection.close()}
			bind:this={form}
		/>
	{:else if collection.modal.mode === 'edit'}
		{@const keyboard = collection.modal.item}
		<KeyboardForm
			initial={keyboard}
			saving={collection.saving}
			error={collection.formError}
			onSubmit={(input, _images, parts) => handleUpdate(keyboard, input, parts)}
			onCancel={() => (collection.modal = { mode: 'view', item: keyboard })}
			onImageUpload={(file) => collection.addPhoto(keyboard.id, file)}
			onImageRemove={(imageId) => collection.removePhoto(keyboard.id, imageId)}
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
