<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import { SvelteSet } from 'svelte/reactivity';
	import type { Deskmat, DeskmatInput } from '@roguekeyboards/mykeebs-api-client';
	import { ResponseError } from '@roguekeyboards/mykeebs-api-client';
	import { deskmatsApi } from '#lib/api/client.js';
	import { anyImageFailed, staleImageRefetcher, withFreshImages } from '#lib/stale-images.js';
	import { pollPendingImages } from '#lib/pending-images.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { deskmatFields } from '#lib/collection-fields.js';
	import { deskmatSpecs } from '#lib/deskmats.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import { stepIndex } from '#lib/step-index.js';
	import { stagedUploadOutcome, uploadImage, uploadEach } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { anyPending, primaryImageUrl, viewableImages } from '#lib/image-moderation.js';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import DeskmatDetails from '#lib/components/DeskmatDetails.svelte';
	import DeskmatForm from '#lib/components/DeskmatForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);

	type ModalState =
		| { mode: 'view'; deskmat: Deskmat }
		| { mode: 'create' }
		| { mode: 'edit'; deskmat: Deskmat }
		| { mode: 'closed' };

	let modal = $state<ModalState>({ mode: 'closed' });
	// Keyed by URL, not item id: the API hands back a freshly signed URL when
	// the old one expires, so a new key retries instead of staying hidden.
	let failedImages = new SvelteSet<string>();
	let galleryViewerOpen = $state(false);
	let galleryIndex = $state(0);
	const galleryImages = $derived(modal.mode === 'view' ? viewableImages(modal.deskmat.images) : []);
	let grid = $state<ReturnType<typeof CollectionGrid<Deskmat>> | null>(null);
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let photoNotice = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let confirmingDelete = $state(false);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const fetchDeskmat = (deskmatId: string) =>
		deskmatsApi.getDeskmat({ userId: userContext.userId, deskmatId });

	function mergeFreshImages(fresh: Deskmat, id: string) {
		grid?.updateItem(id, (row) => withFreshImages(row, fresh));
		if ((modal.mode === 'view' || modal.mode === 'edit') && modal.deskmat.id === id)
			modal = { mode: modal.mode, deskmat: withFreshImages(modal.deskmat, fresh) };
	}

	const staleImages = staleImageRefetcher(fetchDeskmat, mergeFreshImages);
	const pendingImages = pollPendingImages(
		{
			key: (deskmat) => deskmat.id,
			hasPending: (deskmat) => anyPending(deskmat.images),
			fetchItem: fetchDeskmat,
			onFresh: mergeFreshImages
		},
		() => grid?.getItems()
	);

	function openDeskmat(deskmat: Deskmat) {
		staleImages.reset();
		modal = { mode: 'view', deskmat };
		if (
			anyPending(deskmat.images) ||
			anyImageFailed(
				deskmat.images?.map((image) => image.url),
				failedImages
			)
		)
			staleImages.refetch(deskmat.id);
	}

	function openCreate() {
		notice = null;
		saveError = null;
		photoNotice = null;
		modal = { mode: 'create' };
	}

	function openEdit(deskmat: Deskmat) {
		saveError = null;
		photoNotice = null;
		modal = { mode: 'edit', deskmat };
	}

	function closeModal() {
		modal = { mode: 'closed' };
		galleryViewerOpen = false;
		galleryIndex = 0;
		saveError = null;
		photoNotice = null;
		deleteError = null;
		confirmingDelete = false;
	}

	async function handleCreate(input: DeskmatInput, stagedImages: File[] | undefined) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		let deskmat: Deskmat;
		try {
			deskmat = await deskmatsApi.createDeskmat({ userId, deskmatInput: input });
		} catch {
			saveError = 'Could not create this deskmat.';
			saving = false;
			return;
		}
		try {
			const photoFailure = await uploadEach(stagedImages ?? [], (file) =>
				uploadDeskmatImage(deskmat.id, file)
			);
			await grid?.refresh().catch(() => {});
			const photos = stagedUploadOutcome('deskmat', photoFailure, true);
			const stillOpen = modal.mode === 'create';
			if (!stillOpen || !photos.reopen) {
				if (stillOpen) closeModal();
				notice = photos.message;
			} else {
				const fresh = await deskmatsApi
					.getDeskmat({ userId, deskmatId: deskmat.id })
					.catch(() => deskmat);
				if (modal.mode === 'create') modal = { mode: 'edit', deskmat: fresh };
				photoNotice = photos.message;
			}
		} finally {
			saving = false;
		}
	}

	async function handleUpdate(deskmatId: string, input: DeskmatInput) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		try {
			const deskmat = await deskmatsApi.updateDeskmat({ userId, deskmatId, deskmatInput: input });
			await grid?.refresh();
			if (modal.mode === 'edit' && modal.deskmat.id === deskmatId) {
				modal = { mode: 'view', deskmat };
			}
		} catch (err) {
			if (err instanceof ResponseError) {
				const body = await err.response.json().catch(() => null);
				console.error('updateDeskmat failed', err.response.status, body);
			} else {
				console.error('updateDeskmat failed', err);
			}
			saveError = 'Could not save your changes.';
		} finally {
			saving = false;
		}
	}

	async function refreshEditingDeskmat(deskmatId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		const deskmat = await deskmatsApi.getDeskmat({ userId, deskmatId });
		await grid?.refresh();
		if (modal.mode === 'edit' && modal.deskmat.id === deskmatId) {
			modal = { mode: 'edit', deskmat };
		}
	}

	async function uploadDeskmatImage(deskmatId: string, file: File) {
		const userId = userContext.userId;
		if (!userId) return;

		await uploadImage(file, (imageUploadRequest) =>
			deskmatsApi.createDeskmatImage({ userId, deskmatId, imageUploadRequest })
		);
	}

	async function handleImageUpload(deskmatId: string, file: File) {
		photoNotice = null;
		await pendingImages.pause(deskmatId, async () => {
			await uploadDeskmatImage(deskmatId, file);
			await refreshEditingDeskmat(deskmatId).catch(() => {});
		});
	}

	async function handleImageRemove(deskmatId: string, imageId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		photoNotice = null;
		await pendingImages.pause(deskmatId, async () => {
			await deskmatsApi.deleteDeskmatImage({ userId, deskmatId, imageId });
			galleryIndex = 0;
			await refreshEditingDeskmat(deskmatId);
		});
	}

	async function deleteDeskmat(deskmatId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		deleting = true;
		deleteError = null;
		try {
			await deskmatsApi.deleteDeskmat({ userId, deskmatId });
			await grid?.refresh();
			closeModal();
		} catch {
			deleteError = 'Could not delete this deskmat.';
		} finally {
			deleting = false;
		}
	}
