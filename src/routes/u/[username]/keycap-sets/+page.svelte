<script lang="ts">
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import { untrack } from 'svelte';
	import type {
		Artisan,
		ArtisanInput,
		KeycapKit,
		KeycapKitInput,
		KeycapSet,
		KeycapSetInput
	} from '@roguekeyboards/mykeebs-api-client';
	import { artisansApi, keycapSetsApi, buildsApi } from '#lib/api/client.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import { artisanCalls } from '#lib/artisan-calls.js';
	import ArtisanForm from '#lib/components/ArtisanForm.svelte';
	import { CollectionPage, kitImages } from '#lib/collection-page.svelte.js';
	import {
		adjacentKitId,
		earliestKitDate,
		kitsWithPhotos,
		primaryKitImageUrl
	} from '#lib/keycap-set.js';
	import { stepIndex } from '#lib/step-index.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { keycapSetFields } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import KeycapSetDetails from '#lib/components/KeycapSetDetails.svelte';
	import KeycapSetForm from '#lib/components/KeycapSetForm.svelte';
	import KeycapKitForm from '#lib/components/KeycapKitForm.svelte';
	import KeycapKitDetails from '#lib/components/KeycapKitDetails.svelte';
	import { formatPrice } from '#lib/format.js';
	import { ArrowLeft, ArrowRight } from '@lucide/svelte';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);
	const userId = userContext.userId;
	const getBuild = (buildId: string) => buildsApi.getBuild({ userId, buildId });

	let grid = $state<ReturnType<typeof CollectionGrid<KeycapSet>> | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);
	let kitForm = $state<{ isDirty(): boolean } | null>(null);
	let artisanForm = $state<{ isDirty(): boolean } | null>(null);

	const sets = new CollectionPage<KeycapSet, KeycapSetInput>({
		noun: 'keycap set',
		key: (set) => set.id,
		get: (keycapSetId) => keycapSetsApi.getKeycapSet({ userId, keycapSetId }),
		create: (keycapSetInput) => keycapSetsApi.createKeycapSet({ userId, keycapSetInput }),
		update: (keycapSetId, keycapSetInput) =>
			keycapSetsApi.updateKeycapSet({ userId, keycapSetId, keycapSetInput }),
		delete: (keycapSetId) => keycapSetsApi.deleteKeycapSet({ userId, keycapSetId }),
		list: () => grid,
		images: kitImages,
		getBuild,
		// The next step is adding kits, which needs the set's view.
		viewAfterCreate: true
	});
	const failedImages = sets.failedImages;
	const viewedSet = $derived(sets.modal.mode === 'view' ? sets.modal.item : null);

	const openSetId = $derived(
		sets.modal.mode === 'view' || sets.modal.mode === 'edit' ? sets.modal.item.id : null
	);

	// One per open set, so a save still in flight keeps to the set it started on, and
	// closing the set drops what that save would show.
	function kitDialog(keycapSetId: string | null) {
		const setId = () => {
			if (!keycapSetId) throw new Error('No keycap set is open');
			return keycapSetId;
		};
		const openKits = () => (viewedSet?.id === keycapSetId ? (viewedSet.kits ?? []) : []);
		// The set's page refetches and polls kit photos, and a kit is read from the open set,
		// which every kit save refreshes first.
		return new CollectionPage<KeycapKit, KeycapKitInput>({
			noun: 'kit',
			key: (kit) => kit.kitId,
			get: async (kitId) => {
				const kit = openKits().find((k) => k.kitId === kitId);
				if (!kit) throw new Error('Kit not found');
				return kit;
			},
			create: (keycapKitInput) =>
				keycapSetsApi.createKeycapKit({ userId, keycapSetId: setId(), keycapKitInput }),
			update: (kitId, keycapKitInput) =>
				keycapSetsApi.updateKeycapKit({ userId, keycapSetId: setId(), kitId, keycapKitInput }),
			delete: (kitId) => keycapSetsApi.deleteKeycapKit({ userId, keycapSetId: setId(), kitId }),
			uploadImage: (kitId, file) =>
				uploadImage(file, (imageUploadRequest) =>
					keycapSetsApi.setKeycapKitImage({
						userId,
						keycapSetId: setId(),
						kitId,
						imageUploadRequest
					})
				),
			deleteImage: (kitId) =>
				keycapSetsApi.deleteKeycapKitImage({ userId, keycapSetId: setId(), kitId }),
			list: () => ({ refresh: async () => sets.refresh(setId()) }),
			pause: async (_kitId, task) => {
				sets.cancelImageRefetch();
				return sets.pause(setId(), task);
			},
			getBuild,
			canReopen: (kit) => openKits().some((k) => k.kitId === kit.kitId)
		});
	}

	function artisanDialog(keycapSetId: string | null) {
		return new CollectionPage<Artisan, ArtisanInput>({
			noun: 'artisan',
			key: (artisan) => artisan.id,
			...artisanCalls(userId),
			list: () => ({
				refresh: async () => {
					if (keycapSetId) await loadSetArtisans(keycapSetId);
				}
			}),
			canReopen: () => false
		});
	}

	const kits = $derived(kitDialog(openSetId));
	const artisans = $derived(artisanDialog(openSetId));

	const activeKit = $derived.by(() => {
		const modal = kits.modal;
		if (modal.mode !== 'view' && modal.mode !== 'edit') return null;
		return viewedSet?.kits?.find((kit) => kit.kitId === modal.item.kitId) ?? null;
	});
	const hasMultipleKits = $derived((viewedSet?.kits?.length ?? 0) > 1);
	const photoKits = $derived(viewedSet ? kitsWithPhotos(viewedSet) : []);

	function showKit(kitId: string) {
		const kit = viewedSet?.kits?.find((k) => k.kitId === kitId);
		if (kit) kits.open(kit);
	}

	function stepKit(delta: 1 | -1) {
		if (!viewedSet || kits.modal.mode !== 'view') return;
		const kitId = adjacentKitId(viewedSet, kits.modal.item.kitId, delta);
		if (kitId) showKit(kitId);
	}

	function handleKitNavKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft') stepKit(-1);
		else if (event.key === 'ArrowRight') stepKit(1);
	}

	function stepPhotoKit(index: number, delta: 1 | -1) {
		showKit(photoKits[stepIndex(index, delta, photoKits.length)].kitId);
	}

	function clearNotices() {
		kits.notice = null;
		artisans.notice = null;
	}

	function openViewKit(kit: KeycapKit) {
		clearNotices();
		kits.viewerOpen = false;
		kits.open(kit);
	}

	function openAddKit() {
		clearNotices();
		kits.openCreate();
	}

	function openEditKit(kit: KeycapKit) {
		clearNotices();
		kits.openEdit(kit);
	}

	let setArtisans = $state<{ keycapSetId: string; artisans?: Artisan[]; failed: boolean } | null>(
		null
	);
	let artisansLoad = 0;
	const shownSetId = $derived(viewedSet?.id ?? null);

	async function loadSetArtisans(keycapSetId: string) {
		const token = ++artisansLoad;
		try {
			const artisans = await fetchAllPages((request) =>
				artisansApi.listArtisans({ userId, keycapSetId, ...request })
			);
			if (token === artisansLoad) setArtisans = { keycapSetId, artisans, failed: false };
		} catch {
			if (token === artisansLoad) setArtisans = { keycapSetId, failed: true };
		}
	}

	$effect(() => {
		const keycapSetId = shownSetId;
		if (keycapSetId) untrack(() => loadSetArtisans(keycapSetId));
	});

	function openAddArtisan() {
		clearNotices();
		artisans.openCreate();
	}
