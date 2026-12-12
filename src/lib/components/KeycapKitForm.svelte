<script lang="ts">
	import ImageField from '#lib/components/ImageField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import { untrack } from 'svelte';
	import type { KeycapKit, KeycapKitInput } from '@roguekeyboards/mykeebs-api-client';
	import { trackDirty } from '#lib/dirty.js';
	import { purchaseDateError, purchaseDraft, purchaseInput } from '#lib/purchases.js';
	import PurchaseFields from '#lib/components/PurchaseFields.svelte';

	let {
		initial,
		isPrimary = false,
		saving,
		error,
		onSubmit,
		onCancel,
		onImageUpload,
		onImageRemove
	}: {
		initial?: KeycapKit;
		isPrimary?: boolean;
		saving: boolean;
		error: string | null;
		onSubmit: (input: KeycapKitInput, stagedImage?: File) => void;
		onCancel: () => void;
		onImageUpload?: (file: File) => Promise<void>;
		onImageRemove?: () => Promise<void>;
	} = $props();

	const seed = untrack(() => initial);

	let name = $state(seed?.name ?? '');
	let purchase = $state(purchaseDraft(seed?.purchase));
	let primary = $state(untrack(() => isPrimary));

	let imageBusy = $state(false);
	let stagedImage = $state<File | null>(null);

	const changed = trackDirty(() => [name, purchaseInput(purchase), primary]);

	export function isDirty(): boolean {
		return changed() || stagedImage != null;
	}

	let validationError = $state<string | null>(null);

	function handleSubmit() {
		validationError = null;

		if (!name.trim()) {
			validationError = 'Name is required.';
			return;
		}

		const dateError = purchaseDateError(purchase);
		if (dateError) {
			validationError = dateError;
			return;
		}

		const input: KeycapKitInput = {
			name: name.trim(),
			purchase: purchaseInput(purchase),
			// Omitted rather than sent as false, so saving an untouched kit never
			// clears another kit's primary designation.
			primary: primary || (isPrimary ? false : undefined)
		};

		onSubmit(input, stagedImage ?? undefined);
	}
</script>

<FormShell
	heading={initial ? 'Edit kit' : 'Add kit'}
	submitLabel={initial ? 'Save changes' : 'Add kit'}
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
		stagedAlt="Selected kit"
		bind:staged={stagedImage}
		bind:busy={imageBusy}
		onUpload={onImageUpload}
		onRemove={onImageRemove}
	/>

	<TextField
		label="Name"
		name="name"
		bind:value={name}
		placeholder="e.g. Base, Extension, Accents"
		required
		autofocus
	/>

	<label class="flex items-center gap-2 text-sm">
		<input name="primary" type="checkbox" class="field-checkbox" bind:checked={primary} />
		Primary kit for this set
	</label>

	<div class="field-group-body grid grid-cols-1 gap-4 sm:grid-cols-2">
		<PurchaseFields bind:purchase />
	</div>
</FormShell>