</script>

<svelte:head><title>{pageTitle('Deskmats', `@${userContext.username}`)}</title></svelte:head>

{#if notice}
	<PageNotice onDismiss={() => (notice = null)}>{notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		deskmatsApi.listDeskmats({ userId, ...request })}
	itemKey={(deskmat) => deskmat.id ?? ''}
	emptyMessage="No deskmats yet."
	getName={(deskmat) => deskmat.name}
	searchFields={deskmatFields}
	getOrderStatus={(deskmat) => deskmat.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? openCreate : undefined}
	addLabel="Add deskmat"
	onOpen={openDeskmat}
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
			onclick={() => openDeskmat(deskmat)}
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
	open={modal.mode !== 'closed'}
	onClose={closeModal}
	obscured={galleryViewerOpen}
	isDirty={() => form?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if modal.mode === 'view'}
			<VisibilityBadge visibility={modal.deskmat.visibility} />
			<ShareButton
				id={modal.deskmat.id ?? ''}
				title={modal.deskmat.name}
				visibility={modal.deskmat.visibility}
			/>
		{/if}
	{/snippet}
	{#if modal.mode === 'view'}
		{@const viewedId = modal.deskmat.id}
		<DeskmatDetails
			deskmat={modal.deskmat}
			username={userContext.username}
			onImageError={() => staleImages.refetch(viewedId)}
			onImageClick={(index) => {
				galleryIndex = index;
				galleryViewerOpen = true;
			}}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			{@const deskmat = modal.deskmat}
			<div
				class="mt-6 flex flex-wrap items-center gap-2 border-t pt-4"
				style="border-color: var(--border)"
			>
				<button type="button" class="btn" onclick={() => openEdit(deskmat)}>Edit</button>
				{#if confirmingDelete}
					<span class="text-sm">Delete "{deskmat.name}"?</span>
					<button
						type="button"
						class="btn"
						style="color: var(--danger)"
						disabled={deleting}
						onclick={() => deleteDeskmat(deskmat.id)}
					>
						{deleting ? 'Deleting…' : 'Confirm delete'}
					</button>
					<button
						type="button"
						class="btn"
						disabled={deleting}
						onclick={() => (confirmingDelete = false)}
					>
						Cancel
					</button>
				{:else}
					<button
						type="button"
						class="btn"
						style="color: var(--danger)"
						onclick={() => (confirmingDelete = true)}
					>
						Delete
					</button>
				{/if}
			</div>
			{#if deleteError}
				<p class="mt-2 text-sm" role="alert" style="color: var(--danger)">{deleteError}</p>
			{/if}
		{/if}
	{:else if modal.mode === 'create'}
		<DeskmatForm
			userId={userContext.userId}
			{saving}
			error={saveError}
			onSubmit={handleCreate}
			onCancel={closeModal}
			bind:this={form}
		/>
	{:else if modal.mode === 'edit'}
		{@const deskmat = modal.deskmat}
		<DeskmatForm
			userId={userContext.userId}
			initial={deskmat}
			{saving}
			error={[saveError, photoNotice].filter(Boolean).join(' ') || null}
			onSubmit={(input) => handleUpdate(deskmat.id, input)}
			onCancel={() => {
				modal = { mode: 'view', deskmat };
			}}
			onImageUpload={(file) => handleImageUpload(deskmat.id, file)}
			onImageRemove={(imageId) => handleImageRemove(deskmat.id, imageId)}
			bind:this={form}
		/>
	{/if}
</Modal>

{#if modal.mode === 'view' && galleryImages.length > 0}
	{@const images = galleryImages}
	<ImageViewer
		open={galleryViewerOpen}
		src={images[Math.min(galleryIndex, images.length - 1)].url}
		alt={modal.deskmat.name}
		index={Math.min(galleryIndex, images.length - 1)}
		count={images.length}
		onClose={() => (galleryViewerOpen = false)}
		onPrev={images.length > 1
			? () => (galleryIndex = stepIndex(galleryIndex, -1, images.length))
			: undefined}
		onNext={images.length > 1
			? () => (galleryIndex = stepIndex(galleryIndex, 1, images.length))
			: undefined}
	/>
{/if}
