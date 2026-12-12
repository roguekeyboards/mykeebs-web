<script lang="ts">
	import { tick } from 'svelte';
	import type { Image } from '@roguekeyboards/mykeebs-api-client';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';

	let {
		editing,
		image,
		alt,
		stagedAlt,
		name = 'images',
		staged = $bindable(null),
		busy = $bindable(false),
		onUpload,
		onRemove
	}: {
		editing: boolean;
		image: Image | undefined;
		alt: string;
		stagedAlt: string;
		name?: string;
		staged?: File | null;
		busy?: boolean;
		onUpload?: (file: File) => Promise<void>;
		onRemove?: () => Promise<void>;
	} = $props();

	const url = $derived(shownUrl(image));
	let error = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let pickButton = $state<HTMLButtonElement | null>(null);
	let preview = $state<string | null>(null);

	$effect(() => {
		return () => {
			if (preview) URL.revokeObjectURL(preview);
		};
	});

	function onPick(event: Event) {
		const file = (event.target as HTMLInputElement).files?.[0];
		if (!file) return;

		if (!editing) {
			if (preview) URL.revokeObjectURL(preview);
			staged = file;
			preview = URL.createObjectURL(file);
			if (fileInput) fileInput.value = '';
			return;
		}

		upload(file);
	}

	async function upload(file: File) {
		if (!onUpload) return;
		error = null;
		busy = true;
		try {
			const failure = await uploadEach([file], onUpload);
			if (failure) error = pickedUploadMessage(failure);
		} finally {
			busy = false;
			if (fileInput) fileInput.value = '';
		}
	}

	// The focused Remove button is gone once the row re-renders.
	function clearStaged() {
		if (preview) URL.revokeObjectURL(preview);
		staged = null;
		preview = null;
		pickButton?.focus();
	}

	async function remove() {
		if (!onRemove) return;
		error = null;
		busy = true;
		try {
			await onRemove();
			busy = false;
			await tick();
			pickButton?.focus();
		} catch {
			error = 'Could not remove the image.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="flex items-center gap-4">
	{#if editing && url}
		<img src={url} {alt} class="kc-thumb h-20 w-20 shrink-0 object-contain" decoding="async" />
	{:else if editing && image}
		<ImagePlaceholder {image} class="h-20 w-20 shrink-0" />
	{:else if preview}
		<img
			src={preview}
			alt={stagedAlt}
			class="kc-thumb h-20 w-20 shrink-0 object-contain"
			decoding="async"
		/>
	{/if}
	<div class="flex flex-col gap-2">
		<div class="flex gap-2">
			<button
				bind:this={pickButton}
				type="button"
				class="btn"
				disabled={busy}
				onclick={() => fileInput?.click()}
			>
				{busy ? 'Working…' : image || staged ? 'Change photo' : 'Add photo'}
			</button>
			{#if editing && image}
				<button type="button" class="btn" disabled={busy} onclick={remove}>Remove</button>
			{:else if staged}
				<button type="button" class="btn" onclick={clearStaged}>Remove</button>
			{/if}
		</div>
		{#if error}
			<span class="text-xs" role="alert" style="color: var(--danger)">{error}</span>
		{/if}
	</div>
	<input
		{name}
		bind:this={fileInput}
		type="file"
		accept="image/*"
		class="hidden"
		onchange={onPick}
	/>
</div>
