<script lang="ts">
	import { Wrench } from '@lucide/svelte';

	let { summary }: { summary?: string } = $props();

	const label = $derived(summary ? `Modded: ${summary}` : 'Modded');
</script>

<span class="text-muted inline-flex shrink-0 align-middle" title={label}>
	<Wrench class="h-3.5 w-3.5" aria-hidden="true" />
	<span class="sr-only">{label}</span>
</span>
