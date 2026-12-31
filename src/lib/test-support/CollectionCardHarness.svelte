<script lang="ts">
	import type { SvelteSet } from 'svelte/reactivity';
	import CollectionCard from '#lib/components/CollectionCard.svelte';

	let {
		extra,
		...props
	}: {
		name: string;
		subtitle?: string;
		imageUrl: string | undefined;
		failedImages: SvelteSet<string>;
		onclick: () => void;
		extra?: string;
	} = $props();
</script>

<CollectionCard {...props}>
	{#snippet titleExtra()}
		{#if extra}<span>{extra}</span>{/if}
	{/snippet}
</CollectionCard>
