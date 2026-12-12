<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import type {
		Switch as SwitchModel,
		SwitchInput,
		SwitchMods
	} from '@roguekeyboards/mykeebs-api-client';
	import { switchesApi, buildsApi } from '#lib/api/client.js';
	import { CollectionPage, singleImage } from '#lib/collection-page.svelte.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { switchFields } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteControls from '#lib/components/DeleteControls.svelte';
	import { uploadImage } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import SwitchDetails from '#lib/components/SwitchDetails.svelte';
	import SwitchForm from '#lib/components/SwitchForm.svelte';
	import SwitchModsForm from '#lib/components/SwitchModsForm.svelte';
	import ModdedIcon from '#lib/components/ModdedIcon.svelte';
	import { isModded, modsSummary } from '#lib/switch-mods.js';
	import {
		canMod,
		modSaveFailure,
		switchInputWithMods,
		type ModPlan
	} from '#lib/switch-mod-plan.js';
	import { fetchAllPages } from '#lib/pagination.js';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);
	const userId = userContext.userId;

	let grid = $state<ReturnType<typeof CollectionGrid<SwitchModel>> | null>(null);
	let form = $state<{ isDirty(): boolean } | null>(null);

	type ModsMode = { mode: 'mods'; item: SwitchModel; attempt: number; pendingMods?: SwitchMods };

	const collection = new CollectionPage<SwitchModel, SwitchInput, ModsMode>({
		noun: 'switch',
		key: (sw) => sw.id,
		get: (switchId) => switchesApi.getSwitch({ userId, switchId }),
		create: (switchInput) => switchesApi.createSwitch({ userId, switchInput }),
		update: (switchId, switchInput) => switchesApi.updateSwitch({ userId, switchId, switchInput }),
		delete: (switchId) => switchesApi.deleteSwitch({ userId, switchId }),
		uploadImage: (switchId, file) =>
			uploadImage(file, (imageUploadRequest) =>
				switchesApi.setSwitchImage({ userId, switchId, imageUploadRequest })
			),
		deleteImage: (switchId) => switchesApi.deleteSwitchImage({ userId, switchId }),
		list: () => grid,
		images: singleImage(),
		getBuild: (buildId) => buildsApi.getBuild({ userId, buildId })
	});
	const failedImages = collection.failedImages;
	const viewerUrl = $derived(
		collection.modal.mode === 'view' ? shownUrl(collection.modal.item.image) : undefined
	);

	function openMods(sw: SwitchModel) {
		collection.saveError = null;
		collection.modal = { mode: 'mods', item: sw, attempt: 0 };
	}

	function loadBuilds() {
		return fetchAllPages((request) => buildsApi.listBuilds({ userId, ...request }));
	}

	async function handleMods(
		sw: SwitchModel,
		plan: Exclude<ModPlan, { kind: 'none' }>,
		mods: SwitchMods | undefined
	) {
		collection.saving = true;
		collection.saveError = null;
		try {
			const saved =
				plan.kind === 'update'
					? await switchesApi.updateSwitch({
							userId,
							switchId: sw.id,
							switchInput: switchInputWithMods(sw, mods)
						})
					: await switchesApi.splitSwitch({
							userId,
							switchId: sw.id,
							switchSplitInput: { purchases: plan.purchases, mods: mods ?? {} }
						});
			await grid?.refresh().catch(() => {});
			if (collection.modal.mode === 'mods' && collection.modal.item.id === sw.id)
				collection.open(saved);
		} catch (err) {
			const failure = await modSaveFailure(err);
			if (failure.conflict) {
				const fresh = await switchesApi.getSwitch({ userId, switchId: sw.id }).catch(() => null);
				await grid?.refresh().catch(() => {});
				const modal = collection.modal;
				if (fresh && modal.mode === 'mods' && modal.item.id === sw.id)
					collection.modal = {
						mode: 'mods',
						item: fresh,
						attempt: modal.attempt + 1,
						pendingMods: mods ?? {}
					};
			}
			collection.saveError = failure.message;
		} finally {
			collection.saving = false;
		}
	}
</script>

<svelte:head><title>{pageTitle('Switches', `@${userContext.username}`)}</title></svelte:head>

