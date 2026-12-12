<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type { Artisan, ArtisanInput } from '@roguekeyboards/mykeebs-api-client';
	import { artisansApi, buildsApi } from '#lib/api/client.js';
	import { artisanCalls } from '#lib/artisan-calls.js';
	import { CollectionPage, singleImage } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { artisanFields } from '#lib/collection-fields.js';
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
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';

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
	getName={(artisan) => artisan.name}
	searchFields={artisanFields}
	getOrderStatus={(artisan) => artisan.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add artisan"
	onOpen={(artisan) => collection.open(artisan)}
	sortOptions={[
		{ label: 'Name', getValue: (artisan) => artisan.name },
		{ label: 'Maker', getValue: (artisan) => artisan.maker },
		{ label: 'Order status', getValue: (artisan) => artisan.purchase?.orderStatus },
		{ label: 'Order date', getValue: (artisan) => artisan.purchase?.orderDate?.getTime() },
		{ label: 'Delivery date', getValue: (artisan) => artisan.purchase?.deliveryDate?.getTime() },
		{
			label: 'Estimated delivery',
			getValue: (artisan) =>
				earliestDate({ purchases: [artisan.purchase ?? {}] }, 'estimatedDeliveryDate')
		},
		...(userContext.isOwnProfile
			? [
					{ label: 'Price', getValue: (artisan: Artisan) => artisan.purchase?.price },
					{ label: 'Visibility', getValue: (artisan: Artisan) => artisan.visibility }
				]
			: [])
	]}
>
	{#snippet card(artisan)}
		{@const imageUrl = shownUrl(artisan.image)}
		{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
		{@const price = formatPrice(artisan.purchase?.price, artisan.purchase?.currency)}
		{@const specs = artisanSpecs(artisan)}
		<button
			type="button"
			class="kc-card flex w-full items-start gap-3 p-4 text-left"
			onclick={() => collection.open(artisan)}
		>
			{#if imageUrl && !imageFailed}
				<img
					src={imageUrl}
					alt={artisan.name}
					class="kc-thumb h-16 w-16 shrink-0 object-contain"
					loading="lazy"
					decoding="async"
					onerror={() => failedImages.add(imageUrl)}
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<h2 class="heading-lg truncate text-lg" title={artisan.name}>{artisan.name}</h2>
				<p class="text-muted truncate text-sm" title={artisan.maker}>{artisan.maker}</p>
				{#if specs.length > 0}
					<p class="text-faint font-mono text-xs">{specs.join(' · ')}</p>
				{/if}
				{#if price || artisan.purchase?.orderStatus || artisan.visibility}
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<p class="text-faint font-mono text-xs">{price}</p>
						<div class="ml-auto flex shrink-0 items-center gap-1.5">
							{#if artisan.purchase?.orderStatus}
								<OrderStatusBadge status={artisan.purchase.orderStatus} />
							{/if}
							<VisibilityBadge visibility={artisan.visibility} />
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
