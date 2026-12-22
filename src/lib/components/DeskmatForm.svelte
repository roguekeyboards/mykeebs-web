<script lang="ts">
	import ImagesField from '#lib/components/ImagesField.svelte';
	import { untrack } from 'svelte';
	import type { Deskmat, DeskmatInput } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import PurchaseFields from '#lib/components/PurchaseFields.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import KeycapSetSelect from '#lib/components/KeycapSetSelect.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import {
		purchaseDateError,
		purchaseDraft,
		purchaseInput,
		purchaseSummary
	} from '#lib/purchases.js';
	import { dimensionError } from '#lib/deskmats.js';
	import { trackDirty } from '#lib/dirty.js';
	import { changedOrder } from '#lib/image-order.js';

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
		onSubmit: (
			input: DeskmatInput,
			stagedImages: File[] | undefined,
			imageOrder: string[] | undefined
		) => void;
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
	let stagedImages = $state<File[]>([]);
	let imageOrder = $state<string[] | null>(null);
	const newImageOrder = $derived(changedOrder(initial?.images, imageOrder));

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
		return changed() || stagedImages.length > 0 || newImageOrder !== undefined;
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

		onSubmit(input, stagedImages.length > 0 ? stagedImages : undefined, newImageOrder);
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
	<ImagesField
		existing={initial ? (initial.images ?? []) : undefined}
		alt={initial?.name ?? ''}
		stagedAlt="Selected deskmat"
		bind:staged={stagedImages}
		bind:order={imageOrder}
		bind:busy={imageBusy}
		onUpload={onImageUpload}
		onRemove={onImageRemove}
	/>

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
