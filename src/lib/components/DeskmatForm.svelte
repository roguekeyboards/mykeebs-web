<script lang="ts">
	import { shownUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { untrack } from 'svelte';
	import type { Deskmat, DeskmatInput } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import PurchaseFields from '#lib/components/PurchaseFields.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import KeycapSetSelect from '#lib/components/KeycapSetSelect.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { X } from '@lucide/svelte';
	import {
		purchaseDateError,
		purchaseDraft,
		purchaseInput,
		purchaseSummary
	} from '#lib/purchases.js';
	import { dimensionError } from '#lib/deskmats.js';
	import { trackDirty } from '#lib/dirty.js';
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

	const changed = trackDirty(() => [
		brand,
		name,
		widthMm,
		heightMm,
		thicknessMm,
		material,
		stitched,
		keycapSetId,
		purchaseInput(purchase),
		notes,
		visibility
	]);

	export function isDirty(): boolean {
		return changed() || stagedImages.length > 0;
	}

	let validationError = $state<string | null>(null);

	function handleSubmit() {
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

<FormShell
	heading={initial ? 'Edit deskmat' : 'Add deskmat'}
	submitLabel={initial ? 'Save changes' : 'Add deskmat'}
	{saving}
	busy={imageBusy}
	{error}
	{validationError}
	onSubmit={handleSubmit}
	{onCancel}
>
	<div class="flex flex-col gap-2">
		<span class="field-label">Images</span>
		<div class="flex flex-wrap gap-3">
			{#if initial}
				{#each initial.images ?? [] as image, index (image.imageId)}
					{@const url = shownUrl(image)}
					<div class="relative">
						{#if url === undefined}
							<ImagePlaceholder {image} class="h-20 w-20" />
						{:else}
							<img
								src={url}
								alt={initial.name}
								class="kc-thumb h-20 w-20 object-contain"
								loading="lazy"
								decoding="async"
							/>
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
		<TextField label="Brand" name="brand" bind:value={brand} required autofocus />
		<TextField label="Name" name="name" bind:value={name} required />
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
		<SelectField
			label="Material"
			name="material"
			category="deskmat_material"
			bind:value={material}
		/>

		<label class="flex flex-col gap-1.5">
			<span class="field-label">Stitched edges</span>
			<select name="stitchedEdges" class="field-select w-full" bind:value={stitched}>
				<option value="">—</option>
				<option value="yes">Yes</option>
				<option value="no">No</option>
			</select>
		</label>

		<KeycapSetSelect
			{userId}
			current={seed?.keycapSet}
			label="Matching keycap set"
			bind:value={keycapSetId}
			class="sm:col-span-2"
		/>
	</div>

	<details class="field-group" bind:open={purchaseOpen}>
		<summary>
			Purchase
			<span class="field-group-hint">— {deskmatPurchaseSummary}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<PurchaseFields bind:purchase />
		</div>
	</details>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={notes}
		></textarea>
	</label>
</FormShell>
