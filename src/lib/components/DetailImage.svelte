<script lang="ts">
	import type { Image } from '@roguekeyboards/mykeebs-api-client';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';
	import { shownUrl } from '#lib/image-moderation.js';

	let {
		image,
		alt,
		onImageClick,
		onImageError
	}: {
		image: Image | undefined;
		alt: string;
		onImageClick: () => void;
		onImageError?: () => void;
	} = $props();

	let failedUrl = $state<string | null>(null);
	const url = $derived(shownUrl(image));
</script>

{#if url && url !== failedUrl}
	<button
		type="button"
		class="shrink-0 cursor-zoom-in"
		aria-label="View full size image"
		onclick={onImageClick}
	>
		<img
			src={url}
			{alt}
			class="kc-thumb h-24 w-24 object-contain"
			decoding="async"
			onerror={() => {
				failedUrl = url;
				onImageError?.();
			}}
		/>
	</button>
{:else if image && !url}
	<ImagePlaceholder {image} class="h-24 w-24 shrink-0" />
{/if}
