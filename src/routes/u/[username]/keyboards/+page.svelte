<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { Keyboard, KeyboardInput } from '@roguekeyboards/mykeebs-api-client';
	import { keyboardsApi, buildsApi } from '#lib/api/client.js';
	import { CollectionPage, galleryImages } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionCard from '#lib/components/CollectionCard.svelte';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { keyboardFields, keyboardSorts, sortsFor } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import type { KeyboardParts } from '#lib/keyboard-parts.js';
	import { blockedRemovalMessage, removeParts, saveParts } from '#lib/keyboard-parts-save.js';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { primaryImageUrl, viewableImages } from '#lib/image-moderation.js';
	import GalleryViewer from '#lib/components/GalleryViewer.svelte';
	import KeyboardDetails from '#lib/components/KeyboardDetails.svelte';
	import KeyboardForm from '#lib/components/KeyboardForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';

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
		reorderImages: (keyboardId, imageIds) =>
			keyboardsApi.reorderKeyboardImages({
				userId,
				keyboardId,
				imageOrder: { imageIds: new Set(imageIds) }
			}),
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

	function handleUpdate(
		saved: Keyboard,
		input: KeyboardInput,
		parts: KeyboardParts,
		imageOrder: string[] | undefined
	) {
		return collection.update(saved.id, input, {
			before: async () => {
				const blocked = await removeParts(keyboardsApi, userId, saved, parts);
				return blocked.length > 0 ? blockedRemovalMessage(blocked, getBuild) : null;
			},
			after: () => saveParts(keyboardsApi, userId, saved, parts),
			imageOrder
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
	noun={{ one: 'keyboard', other: 'keyboards' }}
	getName={(keyboard) => keyboard.name}
	searchFields={keyboardFields}
	getOrderStatus={(keyboard) => keyboard.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add keyboard"
	onOpen={(keyboard) => collection.open(keyboard)}
	sortOptions={sortsFor(keyboardSorts, userContext.isOwnProfile)}
>
	{#snippet card(keyboard)}
		<CollectionCard
			name={keyboard.name}
			subtitle={keyboard.brand}
			imageUrl={primaryImageUrl(keyboard.images)}
			{failedImages}
			specs={[keyboard.size, keyboard.layout]}
			price={formatPrice(keyboard.totalCost, keyboard.currency)}
			orderStatus={keyboard.purchase?.orderStatus}
			visibility={keyboard.visibility}
			onclick={() => collection.open(keyboard)}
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
			onSubmit={(input, _images, parts, imageOrder) =>
				handleUpdate(keyboard, input, parts, imageOrder)}
			onCancel={() => (collection.modal = { mode: 'view', item: keyboard })}
			onImageUpload={(file) => collection.addPhoto(keyboard.id, file)}
			onImageRemove={(imageId) => collection.removePhoto(keyboard.id, imageId)}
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
