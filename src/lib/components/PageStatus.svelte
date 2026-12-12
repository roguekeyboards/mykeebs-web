<script lang="ts">
	import type { Snippet } from 'svelte';

	let { error = false, children }: { error?: boolean; children?: Snippet } = $props();
</script>

{#if error}
	<p class="p-16 text-center text-lg" role="alert" style="color: var(--danger)">
		{@render children?.()}
	</p>
{:else}
	<p class="text-muted p-16 text-center font-mono text-sm tracking-wide" role="status">
		{#if children}{@render children()}{:else}Loading&hellip;{/if}
	</p>
{/if}
