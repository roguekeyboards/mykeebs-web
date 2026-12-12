<script lang="ts">
	import type { Component } from 'svelte';
	import { ArrowLeft, ArrowRight, Share2 } from '@lucide/svelte';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import Modal from '#lib/components/Modal.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';

	let {
		details: Details,
		detailsProps,
		kitArrows = false
	}: {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		details: Component<any>;
		detailsProps: Record<string, unknown>;
		kitArrows?: boolean;
	} = $props();
</script>

<Modal open onClose={() => {}} label="Details">
	{#snippet headerExtra()}
		{#if kitArrows}
			<button type="button" class="btn-icon" aria-label="Previous kit"><ArrowLeft /></button>
			<button type="button" class="btn-icon" aria-label="Next kit"><ArrowRight /></button>
		{:else}
			<VisibilityBadge visibility={Visibility.Public} />
			<button type="button" class="btn-icon" aria-label="Share"><Share2 /></button>
		{/if}
	{/snippet}
	<Details {...detailsProps} />
</Modal>
