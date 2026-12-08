<script lang="ts">
	import { earliestDate } from '#lib/purchases.js';
	import { pageTitle } from '#lib/page-title.js';
	import type { PageRequest } from '#lib/pagination.js';
	import { SvelteSet } from 'svelte/reactivity';
	import type {
		Switch as SwitchModel,
		SwitchInput,
		SwitchMods
	} from '@roguekeyboards/mykeebs-api-client';
	import { ResponseError } from '@roguekeyboards/mykeebs-api-client';
	import { switchesApi, buildsApi } from '#lib/api/client.js';
	import { anyImageFailed, staleImageRefetcher, withFreshImage } from '#lib/stale-images.js';
	import { formatPrice } from '#lib/format.js';
	import { getUserContext } from '#lib/user-context.js';
	import CollectionGrid from '#lib/components/CollectionGrid.svelte';
	import { switchFields } from '#lib/collection-fields.js';
	import Modal from '#lib/components/Modal.svelte';
	import ShareButton from '#lib/components/ShareButton.svelte';
	import DeleteBlocked from '#lib/components/DeleteBlocked.svelte';
	import { deleteFailure } from '#lib/delete-blocked.js';
	import { stagedUploadOutcome, uploadImage, uploadEach } from '#lib/upload.js';
	import PageNotice from '#lib/components/PageNotice.svelte';
	import { isPending, shownUrl } from '#lib/image-moderation.js';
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
	import { pollPendingImages } from '#lib/pending-images.svelte.js';

	const userContext = getUserContext();
	const showPrice = $derived(userContext.showPrice);

	type ModalState =
		| { mode: 'view'; sw: SwitchModel }
		| { mode: 'create' }
		| { mode: 'edit'; sw: SwitchModel }
		| { mode: 'mods'; sw: SwitchModel; attempt: number; pendingMods?: SwitchMods }
		| { mode: 'closed' };

	let modal = $state<ModalState>({ mode: 'closed' });
	// Keyed by URL, not item id: the API hands back a freshly signed URL when
	// the old one expires, so a new key retries instead of staying hidden.
	let failedImages = new SvelteSet<string>();
	let viewerOpen = $state(false);
	const viewerUrl = $derived(modal.mode === 'view' ? shownUrl(modal.sw.image) : undefined);
	let grid = $state<ReturnType<typeof CollectionGrid<SwitchModel>> | null>(null);
	let saving = $state(false);
	let saveError = $state<string | null>(null);
	let photoNotice = $state<string | null>(null);
	let notice = $state<string | null>(null);
	let deleting = $state(false);
	let deleteError = $state<string | null>(null);
	let blockingBuilds = $state<string[] | null>(null);
	let confirmingDelete = $state(false);
	let form = $state<{ isDirty(): boolean } | null>(null);

	const fetchSwitch = (switchId: string) =>
		switchesApi.getSwitch({ userId: userContext.userId, switchId });

	function mergeFreshImage(fresh: SwitchModel, id: string) {
		grid?.updateItem(id, (row) => withFreshImage(row, fresh));
		if ((modal.mode === 'view' || modal.mode === 'edit') && modal.sw.id === id)
			modal = { mode: modal.mode, sw: withFreshImage(modal.sw, fresh) };
	}

	const staleImages = staleImageRefetcher(fetchSwitch, mergeFreshImage);
	const pendingImages = pollPendingImages(
		{
			key: (sw) => sw.id,
			hasPending: (sw) => isPending(sw.image),
			fetchItem: fetchSwitch,
			onFresh: mergeFreshImage
		},
		() => grid?.getItems()
	);

	function openSwitch(sw: SwitchModel) {
		staleImages.reset();
		modal = { mode: 'view', sw };
		if (isPending(sw.image) || anyImageFailed([sw.image?.url], failedImages))
			staleImages.refetch(sw.id);
	}

	function openCreate() {
		notice = null;
		saveError = null;
		photoNotice = null;
		modal = { mode: 'create' };
	}

	function openEdit(sw: SwitchModel) {
		saveError = null;
		photoNotice = null;
		modal = { mode: 'edit', sw };
	}

	function closeModal() {
		modal = { mode: 'closed' };
		viewerOpen = false;
		saveError = null;
		photoNotice = null;
		deleteError = null;
		blockingBuilds = null;
		confirmingDelete = false;
	}

	async function handleCreate(input: SwitchInput, stagedImage?: File) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		try {
			const sw = await switchesApi.createSwitch({ userId, switchInput: input });
			const photoFailure = await uploadEach(stagedImage ? [stagedImage] : [], (file) =>
				uploadSwitchImage(sw.id, file)
			);
			await grid?.refresh().catch(() => {});
			const photos = stagedUploadOutcome('switch', photoFailure, true);
			const stillOpen = modal.mode === 'create';
			if (stillOpen && photos.reopen) {
				modal = { mode: 'edit', sw };
				photoNotice = photos.message;
			} else {
				if (stillOpen) closeModal();
				notice = photos.message;
			}
		} catch {
			saveError = 'Could not create this switch.';
		} finally {
			saving = false;
		}
	}

	async function handleUpdate(switchId: string, input: SwitchInput) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
		photoNotice = null;
		try {
			const sw = await switchesApi.updateSwitch({ userId, switchId, switchInput: input });
			await grid?.refresh();
			if (modal.mode === 'edit' && modal.sw.id === switchId) modal = { mode: 'view', sw };
		} catch (err) {
			if (err instanceof ResponseError) {
				const body = await err.response.json().catch(() => null);
				console.error('updateSwitch failed', err.response.status, body);
			} else {
				console.error('updateSwitch failed', err);
			}
			saveError = 'Could not save your changes.';
		} finally {
			saving = false;
		}
	}

	function openMods(sw: SwitchModel) {
		saveError = null;
		modal = { mode: 'mods', sw, attempt: 0 };
	}

	function loadBuilds() {
		return fetchAllPages((request) =>
			buildsApi.listBuilds({ userId: userContext.userId, ...request })
		);
	}

	async function handleMods(
		sw: SwitchModel,
		plan: Exclude<ModPlan, { kind: 'none' }>,
		mods: SwitchMods | undefined
	) {
		const userId = userContext.userId;
		if (!userId) return;

		saving = true;
		saveError = null;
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
			if (modal.mode === 'mods' && modal.sw.id === sw.id) openSwitch(saved);
		} catch (err) {
			const failure = await modSaveFailure(err);
			if (failure.conflict) {
				const fresh = await switchesApi.getSwitch({ userId, switchId: sw.id }).catch(() => null);
				await grid?.refresh().catch(() => {});
				if (fresh && modal.mode === 'mods' && modal.sw.id === sw.id)
					modal = { mode: 'mods', sw: fresh, attempt: modal.attempt + 1, pendingMods: mods ?? {} };
			}
			saveError = failure.message;
		} finally {
			saving = false;
		}
	}

	async function refreshEditingSwitch(switchId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		const sw = await switchesApi.getSwitch({ userId, switchId });
		await grid?.refresh();
		if (modal.mode === 'edit' && modal.sw.id === switchId) modal = { mode: 'edit', sw };
	}

	async function uploadSwitchImage(switchId: string, file: File) {
		const userId = userContext.userId;
		if (!userId) return;

		await uploadImage(file, (imageUploadRequest) =>
			switchesApi.setSwitchImage({ userId, switchId, imageUploadRequest })
		);
	}

	async function handleImageUpload(switchId: string, file: File) {
		photoNotice = null;
		staleImages.cancel();
		await pendingImages.pause(switchId, async () => {
			await uploadSwitchImage(switchId, file);
			await refreshEditingSwitch(switchId).catch(() => {});
		});
	}

	async function handleImageRemove(switchId: string) {
		const userId = userContext.userId;
		if (!userId) return;
		photoNotice = null;
		await pendingImages.pause(switchId, async () => {
			await switchesApi.deleteSwitchImage({ userId, switchId });
			await refreshEditingSwitch(switchId);
		});
	}

	async function deleteSwitch(switchId: string) {
		const userId = userContext.userId;
		if (!userId) return;

		deleting = true;
		deleteError = null;
		try {
			await switchesApi.deleteSwitch({ userId, switchId });
			await grid?.refresh();
			closeModal();
		} catch (err) {
			const failure = await deleteFailure(
				err,
				(buildId) => buildsApi.getBuild({ userId, buildId }),
				{
					stillUsed: 'This switch is still used by one or more builds.',
					failed: 'Could not delete this switch.'
				}
			);
			if ('blockingBuilds' in failure) blockingBuilds = failure.blockingBuilds;
			else deleteError = failure.error;
		} finally {
			deleting = false;
		}
	}
