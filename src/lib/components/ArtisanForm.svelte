<script lang="ts">
	import ImageField from '#lib/components/ImageField.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { untrack } from 'svelte';
	import type { Artisan, ArtisanInput } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import PurchaseFields from '#lib/components/PurchaseFields.svelte';
	import KeycapSetSelect from '#lib/components/KeycapSetSelect.svelte';
	import { trackDirty } from '#lib/dirty.js';
	import {
		purchaseDateError,
		purchaseDraft,
		purchaseInput,
		purchaseSummary
	} from '#lib/purchases.js';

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

	let imageBusy = $state(false);
	let stagedImage = $state<File | null>(null);

	const changed = trackDirty(() => [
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

	export function isDirty(): boolean {
		return changed() || stagedImage != null;
	}

	let validationError = $state<string | null>(null);

	function handleSubmit() {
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

<FormShell
	heading={initial ? 'Edit artisan' : 'Add artisan'}
	submitLabel={initial ? 'Save changes' : 'Add artisan'}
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
		stagedAlt="Selected artisan"
		name="image"
		bind:staged={stagedImage}
		bind:busy={imageBusy}
		onUpload={onImageUpload}
		onRemove={onImageRemove}
	/>

	<fieldset class="flex flex-col items-start gap-1.5">
		<legend class="field-label mb-1.5">Visibility</legend>
		<VisibilityPicker bind:value={visibility} />
	</fieldset>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<TextField label="Maker" name="maker" bind:value={maker} required autofocus />

		<TextField label="Name" name="name" bind:value={name} required />

		<TextField label="Colorway" name="colorway" bind:value={colorway} class="sm:col-span-2" />
	</div>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
		<SelectField label="Size" name="size" category="keycap_size" bind:value={size} />

		<SelectField label="Profile" name="profile" category="keycap_profile" bind:value={profile} />

		<SelectField label="Row" name="row" category="keycap_row" bind:value={row} />

		<SelectField
			label="Material"
			name="material"
			category="artisan_material"
			bind:value={material}
		/>

		<KeycapSetSelect
			{userId}
			current={seed?.keycapSet}
			label="Keycap set"
			bind:value={keycapSetId}
			class="sm:col-span-2"
		/>
	</div>

	<details class="field-group" bind:open={purchaseOpen}>
		<summary>
			Purchase
			<span class="field-group-hint">— {artisanPurchaseSummary}</span>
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
