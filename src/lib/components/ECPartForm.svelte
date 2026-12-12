<script lang="ts">
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { trackDirty } from '#lib/dirty.js';
	import { shownUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import BulkPurchaseFields from '#lib/components/BulkPurchaseFields.svelte';
	import { untrack } from 'svelte';
	import type { ECPart, ECPartInput, ECPartType } from '@roguekeyboards/mykeebs-api-client';
	import { ECPartSize, ECSliderStem, Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import { EC_PART_TYPES, ecPartTypeLabel } from '#lib/ec-parts.js';
	import {
		bulkPurchaseDrafts,
		bulkPurchaseError,
		bulkPurchaseInputs,
		filledPurchases,
		bulkPurchasesSummary
	} from '#lib/purchases.js';

	let {
		initial,
		saving,
		error,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		initial?: ECPart;
		saving: boolean;
		error: string | null;
		onSubmit: (input: ECPartInput, stagedImage?: File) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: () => Promise<void>;
	} = $props();

	const initialImageUrl = $derived(shownUrl(initial?.image));

	const seed = untrack(() => initial);

	function snapshot(part?: ECPart) {
		return {
			brand: part?.brand ?? '',
			name: part?.name ?? '',
			partType: (part?.partType ?? '') as ECPartType | '',
			domeWeight: part?.domes?.weight,
			domeMaterial: part?.domes?.material ?? '',
			domeColor: part?.domes?.color ?? '',
			sliderSize: part?.sliders?.size ?? '',
			sliderStem: part?.sliders?.stem ?? '',
			sliderMaterial: part?.sliders?.material ?? '',
			housingSize: part?.housings?.size ?? '',
			housingMaterial: part?.housings?.material ?? '',
			springMaterial: part?.springs?.material ?? '',
			ringMaterial: part?.rings?.material ?? '',
			ringThickness: part?.rings?.thickness,
			notes: part?.notes ?? '',
			visibility: part?.visibility ?? Visibility.Private
		};
	}

	let values = $state(snapshot(seed));
	let purchases = $state(bulkPurchaseDrafts(seed?.purchases));

	let purchaseOpen = $state(Boolean(seed?.purchases?.length));
	let purchaseHint = $derived(bulkPurchasesSummary(purchases) ?? 'Not set');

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

	const changed = trackDirty(() => [values, filledPurchases(purchases)]);

	export function isDirty(): boolean {
		return changed() || stagedImage != null;
	}

	let validationError = $state<string | null>(null);

	const text = (value: string) => value.trim() || undefined;

	function subObject(): Partial<ECPartInput> {
		const v = values;
		switch (v.partType) {
			case 'domes':
				return {
					domes: {
						weight: v.domeWeight ?? undefined,
						material: text(v.domeMaterial),
						color: text(v.domeColor)
					}
				};
			case 'sliders':
				return {
					sliders: {
						size: (v.sliderSize || undefined) as ECPartSize | undefined,
						stem: (v.sliderStem || undefined) as ECSliderStem | undefined,
						material: text(v.sliderMaterial)
					}
				};
			case 'housings':
				return {
					housings: {
						size: (v.housingSize || undefined) as ECPartSize | undefined,
						material: text(v.housingMaterial)
					}
				};
			case 'springs':
				return { springs: { material: text(v.springMaterial) } };
			case 'rings':
				return {
					rings: { material: text(v.ringMaterial), thickness: v.ringThickness ?? undefined }
				};
			default:
				return {};
		}
	}

	function handleSubmit() {
		validationError = null;

		const partType = values.partType;
		if (!values.brand.trim() || !values.name.trim() || !partType) {
			validationError = 'Brand, name, and part type are required.';
			return;
		}

		const purchaseError = bulkPurchaseError(purchases);
		if (purchaseError) {
			validationError = purchaseError;
			purchaseOpen = true;
			return;
		}

		const input: ECPartInput = {
			brand: values.brand.trim(),
			name: values.name.trim(),
			partType,
			...subObject(),
			purchases: bulkPurchaseInputs(purchases),
			notes: text(values.notes),
			visibility: values.visibility
		};

		onSubmit(input, stagedImage ?? undefined);
	}
</script>

{#snippet sizeSelect(field: 'sliderSize' | 'housingSize')}
	<SelectField
		label="Size"
		name={field}
		options={Object.values(ECPartSize)}
		bind:value={values[field]}
	/>
{/snippet}

{#snippet materialSelect(
	field: 'sliderMaterial' | 'housingMaterial' | 'springMaterial' | 'ringMaterial',
	category: string
)}
	<SelectField label="Material" name={field} {category} bind:value={values[field]} />
{/snippet}

<FormShell
	heading={initial ? 'Edit EC part' : 'Add EC part'}
	submitLabel={initial ? 'Save changes' : 'Add EC part'}
	{saving}
	busy={imageBusy}
	{error}
	{validationError}
	onSubmit={handleSubmit}
	{onCancel}
>
	<div class="flex items-center gap-4">
		{#if initial && initialImageUrl}
			<img
				src={initialImageUrl}
				alt={initial.name}
				class="kc-thumb h-20 w-20 shrink-0 object-contain"
				decoding="async"
			/>
		{:else if initial?.image}
			<ImagePlaceholder image={initial.image} class="h-20 w-20 shrink-0" />
		{:else if stagedImagePreview}
			<img
				src={stagedImagePreview}
				alt="Selected EC part"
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
					<button type="button" class="btn" onclick={clearStagedImage}> Remove </button>
				{/if}
			</div>
			{#if imageError}
				<span class="text-xs" role="alert" style="color: var(--danger)">{imageError}</span>
			{/if}
		</div>
		<input
			name="images"
			bind:this={fileInput}
			type="file"
			accept="image/*"
			class="hidden"
			onchange={onImagePick}
		/>
	</div>

	<fieldset class="flex flex-col items-start gap-1.5">
		<legend class="field-label mb-1.5">Visibility</legend>
		<VisibilityPicker bind:value={values.visibility} />
	</fieldset>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<TextField label="Brand" name="brand" bind:value={values.brand} required autofocus />

		<TextField label="Name" name="name" bind:value={values.name} required />

		<SelectField
			label="Part type"
			name="partType"
			options={EC_PART_TYPES}
			optionLabel={ecPartTypeLabel}
			bind:value={values.partType}
			placeholder="Select a part type…"
			placeholderDisabled
			required
		/>
	</div>

	{#if values.partType === 'domes'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Weight (g)</span>
				<input
					name="domeWeight"
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					bind:value={values.domeWeight}
				/>
			</label>
			<SelectField
				label="Material"
				name="domeMaterial"
				category="ec_dome_material"
				bind:value={values.domeMaterial}
			/>
			<TextField label="Color" name="domeColor" bind:value={values.domeColor} />
		</div>
	{:else if values.partType === 'sliders'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{@render sizeSelect('sliderSize')}
			<SelectField
				label="Stem"
				name="sliderStem"
				options={Object.values(ECSliderStem)}
				bind:value={values.sliderStem}
			/>
			{@render materialSelect('sliderMaterial', 'switch_material')}
		</div>
	{:else if values.partType === 'housings'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{@render sizeSelect('housingSize')}
			{@render materialSelect('housingMaterial', 'switch_material')}
		</div>
	{:else if values.partType === 'springs'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{@render materialSelect('springMaterial', 'switch_spring_material')}
		</div>
	{:else if values.partType === 'rings'}
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{@render materialSelect('ringMaterial', 'ec_ring_material')}
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Thickness (mm)</span>
				<input
					name="ringThickness"
					type="number"
					class="field-input"
					min="0"
					step="0.01"
					bind:value={values.ringThickness}
				/>
			</label>
		</div>
	{/if}

	<details class="field-group" bind:open={purchaseOpen}>
		<summary>
			Purchase
			<span class="field-group-hint">— {purchaseHint}</span>
		</summary>
		<div class="field-group-body">
			<BulkPurchaseFields bind:purchases priceHint="The total paid for all of them." />
		</div>
	</details>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={values.notes}
		></textarea>
	</label>
</FormShell>
