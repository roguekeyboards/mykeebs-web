<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import Modal from '#lib/components/Modal.svelte';
	import ImageViewer from '#lib/components/ImageViewer.svelte';
	import type { DetailLoader } from '#lib/detail-loader.svelte.js';
	import { stepIndex } from '#lib/step-index.js';

	let {
		detail,
		label,
		images,
		alt,
		children
	}: {
		detail: DetailLoader<T>;
		label: string;
		images: (item: T) => { url: string }[];
		alt: (item: T) => string;
		children: Snippet<[item: T, view: (index: number) => void]>;
	} = $props();

	let viewerOpen = $state(false);
	let viewerIndex = $state(0);
	const shown = $derived(detail.item === null ? [] : images(detail.item));
	const index = $derived(Math.min(viewerIndex, shown.length - 1));

	function view(at: number) {
		viewerIndex = at;
		viewerOpen = true;
	}

	function close() {
		detail.close();
		viewerOpen = false;
		viewerIndex = 0;
	}
</script>

<Modal open={detail.open} {label} onClose={close} obscured={viewerOpen}>
	{#if detail.loading}
		<p class="text-muted p-8 text-center text-lg" role="status">Loading&hellip;</p>
	{:else if detail.error}
		<p class="p-8 text-center text-lg" role="alert" style="color: var(--danger)">
			{detail.error}
		</p>
	{:else if detail.item !== null}
		{@render children(detail.item, view)}
	{/if}
</Modal>

{#if detail.item !== null && shown.length > 0}
	<ImageViewer
		open={viewerOpen}
		src={shown[index].url}
		alt={alt(detail.item)}
		{index}
		count={shown.length}
		onClose={() => (viewerOpen = false)}
		onPrev={shown.length > 1 ? () => (viewerIndex = stepIndex(index, -1, shown.length)) : undefined}
		onNext={shown.length > 1 ? () => (viewerIndex = stepIndex(index, 1, shown.length)) : undefined}
	/>
{/if}
