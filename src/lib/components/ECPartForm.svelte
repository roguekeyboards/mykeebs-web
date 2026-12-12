<script lang="ts">
	import ImageField from '#lib/components/ImageField.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { trackDirty } from '#lib/dirty.js';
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
	let stagedImage = $state<File | null>(null);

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
	<ImageField
		editing={Boolean(initial)}
		image={initial?.image}
		alt={initial?.name ?? ''}
		stagedAlt="Selected EC part"
		bind:staged={stagedImage}
		bind:busy={imageBusy}
		onUpload={onImageUpload}
		onRemove={onImageRemove}
	/>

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