</script>

<svelte:head><title>{pageTitle('Keycap sets', `@${userContext.username}`)}</title></svelte:head>

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		keycapSetsApi.listKeycapSets({ userId, ...request })}
	itemKey={(set) => set.id}
	emptyMessage="No keycap sets yet."
	getName={(set) => set.name}
	searchFields={keycapSetFields}
	getOrderStatus={(set) => set.orderStatus ?? undefined}
	onAdd={userContext.isOwnProfile ? () => sets.openCreate() : undefined}
	addLabel="Add keycap set"
	onOpen={(set) => sets.open(set)}
	sortOptions={userContext.isOwnProfile
		? [
				{ label: 'Name', getValue: (set) => set.name },
				{ label: 'Brand', getValue: (set) => set.brand },
				{ label: 'Order status', getValue: (set) => set.orderStatus ?? undefined },
				{ label: 'Order date', getValue: (set) => earliestKitDate(set, 'orderDate') },
				{ label: 'Delivery date', getValue: (set) => earliestKitDate(set, 'deliveryDate') },
				{
					label: 'Estimated delivery',
					getValue: (set) => earliestKitDate(set, 'estimatedDeliveryDate')
				},
				{ label: 'Total cost', getValue: (set) => set.totalCost ?? undefined },
				{ label: 'Visibility', getValue: (set) => set.visibility }
			]
		: [
				{ label: 'Name', getValue: (set) => set.name },
				{ label: 'Brand', getValue: (set) => set.brand },
				{ label: 'Order status', getValue: (set) => set.orderStatus ?? undefined },
				{ label: 'Order date', getValue: (set) => earliestKitDate(set, 'orderDate') },
				{ label: 'Delivery date', getValue: (set) => earliestKitDate(set, 'deliveryDate') },
				{
					label: 'Estimated delivery',
					getValue: (set) => earliestKitDate(set, 'estimatedDeliveryDate')
				}
			]}
