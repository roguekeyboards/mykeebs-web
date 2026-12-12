<script lang="ts">
	import { trackDirty } from '#lib/dirty.js';
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { untrack } from 'svelte';
	import type { Switch as SwitchModel, SwitchInput } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import BulkPurchaseFields from '#lib/components/BulkPurchaseFields.svelte';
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
		initial?: SwitchModel;
		saving: boolean;
		error: string | null;
		onSubmit: (input: SwitchInput, stagedImage?: File) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: () => Promise<void>;
	} = $props();

	const initialImageUrl = $derived(shownUrl(initial?.image));

	const seed = untrack(() => initial);

	const uid = $props.id();

	let brand = $state(seed?.brand ?? '');
	let manufacturer = $state(seed?.manufacturer ?? '');
	let name = $state(seed?.name ?? '');
	let type = $state(seed?.type ?? '');
	let pins = $state(seed?.pins != null ? String(seed.pins) : '');
	let factoryLubed = $state(seed?.factoryLubed ?? false);
	let topHousing = $state(seed?.material?.topHousing ?? '');
	let bottomHousing = $state(seed?.material?.bottomHousing ?? '');
	let stem = $state(seed?.material?.stem ?? '');
	let actuation = $state<number | undefined>(seed?.force?.actuation);
	let bottomOut = $state<number | undefined>(seed?.force?.bottomOut);
	let springMaterial = $state(seed?.spring?.material ?? '');
	let springLength = $state<number | undefined>(seed?.spring?.length);
	let preTravel = $state<number | undefined>(seed?.spring?.preTravel);
	let totalTravel = $state<number | undefined>(seed?.spring?.totalTravel);
	let purchases = $state(bulkPurchaseDrafts(seed?.purchases));
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	let constructionOpen = $state(
		Boolean(seed?.material?.topHousing || seed?.material?.bottomHousing || seed?.material?.stem)
	);
	let feelOpen = $state(
		Boolean(
			seed?.force?.actuation != null ||
			seed?.force?.bottomOut != null ||
			seed?.spring?.material ||
			seed?.spring?.length != null ||
			seed?.spring?.preTravel != null ||
			seed?.spring?.totalTravel != null
		)
	);
	let purchaseOpen = $state(Boolean(seed?.purchases?.length));

	let constructionSummary = $derived(
		[topHousing, bottomHousing, stem].filter((v) => v.trim()).join(' · ') || 'Not set'
	);
	let feelSummary = $derived(
		[actuation != null ? `${actuation}g actuation` : undefined, springMaterial.trim() || undefined]
			.filter(Boolean)
			.join(' · ') || 'Not set'
	);
	let purchaseSummary = $derived(bulkPurchasesSummary(purchases) ?? 'Not set');

	function toNumber(value: string): number | undefined {
		const trimmed = value.trim();
		if (!trimmed) return undefined;
		const n = Number(trimmed);
		return Number.isNaN(n) ? undefined : n;
	}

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

	const changed = trackDirty(() => [
		brand,
		manufacturer,
		name,
		type,
		pins,
		factoryLubed,
		topHousing,
		bottomHousing,
		stem,
		actuation,
		bottomOut,
		springMaterial,
		springLength,
		preTravel,
		totalTravel,
		filledPurchases(purchases),
		notes,
		visibility
	]);

	export function isDirty(): boolean {
		return changed() || stagedImage != null;
	}

	let validationError = $state<string | null>(null);

	function handleSubmit() {
		validationError = null;

		if (!brand.trim() || !name.trim() || !type.trim()) {
			validationError = 'Brand, name, and type are required.';
			return;
		}

		const purchaseError = bulkPurchaseError(purchases);
		if (purchaseError) {
			validationError = purchaseError;
			purchaseOpen = true;
			return;
		}

		const hasMaterial = topHousing.trim() || bottomHousing.trim() || stem.trim();
		const hasForce = actuation != null || bottomOut != null;
		const hasSpring =
			springMaterial.trim() || springLength != null || preTravel != null || totalTravel != null;

		const input: SwitchInput = {
			brand: brand.trim(),
			manufacturer: manufacturer.trim() || undefined,
			name: name.trim(),
			type: type.trim(),
			pins: toNumber(pins),
			factoryLubed: factoryLubed || undefined,
			material: hasMaterial
				? {
						topHousing: topHousing.trim() || undefined,
						bottomHousing: bottomHousing.trim() || undefined,
						stem: stem.trim() || undefined
					}
				: undefined,
			force: hasForce
				? {
						actuation,
						bottomOut
					}
				: undefined,
			spring: hasSpring
				? {
						material: springMaterial.trim() || undefined,
						length: springLength,
						preTravel,
						totalTravel
					}
				: undefined,
			mods: seed?.mods,
			purchases: bulkPurchaseInputs(purchases),
			notes: notes.trim() || undefined,
			visibility
		};

		onSubmit(input, stagedImage ?? undefined);
	}
