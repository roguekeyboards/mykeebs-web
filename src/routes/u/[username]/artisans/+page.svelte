<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import { SvelteSet } from 'svelte/reactivity';
	import type { Artisan, ArtisanInput } from '@roguekeyboards/mykeebs-api-client';
	import { ResponseError } from '@roguekeyboards/mykeebs-api-client';
	import { artisansApi, buildsApi } from '#lib/api/client.js';
	import DeleteBlocked from '#lib/components/DeleteBlocked.svelte';
	import { deleteFailure } from '#lib/delete-blocked.js';
	import { anyImageFailed, staleImageRefetcher, withFreshImage } from '#lib/stale-images.js';
	import { pollPendingImages } from '#lib/pending-images.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { artisanFields } from '#lib/collection-fields.js';
	import { artisanSpecs } from '#lib/artisans.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import { stagedUploadOutcome, uploadImage, uploadEach } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { isPending, shownUrl } from '#lib/image-moderation.js';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import ArtisanDetails from '#lib/components/ArtisanDetails.svelte';
	import ArtisanForm from '#lib/components/ArtisanForm.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);

	type ModalState =
		| { mode: 'view'; artisan: Artisan }
		| { mode: 'create' }
		| { mode: 'edit'; artisan: Artisan }
		| { mode: 'closed' };

	let modal = $state<ModalState>({ mode: 'closed' });
	// Keyed by URL, not item id: the API hands back a freshly signed URL when
	// the old one expires, so a new key retries instead of staying hidden.
	let failedImages = new SvelteSet<string>();
	let viewerOpen = $state(false);
	const viewerUrl = $derived(modal.mode === 'view' ? shownUrl(modal.artisan.image) : undefined);
	let grid = $state<ReturnType<typeof CollectionGrid<Artisan>> | null>(null);
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let photoNotice = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let confirmingDelete = $state(false);
	let blockingBuilds = $state<string[] | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const fetchArtisan = (artisanId: string) =>
		artisansApi.getArtisan({ userId: userContext.userId, artisanId });

	function mergeFreshImages(fresh: Artisan, id: string) {
		grid?.updateItem(id, (row) => withFreshImage(row, fresh));
		if ((modal.mode === 'view' || modal.mode === 'edit') && modal.artisan.id === id)
			modal = { mode: modal.mode, artisan: withFreshImage(modal.artisan, fresh) };
	}

	const staleImages = staleImageRefetcher(fetchArtisan, mergeFreshImages);
	const pendingImages = pollPendingImages(
		{
			key: (artisan) => artisan.id,
			hasPending: (artisan) => isPending(artisan.image),
			fetchItem: fetchArtisan,
			onFresh: mergeFreshImages
		},
		() => grid?.getItems()
	);

	function openArtisan(artisan: Artisan) {
		staleImages.reset();
		modal = { mode: 'view', artisan };
		if (isPending(artisan.image) || anyImageFailed([artisan.image?.url], failedImages))
			staleImages.refetch(artisan.id);
	}

	function openCreate() {
		notice = null;
		saveError = null;
		photoNotice = null;
		modal = { mode: 'create' };
	}

	function openEdit(artisan: Artisan) {
		saveError = null;
		photoNotice = null;
		modal = { mode: 'edit', artisan };
	}

	function closeModal() {
		modal = { mode: 'closed' };
		viewerOpen = false;
		saveError = null;
		photoNotice = null;
		deleteError = null;
		confirmingDelete = false;
		blockingBuilds = null;
	}

	async function handleCreate(input: ArtisanInput, stagedImage?: File) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		let artisan: Artisan;
		try {
			artisan = await artisansApi.createArtisan({ userId, artisanInput: input });
		} catch {
			saveError = 'Could not create this artisan.';
			saving = false;
			return;
		}
		try {
			const photoFailure = await uploadEach(stagedImage ? [stagedImage] : [], (file) =>
				uploadArtisanImage(artisan.id, file)
			);
			await grid?.refresh().catch(() => {});
			const photos = stagedUploadOutcome('artisan', photoFailure, true);
			const stillOpen = modal.mode === 'create';
			if (!stillOpen || !photos.reopen) {
				if (stillOpen) closeModal();
				notice = photos.message;
			} else {
				const fresh = await artisansApi
					.getArtisan({ userId, artisanId: artisan.id })
					.catch(() => artisan);
				if (modal.mode === 'create') modal = { mode: 'edit', artisan: fresh };
				photoNotice = photos.message;
			}
		} finally {
			saving = false;
		}
	}

	async function handleUpdate(artisanId: string, input: ArtisanInput) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		try {
			const artisan = await artisansApi.updateArtisan({ userId, artisanId, artisanInput: input });
			await grid?.refresh();
			if (modal.mode === 'edit' && modal.artisan.id === artisanId) {
				modal = { mode: 'view', artisan };
			}
		} catch (err) {
			if (err instanceof ResponseError) {
				const body = await err.response.json().catch(() => null);
				console.error('updateArtisan failed', err.response.status, body);
			} else {
				console.error('updateArtisan failed', err);
			}
			saveError = 'Could not save your changes.';
		} finally {
			saving = false;
		}
	}

	async function refreshEditingArtisan(artisanId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		const artisan = await artisansApi.getArtisan({ userId, artisanId });
		await grid?.refresh();
		if (modal.mode === 'edit' && modal.artisan.id === artisanId) {
			modal = { mode: 'edit', artisan };
		}
	}

	async function uploadArtisanImage(artisanId: string, file: File) {
		const userId = userContext.userId;
		if (!userId) return;

		await uploadImage(file, (imageUploadRequest) =>
			artisansApi.setArtisanImage({ userId, artisanId, imageUploadRequest })
		);
	}

	async function handleImageUpload(artisanId: string, file: File) {
		photoNotice = null;
		staleImages.cancel();
		await pendingImages.pause(artisanId, async () => {
			await uploadArtisanImage(artisanId, file);
			await refreshEditingArtisan(artisanId).catch(() => {});
		});
	}

	async function handleImageRemove(artisanId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		photoNotice = null;
		await pendingImages.pause(artisanId, async () => {
			await artisansApi.deleteArtisanImage({ userId, artisanId });
			await refreshEditingArtisan(artisanId);
		});
	}

	async function deleteArtisan(artisanId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		deleting = true;
		deleteError = null;
		try {
			await artisansApi.deleteArtisan({ userId, artisanId });
			await grid?.refresh();
			closeModal();
		} catch (err) {
			const failure = await deleteFailure(
				err,
				(buildId) => buildsApi.getBuild({ userId, buildId }),
				{
					stillUsed: 'This artisan is still used by one or more builds.',
					failed: 'Could not delete this artisan.'
				}
			);
			if ('blockingBuilds' in failure) blockingBuilds = failure.blockingBuilds;
			else deleteError = failure.error;
		} finally {
			deleting = false;
		}
	}