{#if collection.notice}
	<PageNotice onDismiss={() => (collection.notice = null)}>{collection.notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		switchesApi.listSwitches({ userId, ...request })}
	itemKey={(sw) => sw.id}
	emptyMessage="No switches yet."
	getName={(sw) => sw.name}
	searchFields={switchFields}
	getOrderStatus={(sw) => sw.orderStatus}
	onAdd={userContext.isOwnProfile ? () => collection.openCreate() : undefined}
	addLabel="Add switch"
	onOpen={(sw) => collection.open(sw)}
	sortOptions={userContext.isOwnProfile
		? [
				{ label: 'Name', getValue: (sw) => sw.name },
				{ label: 'Brand', getValue: (sw) => sw.brand },
				{ label: 'Order status', getValue: (sw) => sw.orderStatus },
				{ label: 'Order date', getValue: (sw) => earliestDate(sw, 'orderDate') },
				{ label: 'Delivery date', getValue: (sw) => earliestDate(sw, 'deliveryDate') },
				{
					label: 'Estimated delivery',
					getValue: (sw) => earliestDate(sw, 'estimatedDeliveryDate')
				},
				{ label: 'Price', getValue: (sw) => sw.totalCost },
				{ label: 'Visibility', getValue: (sw) => sw.visibility }
			]
		: [
				{ label: 'Name', getValue: (sw) => sw.name },
				{ label: 'Brand', getValue: (sw) => sw.brand },
				{ label: 'Order status', getValue: (sw) => sw.orderStatus },
				{ label: 'Order date', getValue: (sw) => earliestDate(sw, 'orderDate') },
				{ label: 'Delivery date', getValue: (sw) => earliestDate(sw, 'deliveryDate') },
				{
					label: 'Estimated delivery',
					getValue: (sw) => earliestDate(sw, 'estimatedDeliveryDate')
				}
			]}
>
	{#snippet card(sw)}
		{@const imageUrl = shownUrl(sw.image)}
		{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
		<button
			type="button"
			class="kc-card flex w-full items-start gap-3 p-4 text-left"
			onclick={() => collection.open(sw)}
		>
			{#if imageUrl && !imageFailed}
				<img
					src={imageUrl}
					alt={sw.name}
					class="kc-thumb h-16 w-16 shrink-0 object-contain"
					loading="lazy"
					decoding="async"
					onerror={() => failedImages.add(imageUrl)}
				/>
			{/if}
			<div class="min-w-0 flex-1">
				<div class="flex items-center gap-1.5">
					<h2 class="heading-lg truncate text-lg" title={sw.name}>{sw.name}</h2>
					{#if isModded(sw.mods)}
						<ModdedIcon summary={modsSummary(sw.mods)} />
					{/if}
				</div>
				<p class="text-muted truncate text-sm" title={sw.brand}>{sw.brand}</p>
				{#if sw.type}
					<p class="text-faint font-mono text-xs">{sw.type}</p>
				{/if}
				{#if formatPrice(sw.totalCost, sw.currency) || sw.orderStatus || sw.visibility}
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<p class="text-faint font-mono text-xs">
							{formatPrice(sw.totalCost, sw.currency)}
						</p>
						<div class="ml-auto flex shrink-0 items-center gap-1.5">
							{#if sw.orderStatus}
								<OrderStatusBadge status={sw.orderStatus} />
							{/if}
							<VisibilityBadge visibility={sw.visibility} />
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
		{@const sw = collection.modal.item}
		<SwitchDetails
			{sw}
			onImageClick={() => (collection.viewerOpen = true)}
			onImageError={() => collection.refetchImages(sw.id)}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			<DeleteControls
				question={`Delete "${sw.name}"?`}
				onEdit={() => collection.openEdit(sw)}
				onDelete={() => collection.delete(sw.id)}
			>
				{#if canMod(sw)}
					<button type="button" class="btn" onclick={() => openMods(sw)}>Mods…</button>
				{/if}
			</DeleteControls>
		{/if}
	{:else if collection.modal.mode === 'create'}
		<SwitchForm
			saving={collection.saving}
			error={collection.saveError}
			onSubmit={(input, image) => collection.create(input, image ? [image] : [])}
			onCancel={() => collection.close()}
			bind:this={form}
		/>
	{:else if collection.modal.mode === 'mods'}
		{@const sw = collection.modal.item}
		{#key collection.modal.attempt}
			<SwitchModsForm
				{sw}
				pendingMods={collection.modal.pendingMods}
				{loadBuilds}
				saving={collection.saving}
				error={collection.saveError}
				onSubmit={(plan, mods) => handleMods(sw, plan, mods)}
				onCancel={() => {
					collection.saveError = null;
					collection.modal = { mode: 'view', item: sw };
				}}
				bind:this={form}
			/>
		{/key}
	{:else if collection.modal.mode === 'edit'}
		{@const sw = collection.modal.item}
		<SwitchForm
			initial={sw}
			saving={collection.saving}
			error={collection.formError}
			onSubmit={(input) => collection.update(sw.id, input)}
			onCancel={() => (collection.modal = { mode: 'view', item: sw })}
			onImageUpload={(file) => collection.addPhoto(sw.id, file)}
			onImageRemove={() => collection.removePhoto(sw.id)}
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
