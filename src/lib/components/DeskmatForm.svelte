<script lang="ts">
	import { isPending } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import PendingReviewBadge from '#lib/components/PendingReviewBadge.svelte';
	import RejectedImage from '#lib/components/RejectedImage.svelte';
	import { untrack } from 'svelte';
	import type { Deskmat, DeskmatInput, KeycapSetRef } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from './VisibilityPicker.svelte';
	import PurchaseFields from './PurchaseFields.svelte';
	import { keycapSetsApi, lookupsApi } from '#lib/api/client.js';
	import { fetchAllPages } from '#lib/pagination.js';
	import { X } from '@lucide/svelte';
	import {
		purchaseDateError,
		purchaseDraft,
		purchaseInput,
		purchaseSummary
	} from '#lib/keyboard-parts.js';
	import { dimensionError, keycapSetLabel } from '#lib/deskmats.js';
	import { limitNotice, MAX_IMAGES, takeWithinLimit } from '#lib/image-limit.js';

	let {
		userId,
		initial,
		saving,
		error,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		userId: string;
		initial?: Deskmat;
		saving: boolean;
		error: string | null;
		onSubmit: (input: DeskmatInput, stagedImages: File[] | undefined) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: (imageId: string) => Promise<void>;
	} = $props();

	// Read once: a form keeps its in-progress edits when `initial` refreshes.
	const seed = untrack(() => initial);

	const stitchedValue = (stitched: boolean | undefined) =>
		stitched == null ? '' : stitched ? 'yes' : 'no';

	let brand = $state(seed?.brand ?? '');
	let name = $state(seed?.name ?? '');
	let widthMm = $state<number | undefined>(seed?.widthMm);
	let heightMm = $state<number | undefined>(seed?.heightMm);
	let thicknessMm = $state<number | undefined>(seed?.thicknessMm);
	let material = $state(seed?.material ?? '');
	let stitched = $state(stitchedValue(seed?.stitchedEdges));
	let keycapSetId = $state(seed?.keycapSet?.id ?? '');
	let purchase = $state(purchaseDraft(seed?.purchase));
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	let purchaseOpen = $state(Boolean(seed?.purchase));
	let deskmatPurchaseSummary = $derived(purchaseSummary(purchase) ?? 'Not set');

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
		Promise.all([
			lookupsApi.getLookup({ category: 'deskmat_material' }),
			lookupsApi.getLookup({ category: 'vendor' }),
			lookupsApi.getLookup({ category: 'order_status' })
		])
			.then(([materialLookup, vendorLookup, statusLookup]) => {
				materials = materialLookup.values;
				vendors = vendorLookup.values;
				orderStatuses = statusLookup.values;
			})
			// Lookups only populate suggestions; the fields work without them.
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

	type StagedImage = { file: File; preview: string };
	let stagedImages = $state<StagedImage[]>([]);
	const imageCount = $derived(initial ? (initial.images?.length ?? 0) : stagedImages.length);
	const atImageLimit = $derived(imageCount >= MAX_IMAGES);

	$effect(() => {
		return () => {
			for (const staged of stagedImages) URL.revokeObjectURL(staged.preview);
		};
	});

	function onImagePick(event: Event) {
		const picked = Array.from((event.target as HTMLInputElement).files ?? []);
		if (picked.length === 0) return;
		const { accepted: files, skipped } = takeWithinLimit(picked, imageCount);
		const notice = skipped > 0 ? limitNotice(skipped) : null;

		if (!initial) {
			stagedImages = [
				...stagedImages,
				...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))
			];
			imageError = notice;
			if (fileInput) fileInput.value = '';
			return;
		}

		uploadImages(files, notice);
	}

	async function uploadImages(files: File[], notice: string | null) {
		if (!onImageUpload) return;
		imageError = null;
		imageBusy = true;
		try {
			const failure = await uploadEach(files, onImageUpload);
			imageError =
				[notice, failure && pickedUploadMessage(failure)].filter(Boolean).join(' ') || null;
		} finally {
			imageBusy = false;
			if (fileInput) fileInput.value = '';
		}
	}

	function removeStagedImage(index: number) {
		const [removed] = stagedImages.splice(index, 1);
		stagedImages = [...stagedImages];
		if (removed) URL.revokeObjectURL(removed.preview);
	}

	async function removeImage(imageId: string) {
		if (!onImageRemove) return;
		imageError = null;
		imageBusy = true;
		try {
			await onImageRemove(imageId);
		} catch {
			imageError = 'Could not remove the image.';
		} finally {
			imageBusy = false;
		}
	}

	const snapshot = () =>
		JSON.stringify([
			brand,
			name,
			widthMm ?? null,
			heightMm ?? null,
			thicknessMm ?? null,
			material,
			stitched,
			keycapSetId,
			purchaseInput(purchase),
			notes,
			visibility
		]);
	const initialSnapshot = snapshot();

	export function isDirty(): boolean {
		return snapshot() !== initialSnapshot || stagedImages.length > 0;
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

		if (!brand.trim() || !name.trim()) {
			validationError = 'Brand and name are required.';
			return;
		}

		const sizeError = dimensionError({ widthMm, heightMm, thicknessMm });
		if (sizeError) {
			validationError = sizeError;
			return;
		}

		const dateError = purchaseDateError(purchase);
		if (dateError) {
			validationError = dateError;
			purchaseOpen = true;
			return;
		}

		const input: DeskmatInput = {
			brand: brand.trim(),
			name: name.trim(),
			widthMm: widthMm ?? undefined,
			heightMm: heightMm ?? undefined,
			thicknessMm: thicknessMm ?? undefined,
			material: material || undefined,
			stitchedEdges: stitched === '' ? undefined : stitched === 'yes',
			keycapSetId: keycapSetId || undefined,
			purchase: purchaseInput(purchase),
			notes: notes.trim() || undefined,
			visibility
		};

		onSubmit(
			input,
			stagedImages.length > 0 ? stagedImages.map((staged) => staged.file) : undefined
		);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form class="flex flex-col gap-5" onsubmit={handleSubmit} onkeydown={guardEnterSubmit}>
	<h2 class="heading-lg text-2xl">{initial ? 'Edit deskmat' : 'Add deskmat'}</h2>

	<div class="flex flex-col gap-2">
		<span class="field-label">Images</span>
		<div class="flex flex-wrap gap-3">
			{#if initial}
				{#each initial.images ?? [] as image, index (image.imageId)}
					<div class="relative">
						{#if image.url === undefined}
							<RejectedImage reason={image.rejectionReason} class="h-20 w-20" />
						{:else}
							<img
								src={image.url}
								alt={initial.name}
								class="kc-thumb h-20 w-20 object-contain"
								loading="lazy"
								decoding="async"
							/>
							{#if isPending(image)}
								<PendingReviewBadge />
							{/if}
						{/if}
						<button
							type="button"
							class="btn-icon absolute -top-2 -right-2 h-6 w-6 text-xs"
							disabled={imageBusy}
							aria-label="Remove image {index + 1} of {initial.images?.length}"
							onclick={() => removeImage(image.imageId)}
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</div>
				{/each}
			{:else}
				{#each stagedImages as staged, index (staged.preview)}
					<div class="relative">
						<img
							src={staged.preview}
							alt="Selected deskmat"
							class="kc-thumb h-20 w-20 object-contain"
							decoding="async"
						/>
						<button
							type="button"
							class="btn-icon absolute -top-2 -right-2 h-6 w-6 text-xs"
							aria-label="Remove image {index + 1} of {stagedImages.length}"
							onclick={() => removeStagedImage(index)}
						>
							<X class="h-3.5 w-3.5" />
						</button>
					</div>
				{/each}
			{/if}
			<button
				type="button"
				class="btn"
				disabled={imageBusy || atImageLimit}
				onclick={() => fileInput?.click()}
			>
				{imageBusy ? 'Working…' : '+ Add photo'}
			</button>
		</div>
		{#if atImageLimit}
			<span class="text-faint text-xs">Up to {MAX_IMAGES} photos. Remove one to add another.</span>
		{/if}
		{#if imageError}
			<span class="text-xs" role="alert" style="color: var(--danger)">{imageError}</span>
		{/if}
		<input
			name="images"
			bind:this={fileInput}
			type="file"
			accept="image/*"
			multiple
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
				Brand <span aria-hidden="true" style="color: var(--danger)">*</span>
			</span>
			<input
				name="brand"
				type="text"
				class="field-input"
				bind:value={brand}
				aria-required="true"
				aria-invalid={validationError !== null && !brand.trim()}
				aria-describedby={validationError !== null && !brand.trim() ? validationId : undefined}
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
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
		<label class="flex flex-col gap-1.5">
			<span class="field-label">Width (mm)</span>
			<input
				name="widthMm"
				type="number"
				class="field-input"
				min="0"
				max="10000"
				step="any"
				bind:value={widthMm}
			/>
		</label>
		<label class="flex flex-col gap-1.5">
			<span class="field-label">Height (mm)</span>
			<input
				name="heightMm"
				type="number"
				class="field-input"
				min="0"
				max="10000"
				step="any"
				bind:value={heightMm}
			/>
		</label>
		<label class="flex flex-col gap-1.5">
			<span class="field-label">Thickness (mm)</span>
			<input
				name="thicknessMm"
				type="number"
				class="field-input"
				min="0"
				max="100"
				step="0.1"
				bind:value={thicknessMm}
			/>
		</label>
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<label class="flex flex-col gap-1.5">
			<span class="field-label">Material</span>
			<select name="material" class="field-select w-full" bind:value={material}>
				<option value="">—</option>
				{#each optionsWith(materials, material) as value (value)}
					<option {value}>{value}</option>
				{/each}
			</select>
		</label>

		<label class="flex flex-col gap-1.5">
			<span class="field-label">Stitched edges</span>
			<select name="stitchedEdges" class="field-select w-full" bind:value={stitched}>
				<option value="">—</option>
				<option value="yes">Yes</option>
				<option value="no">No</option>
			</select>
		</label>

		<label class="flex flex-col gap-1.5 sm:col-span-2">
			<span class="field-label">Matching keycap set</span>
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
			<span class="field-group-hint">— {deskmatPurchaseSummary}</span>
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
			{saving ? 'Saving…' : initial ? 'Save changes' : 'Add deskmat'}
		</button>
		<button type="button" class="btn" disabled={saving} onclick={onCancel}>Cancel</button>
	</div>
</form>
