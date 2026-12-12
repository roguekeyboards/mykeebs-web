<script lang="ts">
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import { stepIndex } from '#lib/step-index.js';

	let {
		open,
		images,
		alt,
		index = $bindable(0),
		onClose
	}: {
		open: boolean;
		images: { url: string }[];
		alt: string;
		index?: number;
		onClose: () => void;
	} = $props();

	const shown = $derived(Math.min(index, images.length - 1));
	const step = (delta: 1 | -1) => () => (index = stepIndex(shown, delta, images.length));
</script>

{#if images.length > 0}
	<ImageViewer
		{open}
		src={images[shown].url}
		{alt}
		index={shown}
		count={images.length}
		{onClose}
		onPrev={images.length > 1 ? step(-1) : undefined}
		onNext={images.length > 1 ? step(1) : undefined}
	/>
{/if}