</script>

<FormShell
	heading={initial ? 'Edit switch' : 'Add switch'}
	submitLabel={initial ? 'Save changes' : 'Add switch'}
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
				alt="Selected switch"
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
		<VisibilityPicker bind:value={visibility} />
	</fieldset>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<TextField label="Brand" name="brand" bind:value={brand} required autofocus />

		<TextField label="Name" name="name" bind:value={name} required />

		<SelectField
			label="Type"
			name="type"
			category="switch_type"
			bind:value={type}
			placeholder="Select a type…"
			placeholderDisabled
			required
		/>

		<TextField label="Manufacturer" name="manufacturer" bind:value={manufacturer} />

		<div class="flex flex-col gap-1.5">
			<label class="field-label" for="{uid}-pins">Pins</label>
			<div class="flex items-center gap-3">
				<select id="{uid}-pins" class="field-select w-24 shrink-0" bind:value={pins}>
					<option value="">—</option>
					<option value="3">3-pin</option>
					<option value="5">5-pin</option>
				</select>
				<label class="flex items-center gap-2 whitespace-nowrap">
					<input
						name="factoryLubed"
						type="checkbox"
						class="field-checkbox"
						bind:checked={factoryLubed}
					/>
					<span class="text-sm">Factory lubed</span>
				</label>
			</div>
		</div>
	</div>

	<details class="field-group" bind:open={constructionOpen}>
		<summary>
			Construction
			<span class="field-group-hint">— {constructionSummary}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-3">
			<SelectField
				label="Top housing"
				name="topHousing"
				category="switch_material"
				bind:value={topHousing}
			/>
			<SelectField
				label="Bottom housing"
				name="bottomHousing"
				category="switch_material"
				bind:value={bottomHousing}
			/>
			<SelectField label="Stem" name="stem" category="switch_material" bind:value={stem} />
		</div>
	</details>

	<details class="field-group" bind:open={feelOpen}>
		<summary>
			Feel
			<span class="field-group-hint">— {feelSummary}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Actuation force (g)</span>
				<input
					name="actuation"
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					bind:value={actuation}
				/>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Bottom-out force (g)</span>
				<input
					name="bottomOut"
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					bind:value={bottomOut}
				/>
			</label>
			<SelectField
				label="Spring material"
				name="springMaterial"
				category="switch_spring_material"
				bind:value={springMaterial}
			/>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Spring length (mm)</span>
				<input
					name="springLength"
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					bind:value={springLength}
				/>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Pre-travel (mm)</span>
				<input
					name="preTravel"
					type="number"
					class="field-input"
					min="0"
					step="0.01"
					bind:value={preTravel}
				/>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Total travel (mm)</span>
				<input
					name="totalTravel"
					type="number"
					class="field-input"
					min="0"
					step="0.01"
					bind:value={totalTravel}
				/>
			</label>
		</div>
	</details>

	<details class="field-group" bind:open={purchaseOpen}>
		<summary>
			Purchase
			<span class="field-group-hint">— {purchaseSummary}</span>
		</summary>
		<div class="field-group-body">
			<BulkPurchaseFields bind:purchases priceHint="The total paid for all of them." />
		</div>
	</details>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={notes}
		></textarea>
	</label>
</FormShell>
