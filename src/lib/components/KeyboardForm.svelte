<script lang="ts">
	import { trackDirty } from '#lib/dirty.js';
	import { lookupList } from '#lib/lookups.svelte.js';
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { untrack } from 'svelte';
	import type { Keyboard, KeyboardInput } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import PurchaseFields from '#lib/components/PurchaseFields.svelte';
	import { X } from '@lucide/svelte';
	import {
		pcbDraft,
		pcbInput,
		pcbLabel,
		plateDraft,
		plateInput,
		type KeyboardParts
	} from '#lib/keyboard-parts.js';
	import {
		purchaseDateError,
		purchaseDraft,
		purchaseInput,
		purchaseSummary
	} from '#lib/purchases.js';
	import { limitNotice, MAX_IMAGES, takeWithinLimit } from '#lib/image-limit.js';

	let {
		initial,
		saving,
		error,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		initial?: Keyboard;
		saving: boolean;
		error: string | null;
		onSubmit: (
			input: KeyboardInput,
			stagedImages: File[] | undefined,
			parts: KeyboardParts
		) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: (imageId: string) => Promise<void>;
	} = $props();

	const seed = untrack(() => initial);

	let brand = $state(seed?.brand ?? '');
	let name = $state(seed?.name ?? '');
	let size = $state(seed?.size ?? '');
	let layout = $state(seed?.layout ?? '');
	let topCaseMaterial = $state(seed?.design?.topCase?.material ?? '');
	let topCaseColor = $state(seed?.design?.topCase?.color ?? '');
	let bottomCaseMaterial = $state(seed?.design?.bottomCase?.material ?? '');
	let bottomCaseColor = $state(seed?.design?.bottomCase?.color ?? '');
	let weightMaterial = $state(seed?.design?.weight?.material ?? '');
	let weightColor = $state(seed?.design?.weight?.color ?? '');
	let plates = $state((seed?.plates ?? []).map(plateDraft));
	let pcbs = $state((seed?.pcbs ?? []).map(pcbDraft));
	let purchase = $state(purchaseDraft(seed?.purchase));
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	let designOpen = $state(Boolean(seed?.design));
	let platesOpen = $state(plates.length > 0);
	let pcbsOpen = $state(pcbs.length > 0);
	let purchaseOpen = $state(Boolean(seed?.purchase));

	let designSummary = $derived(
		[
			topCaseColor.trim() || topCaseMaterial.trim() ? 'top case' : undefined,
			bottomCaseColor.trim() || bottomCaseMaterial.trim() ? 'bottom case' : undefined,
			weightColor.trim() || weightMaterial.trim() ? 'weight' : undefined
		]
			.filter(Boolean)
			.join(' · ') || 'Not set'
	);
	let platesSummary = $derived(
		plates.map((p) => p.material.trim() || 'New plate').join(' · ') || 'None'
	);
	let pcbsSummary = $derived(pcbs.map((p) => pcbLabel(p)).join(' · ') || 'None');
	let keyboardPurchaseSummary = $derived(purchaseSummary(purchase) ?? 'Not set');

	type LayoutValue = { name: string; sizes: string[] };

	const allLayouts = lookupList<LayoutValue>('keyboard_layout');

	let availableLayouts = $derived(
		size
			? allLayouts.values.filter((l) => l.sizes.includes(size)).map((l) => l.name)
			: allLayouts.values.map((l) => l.name)
	);

	$effect(() => {
		if (allLayouts.values.length === 0) return;
		if (size && layout && !availableLayouts.includes(layout)) layout = '';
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

	const changed = trackDirty(() => [
		brand,
		name,
		size,
		layout,
		topCaseMaterial,
		topCaseColor,
		bottomCaseMaterial,
		bottomCaseColor,
		weightMaterial,
		weightColor,
		plates.map((p) => [p.id, plateInput(p)]),
		pcbs.map((p) => [p.id, pcbInput(p)]),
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

		const hasTopCase = topCaseMaterial.trim() || topCaseColor.trim();
		const hasBottomCase = bottomCaseMaterial.trim() || bottomCaseColor.trim();
		const hasWeight = weightMaterial.trim() || weightColor.trim();
		const hasDesign = hasTopCase || hasBottomCase || hasWeight;

		if (plates.some((p) => !p.material.trim())) {
			validationError = 'Every plate needs a material.';
			platesOpen = true;
			return;
		}

		if (pcbs.some((p) => !p.assembly.trim() || !p.connectivity.trim())) {
			validationError = 'Every PCB needs an assembly and connectivity.';
			pcbsOpen = true;
			return;
		}

		const dateError = purchaseDateError(purchase);
		if (dateError) {
			validationError = dateError;
			purchaseOpen = true;
			return;
		}

		const plateIndex = plates.findIndex((p) => purchaseDateError(p.purchase));
		if (plateIndex !== -1) {
			const plate = plates[plateIndex];
			validationError = `Plate ${plateIndex + 1}: ${purchaseDateError(plate.purchase)}`;
			platesOpen = plate.purchaseOpen = true;
			return;
		}

		const pcbIndex = pcbs.findIndex((p) => purchaseDateError(p.purchase));
		if (pcbIndex !== -1) {
			const pcb = pcbs[pcbIndex];
			validationError = `PCB ${pcbIndex + 1}: ${purchaseDateError(pcb.purchase)}`;
			pcbsOpen = pcb.purchaseOpen = true;
			return;
		}

		const input: KeyboardInput = {
			brand: brand.trim(),
			name: name.trim(),
			size: size.trim() || undefined,
			layout: layout.trim() || undefined,
			design: hasDesign
				? {
						topCase: hasTopCase
							? {
									material: topCaseMaterial.trim() || undefined,
									color: topCaseColor.trim() || undefined
								}
							: undefined,
						bottomCase: hasBottomCase
							? {
									material: bottomCaseMaterial.trim() || undefined,
									color: bottomCaseColor.trim() || undefined
								}
							: undefined,
						weight: hasWeight
							? {
									material: weightMaterial.trim() || undefined,
									color: weightColor.trim() || undefined
								}
							: undefined
					}
				: undefined,
			purchase: purchaseInput(purchase),
			notes: notes.trim() || undefined,
			visibility
		};

		onSubmit(
			input,
			stagedImages.length > 0 ? stagedImages.map((staged) => staged.file) : undefined,
			{ plates, pcbs }
		);
	}
</script>

<FormShell
	heading={initial ? 'Edit keyboard' : 'Add keyboard'}
	submitLabel={initial ? 'Save changes' : 'Add keyboard'}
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
							alt="Selected keyboard"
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

		<SelectField label="Size" name="size" category="keyboard_size" bind:value={size} />

		<SelectField label="Layout" name="layout" options={availableLayouts} bind:value={layout} />
	</div>

	<details class="field-group" bind:open={designOpen}>
		<summary>
			Design
			<span class="field-group-hint">— {designSummary}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-3">
			<SelectField
				label="Top case material"
				name="topCaseMaterial"
				category="keyboard_case_material"
				bind:value={topCaseMaterial}
			/>
			<TextField label="Top case color" name="topCaseColor" bind:value={topCaseColor} />
			<div class="hidden sm:block"></div>

			<SelectField
				label="Bottom case material"
				name="bottomCaseMaterial"
				category="keyboard_case_material"
				bind:value={bottomCaseMaterial}
			/>
			<TextField label="Bottom case color" name="bottomCaseColor" bind:value={bottomCaseColor} />
			<div class="hidden sm:block"></div>

			<SelectField
				label="Weight material"
				name="weightMaterial"
				category="keyboard_weight_material"
				bind:value={weightMaterial}
			/>
			<TextField label="Weight color" name="weightColor" bind:value={weightColor} />
			<div class="hidden sm:block"></div>
		</div>
	</details>

	<details class="field-group" bind:open={platesOpen}>
		<summary>
			Plates
			<span class="field-group-hint">— {platesSummary}</span>
		</summary>
		<div class="field-group-body flex flex-col gap-4">
			{#each plates as plate, index (plate.key)}
				<fieldset
					class="relative flex flex-col gap-4 rounded-lg border p-4"
					style="border-color: var(--border)"
				>
					<legend class="field-label px-1">Plate {index + 1}</legend>
					<button
						type="button"
						class="btn-icon absolute top-2 right-2 h-7 w-7"
						aria-label="Remove plate {index + 1}"
						onclick={() => plates.splice(index, 1)}
					>
						<X class="h-4 w-4" />
					</button>
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
						<SelectField
							label="Material"
							name="plates[{index}].material"
							category="keyboard_plate_material"
							bind:value={plate.material}
							required
						/>
						<TextField label="Color" name="plates[{index}].color" bind:value={plate.color} />
						<label class="flex flex-col gap-1.5">
							<span class="field-label">Thickness (mm)</span>
							<input
								name="plates[{index}].thickness"
								type="number"
								class="field-input"
								min="0"
								step="0.1"
								bind:value={plate.thickness}
							/>
						</label>
					</div>
					<details class="field-group" bind:open={plate.purchaseOpen}>
						<summary>
							Purchase
							<span class="field-group-hint">
								— {purchaseSummary(plate.purchase) ?? 'Came with the keyboard'}
							</span>
						</summary>
						<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
							<PurchaseFields
								bind:purchase={plate.purchase}
								namePrefix="plates[{index}].purchase."
							/>
						</div>
					</details>
				</fieldset>
			{/each}
			<button type="button" class="btn self-start" onclick={() => plates.push(plateDraft())}>
				+ Add plate
			</button>
		</div>
	</details>

	<details class="field-group" bind:open={pcbsOpen}>
		<summary>
			PCBs
			<span class="field-group-hint">— {pcbsSummary}</span>
		</summary>
		<div class="field-group-body flex flex-col gap-4">
			{#each pcbs as pcb, index (pcb.key)}
				<fieldset
					class="relative flex flex-col gap-4 rounded-lg border p-4"
					style="border-color: var(--border)"
				>
					<legend class="field-label px-1">PCB {index + 1}</legend>
					<button
						type="button"
						class="btn-icon absolute top-2 right-2 h-7 w-7"
						aria-label="Remove PCB {index + 1}"
						onclick={() => pcbs.splice(index, 1)}
					>
						<X class="h-4 w-4" />
					</button>
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<label class="flex flex-col gap-1.5">
							<span class="field-label">Thickness (mm)</span>
							<input
								name="pcbs[{index}].thickness"
								type="number"
								class="field-input"
								min="0"
								step="0.1"
								bind:value={pcb.thickness}
							/>
						</label>
						<SelectField
							label="Firmware"
							name="pcbs[{index}].firmware"
							category="keyboard_pcb_firmware"
							bind:value={pcb.firmware}
						/>
						<SelectField
							label="Assembly"
							name="pcbs[{index}].assembly"
							category="keyboard_pcb_assembly_type"
							bind:value={pcb.assembly}
							required
						/>
						<SelectField
							label="Connectivity"
							name="pcbs[{index}].connectivity"
							category="keyboard_pcb_connectivity_type"
							bind:value={pcb.connectivity}
							required
						/>
					</div>
					<details class="field-group" bind:open={pcb.purchaseOpen}>
						<summary>
							Purchase
							<span class="field-group-hint">
								— {purchaseSummary(pcb.purchase) ?? 'Came with the keyboard'}
							</span>
						</summary>
						<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
							<PurchaseFields bind:purchase={pcb.purchase} namePrefix="pcbs[{index}].purchase." />
						</div>
					</details>
				</fieldset>
			{/each}
			<button type="button" class="btn self-start" onclick={() => pcbs.push(pcbDraft())}>
				+ Add PCB
			</button>
		</div>
	</details>

	<details class="field-group" bind:open={purchaseOpen}>
		<summary>
			Purchase
			<span class="field-group-hint">— {keyboardPurchaseSummary}</span>
		</summary>
		<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
			<PurchaseFields
				bind:purchase
				priceLabel="Base price"
				priceHint="Excludes plates and PCBs bought separately."
			/>
		</div>
	</details>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={notes}
		></textarea>
	</label>
</FormShell>