>
	{#snippet card(set)}
		{@const imageUrl = primaryKitImageUrl(set)}
		{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
		<button
			type="button"
			class="kc-card flex w-full items-start gap-3 overflow-hidden p-3 text-left"
			onclick={() => sets.open(set)}
		>
			{#if imageUrl && !imageFailed}
				<img
					src={imageUrl}
					alt={set.name}
					class="kc-thumb h-16 w-16 shrink-0 object-contain"
					loading="lazy"
					decoding="async"
					onerror={() => failedImages.add(imageUrl)}
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<h2 class="heading-lg truncate text-lg" title={set.name}>{set.name}</h2>
				<p class="text-muted truncate text-sm" title={set.brand}>{set.brand}</p>
				{#if set.profile}
					<p class="text-faint font-mono text-xs">{set.profile}</p>
				{/if}
				{#if formatPrice(set.totalCost, set.currency) || set.orderStatus || set.visibility}
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<p class="text-faint font-mono text-xs">{formatPrice(set.totalCost, set.currency)}</p>
						<div class="ml-auto flex shrink-0 items-center gap-1.5">
							{#if set.orderStatus}
								<OrderStatusBadge status={set.orderStatus} />
							{/if}
							<VisibilityBadge visibility={set.visibility} />
						</div>
					</div>
				{/if}
			</div>
		</button>
	{/snippet}
</CollectionGrid>

<Modal
	open={sets.modal.mode !== 'closed'}
	onClose={() => sets.close()}
	obscured={kits.modal.mode !== 'closed' || artisans.modal.mode !== 'closed'}
	isDirty={() => form?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if sets.modal.mode === 'view'}
			<VisibilityBadge visibility={sets.modal.item.visibility} />
			<ShareButton
				id={sets.modal.item.id}
				title={sets.modal.item.name}
				visibility={sets.modal.item.visibility}
			/>
		{/if}
	{/snippet}
	{#if sets.modal.mode === 'view'}
		{@const set = sets.modal.item}
		{@const notice = kits.notice ?? artisans.notice}
		{#if notice}
			<PageNotice class="mb-4" onDismiss={clearNotices}>{notice}</PageNotice>
		{/if}
		<KeycapSetDetails
			{set}
			{failedImages}
			onImageError={(url) => {
				failedImages.add(url);
				sets.refetchImages(set.id);
			}}
			onKitClick={openViewKit}
			onAddKit={userContext.isOwnProfile ? openAddKit : undefined}
			username={userContext.username}
			artisans={setArtisans?.keycapSetId === set.id ? setArtisans.artisans : undefined}
			artisansFailed={setArtisans?.keycapSetId === set.id && setArtisans.failed}
			onAddArtisan={userContext.isOwnProfile ? openAddArtisan : undefined}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<DeleteControls
				question={`Delete "${set.name}"?`}
				editLabel="Edit set"
				deleteLabel="Delete set"
				onEdit={() => sets.openEdit(set)}
				onDelete={() => sets.delete(set.id)}
			/>
		{/if}
	{:else if sets.modal.mode === 'create'}
		<KeycapSetForm
			saving={sets.saving}
			error={sets.saveError}
			onSubmit={(input) => sets.create(input)}
			onCancel={() => sets.close()}
			bind:this={form}
		/>
	{:else if sets.modal.mode === 'edit'}
		{@const set = sets.modal.item}
		<KeycapSetForm
			initial={set}
			saving={sets.saving}
			error={sets.formError}
			onSubmit={(input) => sets.update(set.id, input)}
			onCancel={() => (sets.modal = { mode: 'view', item: set })}
			bind:this={form}
		/>
	{/if}
</Modal>

<svelte:window
	onkeydown={kits.modal.mode === 'view' && !kits.viewerOpen ? handleKitNavKeydown : undefined}
/>

<Modal
	open={kits.modal.mode !== 'closed'}
	onClose={() => kits.close()}
	wide={kits.modal.mode === 'view'}
	obscured={kits.viewerOpen}
	isDirty={() => kitForm?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if kits.modal.mode === 'view' && hasMultipleKits}
			<button type="button" class="btn-icon" aria-label="Previous kit" onclick={() => stepKit(-1)}>
				<ArrowLeft class="h-5 w-5" />
			</button>
			<button type="button" class="btn-icon" aria-label="Next kit" onclick={() => stepKit(1)}>
				<ArrowRight class="h-5 w-5" />
			</button>
		{/if}
	{/snippet}

	{#if kits.modal.mode === 'create'}
		<KeycapKitForm
			saving={kits.saving}
			error={kits.saveError}
			onSubmit={(input, image) => kits.create(input, image ? [image] : [])}
			onCancel={() => kits.close()}
			bind:this={kitForm}
		/>
	{:else if kits.modal.mode === 'view' && activeKit}
		{@const kit = activeKit}
		{@const imageFailed = kit.image?.url != null && failedImages.has(kit.image.url)}
		<KeycapKitDetails
			name={kit.name}
			image={kit.image}
			{imageFailed}
			onImageError={() => {
				if (kit.image?.url) failedImages.add(kit.image.url);
				if (viewedSet) sets.refetchImages(viewedSet.id);
			}}
			onImageClick={() => (kits.viewerOpen = true)}
			purchase={kit.purchase}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			{#key kit.kitId}
				<DeleteControls
					question={`Delete "${kit.name}"?`}
					editLabel="Edit kit"
					deleteLabel="Delete kit"
					onEdit={() => openEditKit(kit)}
					onDelete={() => kits.delete(kit.kitId)}
				/>
			{/key}
		{/if}
	{:else if kits.modal.mode === 'edit' && activeKit}
		{@const kit = activeKit}
		<KeycapKitForm
			initial={kit}
			isPrimary={viewedSet?.primaryKitId === kit.kitId}
			saving={kits.saving}
			error={kits.formError}
			onSubmit={(input) => kits.update(kit.kitId, input)}
			onCancel={() => (kits.modal = { mode: 'view', item: kit })}
			onImageUpload={(file) => kits.addPhoto(kit.kitId, file)}
			onImageRemove={() => kits.removePhoto(kit.kitId)}
			bind:this={kitForm}
		/>
	{/if}
</Modal>

<Modal
	open={artisans.modal.mode === 'create'}
	onClose={() => artisans.close()}
	isDirty={() => artisanForm?.isDirty() ?? false}
>
	{#if artisans.modal.mode === 'create' && openSetId}
		<ArtisanForm
			userId={userContext.userId}
			keycapSetId={openSetId}
			saving={artisans.saving}
			error={artisans.saveError}
			onSubmit={(input, image) => artisans.create(input, image ? [image] : [])}
			onCancel={() => artisans.close()}
			bind:this={artisanForm}
		/>
	{/if}
</Modal>

{#if kits.modal.mode === 'view' && activeKit && shownUrl(activeKit.image)}
	{@const kit = activeKit}
	{@const index = photoKits.findIndex((photoKit) => photoKit.kitId === kit.kitId)}
	<ImageViewer
		open={kits.viewerOpen}
		src={shownUrl(kit.image) ?? ''}
		alt={kit.name}
		onClose={() => (kits.viewerOpen = false)}
		itemLabel="kit"
		{index}
		count={photoKits.length}
		onPrev={photoKits.length > 1 ? () => stepPhotoKit(index, -1) : undefined}
		onNext={photoKits.length > 1 ? () => stepPhotoKit(index, 1) : undefined}
	/>
{/if}
