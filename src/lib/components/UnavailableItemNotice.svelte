<script lang="ts">
	import { auth } from '#lib/auth/auth.svelte.js';
	import PageNotice from '#lib/components/PageNotice.svelte';

	let {
		noun,
		onDismiss,
		class: className
	}: { noun: string; onDismiss: () => void; class?: string } = $props();
</script>

<PageNotice {onDismiss} class={className}>
	That {noun} isn't available.
	{#if auth.status === 'signed-out'}
		You may need to sign in, or it may be private or deleted.
	{:else}
		It may be private, or it may have been deleted.
	{/if}
</PageNotice>
