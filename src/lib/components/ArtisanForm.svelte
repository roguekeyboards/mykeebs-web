<script lang="ts">
	import { isPending } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import PendingReviewBadge from '#lib/components/PendingReviewBadge.svelte';
	import RejectedImage from '#lib/components/RejectedImage.svelte';
	import { untrack } from 'svelte';
	import type { Artisan, ArtisanInput, KeycapSetRef } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from './VisibilityPicker.svelte';
	import PurchaseFields from './PurchaseFields.svelte';
	import { keycapSetsApi, lookupsApi } from '#lib/api/client.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import {
		purchaseDateError,
		purchaseDraft,
		purchaseInput,
		purchaseSummary
	} from '#lib/keyboard-parts.js';
	import { keycapSetLabel } from '#lib/deskmats.js';

	let {
		userId,
		initial,
		keycapSetId: presetKeycapSetId,
		saving,
		error,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		userId: string;
		initial?: Artisan;
		keycapSetId?: string;
		saving: boolean;
		error: string | null;
		onSubmit: (input: ArtisanInput, stagedImage?: File) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: () => Promise<void>;
	} = $props();

	// Read once: a form keeps its in-progress edits when `initial` refreshes.
	const seed = untrack(() => initial);

	let maker = $state(seed?.maker ?? '');
	let name = $state(seed?.name ?? '');
	let colorway = $state(seed?.colorway ?? '');
	let size = $state(seed?.size ?? '');
	let profile = $state(seed?.profile ?? '');
	let row = $state(seed?.row ?? '');
	let material = $state(seed?.material ?? '');
	let keycapSetId = $state(seed?.keycapSet?.id ?? untrack(() => presetKeycapSetId) ?? '');
	let purchase = $state(purchaseDraft(seed?.purchase));
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	let purchaseOpen = $state(Boolean(seed?.purchase));
	let artisanPurchaseSummary = $derived(purchaseSummary(purchase) ?? 'Not set');

	let sizes = $state<string[]>([]);
	let profiles = $state<string[]>([]);
	let rows = $state<string[]>([]);
	let materials = $state<string[]>([]);
	let vendors = $state<string[]>([]);
	let orderStatuses = $state<string[]>([]);
	let keycapSets = $state<KeycapSetRef[]>([]);

	function optionsWith(loaded: string[], current: string): string[] {
		return current && !loaded.includes(current) ? [current, ...loaded] : loaded;
	}

	const keycapSetOptions = $derived.by(() => {
		const current = seed?.keycapSet;
		const sets =
			current && !keycapSets.some((set) => set.id === current.id)
				? [current, ...keycapSets]
				: keycapSets;
		return sets
			.map((set) => ({ id: set.id, label: keycapSetLabel(set) }))
			.sort((a, b) => a.label.localeCompare(b.label));
	});

	$effect(() => {
		Promise.all(
			[
				'keycap_size',
				'keycap_profile',
				'keycap_row',
				'artisan_material',
				'vendor',
				'order_status'
			].map((category) => lookupsApi.getLookup({ category }))
		)
			.then(
				([sizeLookup, profileLookup, rowLookup, materialLookup, vendorLookup, statusLookup]) => {
					sizes = sizeLookup.values;
					profiles = profileLookup.values;
					rows = rowLookup.values;
					materials = materialLookup.values;
					vendors = vendorLookup.values;
					orderStatuses = statusLookup.values;
				}
			)
			.catch(() => {});
	});

	let keycapSetsError = $state(false);

	$effect(() => {
		const owner = userId;
		fetchAllPages((request) => keycapSetsApi.listKeycapSets({ userId: owner, ...request }))
			.then((sets) => {
				keycapSets = sets;
				keycapSetsError = false;
			})
			.catch(() => (keycapSetsError = true));
	});

	let imageBusy = $state(false);
	let imageError = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);

	let stagedImage = $state<File | null>(null);
	let stagedImagePreview = $state<string | null>(null);

	$effect(() => {
		return () => {
			if (stagedImagePreview) URL.revokeObjectURL(stagedImagePreview);
		};
	});

	function onImagePick(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (!file) return;

		if (!initial) {
			if (stagedImagePreview) URL.revokeObjectURL(stagedImagePreview);
			stagedImage = file;
			stagedImagePreview = URL.createObjectURL(file);
			if (fileInput) fileInput.value = '';
			return;
		}

		uploadImage(file);
	}

	async function uploadImage(file: File) {
		if (!onImageUpload) return;
		imageError = null;
		imageBusy = true;
		try {
			const failure = await uploadEach([file], onImageUpload);
			if (failure) imageError = pickedUploadMessage(failure);
		} finally {
			imageBusy = false;
			if (fileInput) fileInput.value = '';
		}
	}

	function clearStagedImage() {
		if (stagedImagePreview) URL.revokeObjectURL(stagedImagePreview);
		stagedImage = null;
		stagedImagePreview = null;
	}

	async function removeImage() {
		if (!onImageRemove) return;
		imageError = null;
		imageBusy = true;
		try {
			await onImageRemove();
		} catch {
			imageError = 'Could not remove the image.';
		} finally {
			imageBusy = false;
		}
	}

	const snapshot = () =>
		JSON.stringify([
			maker,
			name,
			colorway,
			size,
			profile,
			row,
			material,
			keycapSetId,
			purchaseInput(purchase),
			notes,
			visibility
		]);
	const initialSnapshot = snapshot();

	export function isDirty(): boolean {
		return snapshot() !== initialSnapshot || stagedImage != null;
	}

	let validationError = $state<string | null>(null);
	const uid = $props.id();
	const validationId = `validation-${uid}`;

	function guardEnterSubmit(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		const target = event.target as HTMLElement;
		if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return;
		event.preventDefault();
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		validationError = null;

		if (!maker.trim() || !name.trim()) {
			validationError = 'Maker and name are required.';
			return;
		}

		const dateError = purchaseDateError(purchase);
		if (dateError) {
			validationError = dateError;
			purchaseOpen = true;
			return;
		}

		const input: ArtisanInput = {
			maker: maker.trim(),
			name: name.trim(),
			colorway: colorway.trim() || undefined,
			size: size || undefined,
			profile: profile || undefined,
			row: row || undefined,
			material: material || undefined,
			keycapSetId: keycapSetId || undefined,
			purchase: purchaseInput(purchase),
			notes: notes.trim() || undefined,
			visibility
		};

		onSubmit(input, stagedImage ?? undefined);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form class="flex flex-col gap-5" onsubmit={handleSubmit} onkeydown={guardEnterSubmit}>
	<h2 class="heading-lg text-2xl">{initial ? 'Edit artisan' : 'Add artisan'}</h2>

	<div class="flex items-center gap-4">
		{#if initial?.image?.url}
			<div class="relative shrink-0">
				<img
					src={initial.image.url}
					alt={initial.name}
					class="kc-thumb h-20 w-20 object-contain"
					decoding="async"
				/>
				{#if isPending(initial.image)}
					<PendingReviewBadge />
				{/if}
			</div>
		{:else if initial?.image}
			<RejectedImage reason={initial.image.rejectionReason} class="h-20 w-20 shrink-0" />
		{:else if stagedImagePreview}
			<img
				src={stagedImagePreview}
				alt="Selected artisan"
				class="kc-thumb h-20 w-20 shrink-0 object-contain"
				decoding="async"
			/>
		{/if}
		<div class="flex flex-col gap-2">
			<div class="flex gap-2">
				<button type="button" class="btn" disabled={imageBusy} onclick={() => fileInput?.click()}>
					{imageBusy ? 'Working…' : initial?.image || stagedImage ? 'Change photo' : 'Add photo'}
				</button>
				{#if initial?.image}
					<button type="button" class="btn" disabled={imageBusy} onclick={removeImage}>
						Remove
					</button>
				{:else if stagedImage}
					<button type="button" class="btn" onclick={clearStagedImage}>Remove</button>
				{/if}
			</div>
			{#if imageError}
				<span class="text-xs" role="alert" style="color: var(--danger)">{imageError}</span>
			{/if}
		</div>
		<input
			name="image"
			bind:this={fileInput}
			type="file"
			accept="image/*"
			class="hidden"
			onchange={onImagePick}
		/>
	</div>

	<fieldset class="flex flex-col items-start gap-1.5">
		<legend class="field-label mb-1.5">Visibility</legend>
		<VisibilityPicker bind:value={visibility} />
	</fieldset>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<label class="flex flex-col gap-1.5">
			<span class="field-label">
				Maker <span aria-hidden="true" style="color: var(--danger)">*</span>
			</span>
			<input
				name="maker"
				type="text"
				class="field-input"
				bind:value={maker}
				aria-required="true"
				aria-invalid={validationError !== null && !maker.trim()}
				aria-describedby={validationError !== null && !maker.trim() ? validationId : undefined}
				autocomplete="off"
				data-autofocus
			/>
		</label>

		<label class="flex flex-col gap-1.5">
			<span class="field-label">
				Name <span aria-hidden="true" style="color: var(--danger)">*</span>
			</span>
			<input
				name="name"
				type="text"
				class="field-input"
				bind:value={name}
				aria-required="true"
				aria-invalid={validationError !== null && !name.trim()}
				aria-describedby={validationError !== null && !name.trim() ? validationId : undefined}
				autocomplete="off"
			/>
		</label>

		<label class="flex flex-col gap-1.5 sm:col-span-2">
			<span class="field-label">Colorway</span>
			<input
				name="colorway"
				type="text"
				class="field-input"
				bind:value={colorway}
				autocomplete="off"
			/>
		</label>
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<label class="flex flex-col gap-1.5">
			<span class="field-label">Size</span>
			<select name="size" class="field-select w-full" bind:value={size}>
				<option value="">—</option>
				{#each optionsWith(sizes, size) as value (value)}
					<option {value}>{value}</option>
				{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1.5">
			<span class="field-label">Profile</span>
			<select name="profile" class="field-select w-full" bind:value={profile}>
				<option value="">—</option>
				{#each optionsWith(profiles, profile) as value (value)}
					<option {value}>{value}</option>
				{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1.5">
			<span class="field-label">Row</span>
			<select name="row" class="field-select w-full" bind:value={row}>
				<option value="">—</option>
				{#each optionsWith(rows, row) as value (value)}
					<option {value}>{value}</option>
				{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1.5">
			<span class="field-label">Material</span>
			<select name="material" class="field-select w-full" bind:value={material}>
				<option value="">—</option>
				{#each optionsWith(materials, material) as value (value)}
					<option {value}>{value}</option>
				{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1.5 sm:col-span-2">
			<span class="field-label">Keycap set</span>
			<select name="keycapSetId" class="field-select w-full" bind:value={keycapSetId}>
				<option value="">None</option>
				{#each keycapSetOptions as option (option.id)}
					<option value={option.id}>{option.label}</option>
				{/each}
			</select>
			{#if keycapSetsError}
				<span class="text-xs" role="alert" style="color: var(--danger)">
					Could not load your keycap sets.
				</span>
			{/if}
		</label>
	</div>

	<details class="field-group" bind:open={purchaseOpen}>
		<summary>
			Purchase
			<span class="field-group-hint">— {artisanPurchaseSummary}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<PurchaseFields bind:purchase {vendors} {orderStatuses} />
		</div>
	</details>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={notes}
		></textarea>
	</label>

	{#if validationError}
		<p id={validationId} class="text-sm" role="alert" style="color: var(--danger)">
			{validationError}
		</p>
	{/if}
	{#if error}
		<p class="text-sm" role="alert" style="color: var(--danger)">{error}</p>
	{/if}

	<div class="mt-2 flex gap-2">
		<button type="submit" class="btn btn-accent" disabled={saving || imageBusy}>
			{saving ? 'Saving…' : initial ? 'Save changes' : 'Add artisan'}
		</button>
		<button type="button" class="btn" disabled={saving} onclick={onCancel}>Cancel</button>
	</div>
</form>