</script>

<svelte:head><title>{pageTitle('Artisans', `@${userContext.username}`)}</title></svelte:head>

{#if notice}
	<PageNotice onDismiss={() => (notice = null)}>{notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		artisansApi.listArtisans({ userId, ...request })}
	itemKey={(artisan) => artisan.id ?? ''}
	emptyMessage="No artisans yet."
	getName={(artisan) => artisan.name}
	searchFields={artisanFields}
	getOrderStatus={(artisan) => artisan.purchase?.orderStatus}
	onAdd={userContext.isOwnProfile ? openCreate : undefined}
	addLabel="Add artisan"
	onOpen={openArtisan}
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
			onclick={() => openArtisan(artisan)}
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
	open={modal.mode !== 'closed'}
	onClose={closeModal}
	obscured={viewerOpen}
	isDirty={() => form?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if modal.mode === 'view'}
			<VisibilityBadge visibility={modal.artisan.visibility} />
			<ShareButton
				id={modal.artisan.id ?? ''}
				title={modal.artisan.name}
				visibility={modal.artisan.visibility}
			/>
		{/if}
	{/snippet}
	{#if modal.mode === 'view'}
		{@const viewedId = modal.artisan.id}
		<ArtisanDetails
			artisan={modal.artisan}
			username={userContext.username}
			onImageError={() => staleImages.refetch(viewedId)}
			onImageClick={() => (viewerOpen = true)}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			{@const artisan = modal.artisan}
			<div
				class="mt-6 flex flex-wrap items-center gap-2 border-t pt-4"
				style="border-color: var(--border)"
			>
				<button type="button" class="btn" onclick={() => openEdit(artisan)}>Edit</button>
				{#if blockingBuilds}
					<DeleteBlocked builds={blockingBuilds} onCancel={() => (blockingBuilds = null)} />
				{:else if confirmingDelete}
					<span class="text-sm">Delete "{artisan.name}"?</span>
					<button
						type="button"
						class="btn"
						style="color: var(--danger)"
						disabled={deleting}
						onclick={() => deleteArtisan(artisan.id)}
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
		<ArtisanForm
			userId={userContext.userId}
			{saving}
			error={saveError}
			onSubmit={handleCreate}
			onCancel={closeModal}
			bind:this={form}
		/>
	{:else if modal.mode === 'edit'}
		{@const artisan = modal.artisan}
		<ArtisanForm
			userId={userContext.userId}
			initial={artisan}
			{saving}
			error={[saveError, photoNotice].filter(Boolean).join(' ') || null}
			onSubmit={(input) => handleUpdate(artisan.id, input)}
			onCancel={() => {
				modal = { mode: 'view', artisan };
			}}
			onImageUpload={(file) => handleImageUpload(artisan.id, file)}
			onImageRemove={() => handleImageRemove(artisan.id)}
			bind:this={form}
		/>
	{/if}
</Modal>

{#if modal.mode === 'view' && viewerUrl}
	<ImageViewer
		open={viewerOpen}
		src={viewerUrl}
		alt={modal.artisan.name}
		onClose={() => (viewerOpen = false)}
	/>
{/if}
