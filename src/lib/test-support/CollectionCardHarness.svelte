<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import CollectionCard from '#lib/components/CollectionCard.svelte';

	let {
		extra,
		...props
	}: Omit<ComponentProps<typeof CollectionCard>, 'titleExtra'> & {
		extra?: string;
	} = $props();
</script>

<CollectionCard {...props}>
	{#snippet titleExtra()}
		{#if extra}<span>{extra}</span>{/if}
	{/snippet}
</CollectionCard>
