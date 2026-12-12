<script lang="ts">
	import TextField from '#lib/components/TextField.svelte';
	import FormShell from '#lib/components/FormShell.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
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

	const initialImageUrl = $derived(shownUrl(initial?.image));

	const seed = untrack(() => initial);

	let name = $state(seed?.name ?? '');
	let purchase = $state(purchaseDraft(seed?.purchase));
	let primary = $state(untrack(() => isPrimary));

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
				alt="Selected kit"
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