</script>

<svelte:head><title>{pageTitle('Switches', `@${userContext.username}`)}</title></svelte:head>

{#if notice}
	<PageNotice onDismiss={() => (notice = null)}>{notice}</PageNotice>
{/if}

<CollectionGrid
	bind:this={grid}
	userId={userContext.userId}
	fetchPage={(userId: string, request: PageRequest) =>
		switchesApi.listSwitches({ userId, ...request })}
	itemKey={(sw) => sw.id ?? ''}
	emptyMessage="No switches yet."
	getName={(sw) => sw.name}
	searchFields={switchFields}
	getOrderStatus={(sw) => sw.orderStatus}
	onAdd={userContext.isOwnProfile ? openCreate : undefined}
	addLabel="Add switch"
	onOpen={openSwitch}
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
			onclick={() => openSwitch(sw)}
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
	open={modal.mode !== 'closed'}
	onClose={closeModal}
	obscured={viewerOpen}
	isDirty={() => form?.isDirty() ?? false}
>
	{#snippet headerExtra()}
		{#if modal.mode === 'view'}
			<VisibilityBadge visibility={modal.sw.visibility} />
			<ShareButton id={modal.sw.id ?? ''} title={modal.sw.name} visibility={modal.sw.visibility} />
		{/if}
	{/snippet}
	{#if modal.mode === 'view'}
		{@const viewedId = modal.sw.id}
		<SwitchDetails
			sw={modal.sw}
			onImageClick={() => (viewerOpen = true)}
			onImageError={() => staleImages.refetch(viewedId)}
			{showPrice}
		/>

		{#if userContext.isOwnProfile}
			{@const sw = modal.sw}
			<div
				class="mt-6 flex flex-wrap items-center gap-2 border-t pt-4"
				style="border-color: var(--border)"
			>
				<button type="button" class="btn" onclick={() => openEdit(sw)}>Edit</button>
				{#if canMod(sw)}
					<button type="button" class="btn" onclick={() => openMods(sw)}>Mods…</button>
				{/if}
				{#if blockingBuilds}
					<DeleteBlocked builds={blockingBuilds} onCancel={() => (blockingBuilds = null)} />
				{:else if confirmingDelete}
					<span class="text-sm">Delete "{sw.name}"?</span>
					<button
						type="button"
						class="btn"
						style="color: var(--danger)"
						disabled={deleting}
						onclick={() => deleteSwitch(sw.id ?? '')}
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
		<SwitchForm
			{saving}
			error={saveError}
			onSubmit={handleCreate}
			onCancel={closeModal}
			bind:this={form}
		/>
	{:else if modal.mode === 'mods'}
		{@const sw = modal.sw}
		{#key modal.attempt}
			<SwitchModsForm
				{sw}
				pendingMods={modal.pendingMods}
				{loadBuilds}
				{saving}
				error={saveError}
				onSubmit={(plan, mods) => handleMods(sw, plan, mods)}
				onCancel={() => {
					saveError = null;
					modal = { mode: 'view', sw };
				}}
				bind:this={form}
			/>
		{/key}
	{:else if modal.mode === 'edit'}
		{@const sw = modal.sw}
		<SwitchForm
			initial={sw}
			{saving}
			error={saveError ?? photoNotice}
			onSubmit={(input) => handleUpdate(sw.id ?? '', input)}
			onCancel={() => {
				modal = { mode: 'view', sw };
			}}
			onImageUpload={(file) => handleImageUpload(sw.id ?? '', file)}
			onImageRemove={() => handleImageRemove(sw.id ?? '')}
			bind:this={form}
		/>
	{/if}
</Modal>

{#if modal.mode === 'view' && viewerUrl}
	<ImageViewer
		open={viewerOpen}
		src={viewerUrl}
		alt={modal.sw.name}
		onClose={() => (viewerOpen = false)}
	/>
{/if}
