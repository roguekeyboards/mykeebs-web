<script lang="ts">
	import { tick } from 'svelte';
	import { ChevronLeft, ChevronRight, X } from '@lucide/svelte';
	import type { GalleryImage } from '@roguekeyboards/mykeebs-api-client';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { inOrder, moveItem } from '#lib/image-order.js';
	import { limitNotice, MAX_IMAGES, takeWithinLimit } from '#lib/image-limit.js';
	import { pickedUploadMessage, uploadEach } from '#lib/upload.js';

	let {
		existing,
		alt,
		stagedAlt,
		staged = $bindable([]),
		order = $bindable(null),
		busy = $bindable(false),
		onUpload,
		onRemove
	}: {
		existing: GalleryImage[] | undefined;
		alt: string;
		stagedAlt: string;
		staged?: File[];
		order?: string[] | null;
		busy?: boolean;
		onUpload?: (file: File) => Promise<void>;
		onRemove?: (imageId: string) => Promise<void>;
	} = $props();

	let error = $state<string | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let addButton = $state<HTMLButtonElement | null>(null);
	let tiles = $state<HTMLDivElement | null>(null);
	let announcement = $state('');

	type StagedImage = { file: File; preview: string };
	let stagedImages = $state<StagedImage[]>([]);
	const images = $derived(existing && inOrder(existing, order));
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

	// Re-rendering can drop focus from the moved photo, and its button is disabled at either end.
	async function move(index: number, delta: 1 | -1) {
		const to = index + delta;
		if (images) {
			order = moveItem(images, index, to).map((image) => image.imageId);
		} else {
			setStaged(moveItem(stagedImages, index, to));
		}
		announcement = `Image ${index + 1} moved to position ${to + 1} of ${count}`;
		await tick();
		const [earlier, later] =
			tiles?.children[to]?.querySelectorAll<HTMLButtonElement>('[data-move]') ?? [];
		const [used, other] = delta === -1 ? [earlier, later] : [later, earlier];
		(used?.disabled ? other : used)?.focus();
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

{#snippet moveButtons(index: number)}
	{#if count > 1}
		<div class="mt-1 flex justify-between">
			<button
				type="button"
				class="btn-icon"
				data-move
				disabled={index === 0}
				aria-label="Move image {index + 1} of {count} earlier"
				onclick={() => move(index, -1)}
			>
				<ChevronLeft class="h-4 w-4" />
			</button>
			<button
				type="button"
				class="btn-icon"
				data-move
				disabled={index === count - 1}
				aria-label="Move image {index + 1} of {count} later"
				onclick={() => move(index, 1)}
			>
				<ChevronRight class="h-4 w-4" />
			</button>
		</div>
	{/if}
{/snippet}

<div class="flex flex-col gap-2">
	<span class="field-label">Images</span>
	<div bind:this={tiles} class="flex flex-wrap items-start gap-3">
		{#if images}
			{#each images as image, index (image.imageId)}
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
						aria-label="Remove image {index + 1} of {images.length}"
						onclick={() => remove(image.imageId)}
					>
						<X class="h-3.5 w-3.5" />
					</button>
					{@render moveButtons(index)}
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
					{@render moveButtons(index)}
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
	<span class="sr-only" role="status">{announcement}</span>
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
