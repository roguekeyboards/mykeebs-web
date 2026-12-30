<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import Modal from '#lib/components/Modal.svelte';
	import PageStatus from '#lib/components/PageStatus.svelte';
	import GalleryViewer from '#lib/components/GalleryViewer.svelte';
	import type { DetailLoader } from '#lib/detail-loader.svelte.js';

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
		<PageStatus compact />
	{:else if detail.error}
		<PageStatus kind="error" compact>{detail.error}</PageStatus>
	{:else if detail.item !== null}
		{@render children(detail.item, view)}
	{/if}
</Modal>

{#if detail.item !== null}
	<GalleryViewer
		open={viewerOpen}
		images={shown}
		alt={alt(detail.item)}
		bind:index={viewerIndex}
		onClose={() => (viewerOpen = false)}
	/>
{/if}
