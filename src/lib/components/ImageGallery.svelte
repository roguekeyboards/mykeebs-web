<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { GalleryImage } from '@roguekeyboards/mykeebs-api-client';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { shownUrl, viewableImages } from '#lib/image-moderation.js';

	let {
		images,
		alt,
		onImageClick,
		onImageError
	}: {
		images: GalleryImage[] | undefined;
		alt: string;
		onImageClick: (index: number) => void;
		onImageError?: () => void;
	} = $props();

	const failedUrls = new SvelteSet<string>();
	const viewable = $derived(viewableImages(images));
</script>

{#if images && images.length > 0}
	<div class="mt-6">
		<h3 class="section-label">Images</h3>
		<div class="flex flex-wrap gap-3">
			{#each images as image (image.imageId)}
				{@const url = shownUrl(image)}
				{#if url === undefined}
					<ImagePlaceholder {image} class="h-20 w-20 shrink-0" />
				{:else if !failedUrls.has(url)}
					<button
						type="button"
						class="kc-thumb h-20 w-20 shrink-0 overflow-hidden"
						aria-label="View full size image"
						onclick={() => onImageClick(viewable.findIndex((v) => v.imageId === image.imageId))}
					>
						<img
							src={url}
							{alt}
							class="h-full w-full object-contain"
							loading="lazy"
							decoding="async"
							onerror={() => {
								failedUrls.add(url);
								onImageError?.();
							}}
						/>
					</button>
				{/if}
			{/each}
		</div>
	</div>
{/if}
