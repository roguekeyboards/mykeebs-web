<script lang="ts">
	import { untrack } from 'svelte';
	import GalleryViewer from '#lib/components/GalleryViewer.svelte';

	let { urls, start = 0 }: { urls: string[]; start?: number } = $props();

	let images = $state(untrack(() => urls.map((url) => ({ url }))));
	let index = $state(untrack(() => start));
</script>

<button type="button" onclick={() => (images = images.slice(0, -1))}>Drop last photo</button>
<p data-testid="index">{index}</p>
<GalleryViewer open={true} {images} alt="Gallery" bind:index onClose={() => {}} />
