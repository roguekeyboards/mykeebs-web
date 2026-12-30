<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		kind = 'loading',
		compact = false,
		children
	}: { kind?: 'loading' | 'empty' | 'error'; compact?: boolean; children?: Snippet } = $props();

	const styles = {
		loading: 'text-muted font-mono text-sm tracking-wide',
		empty: 'text-muted text-lg',
		error: 'text-lg'
	};
</script>

<p
	class="text-center {compact ? 'p-8' : 'p-16'} {styles[kind]}"
	role={kind === 'error' ? 'alert' : 'status'}
	style:color={kind === 'error' ? 'var(--danger)' : undefined}
>
	{#if children}{@render children()}{:else}Loading&hellip;{/if}
</p>
