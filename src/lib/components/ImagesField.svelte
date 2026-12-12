<script lang="ts">
	import { tick } from 'svelte';
	import { X } from '@lucide/svelte';
	import type { GalleryImage } from '@roguekeyboards/mykeebs-api-client';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { limitNotice, MAX_IMAGES, takeWithinLimit } from '#lib/image-limit.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';

	let {
		existing,
		alt,
		stagedAlt,
		staged = $bindable([]),
		busy = $bindable(false),
		onUpload,
		onRemove
	}: {
		existing: GalleryImage[] | undefined;
		alt: string;
		stagedAlt: string;
		staged?: File[];
		busy?: boolean;
		onUpload?: (file: File) => Promise<void>;
		onRemove?: (imageId: string) => Promise<void>;
	} = $props();

	let error = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let addButton = $state<HTMLButtonElement | null>(null);

	type StagedImage = { file: File; preview: string };
	let stagedImages = $state<StagedImage[]>([]);
	const count = $derived(existing ? existing.length : stagedImages.length);
	const atLimit = $derived(count >= MAX_IMAGES);

	$effect(() => {
		return () => {
			for (const image of stagedImages) URL.revokeObjectURL(image.preview);
		};
	});

	function setStaged(images: StagedImage[]) {
		stagedImages = images;
		staged = images.map((image) => image.file);
	}

	function onPick(event: Event) {
		const picked = Array.from((event.target as HTMLInputElement).files ?? []);
		if (picked.length === 0) return;
		const { accepted: files, skipped } = takeWithinLimit(picked, count);
		const notice = skipped > 0 ? limitNotice(skipped) : null;

		if (!existing) {
			setStaged([
				...stagedImages,
				...files.map((file) => ({ file, preview: URL.createObjectURL(file) }))
			]);
			error = notice;
			if (fileInput) fileInput.value = '';
			return;
		}

		upload(files, notice);
	}

	async function upload(files: File[], notice: string | null) {
		if (!onUpload) return;
		error = null;
		busy = true;
		try {
			const failure = await uploadEach(files, onUpload);
			error = [notice, failure && pickedUploadMessage(failure)].filter(Boolean).join(' ') || null;
		} finally {
			busy = false;
			if (fileInput) fileInput.value = '';
		}
	}

	// The focused remove button is gone once the list re-renders.
	function removeStaged(index: number) {
		const removed = stagedImages[index];
		setStaged(stagedImages.filter((_, i) => i !== index));
		if (removed) URL.revokeObjectURL(removed.preview);
		addButton?.focus();
	}

	async function remove(imageId: string) {
		if (!onRemove) return;
		error = null;
		busy = true;
		try {
			await onRemove(imageId);
			busy = false;
			await tick();
			addButton?.focus();
		} catch {
			error = 'Could not remove the image.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="flex flex-col gap-2">
	<span class="field-label">Images</span>
	<div class="flex flex-wrap gap-3">
		{#if existing}
			{#each existing as image, index (image.imageId)}
				{@const url = shownUrl(image)}
				<div class="relative">
					{#if url === undefined}
						<ImagePlaceholder {image} class="h-20 w-20" />
					{:else}
						<img
							src={url}
							{alt}
							class="kc-thumb h-20 w-20 object-contain"
							loading="lazy"
							decoding="async"
						/>
					{/if}
					<button
						type="button"
						class="btn-icon absolute -top-2 -right-2 h-6 w-6 text-xs"
						disabled={busy}
						aria-label="Remove image {index + 1} of {existing.length}"
						onclick={() => remove(image.imageId)}
					>
						<X class="h-3.5 w-3.5" />
					</button>
				</div>
			{/each}
		{:else}
			{#each stagedImages as image, index (image.preview)}
				<div class="relative">
					<img
						src={image.preview}
						alt={stagedAlt}
						class="kc-thumb h-20 w-20 object-contain"
						decoding="async"
					/>
					<button
						type="button"
						class="btn-icon absolute -top-2 -right-2 h-6 w-6 text-xs"
						aria-label="Remove image {index + 1} of {stagedImages.length}"
						onclick={() => removeStaged(index)}
					>
						<X class="h-3.5 w-3.5" />
					</button>
				</div>
			{/each}
		{/if}
		<button
			bind:this={addButton}
			type="button"
			class="btn"
			disabled={busy || atLimit}
			onclick={() => fileInput?.click()}
		>
			{busy ? 'Working…' : '+ Add photo'}
		</button>
	</div>
	{#if atLimit}
		<span class="text-faint text-xs">Up to {MAX_IMAGES} photos. Remove one to add another.</span>
	{/if}
	{#if error}
		<span class="text-xs" role="alert" style="color: var(--danger)">{error}</span>
	{/if}
	<input
		name="images"
		bind:this={fileInput}
		type="file"
		accept="image/*"
		multiple
		class="hidden"
		onchange={onPick}
	/>
</div>
