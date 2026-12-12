<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { DeleteFailure } from '#lib/delete-blocked.js';
	import DeleteBlocked from '#lib/components/DeleteBlocked.svelte';

	let {
		question,
		onEdit,
		onDelete,
		editLabel = 'Edit',
		deleteLabel = 'Delete',
		children
	}: {
		question: string;
		onEdit: () => void;
		onDelete: () => Promise<DeleteFailure | undefined>;
		editLabel?: string;
		deleteLabel?: string;
		children?: Snippet;
	} = $props();

	let confirming = $state(false);
	let deleting = $state(false);
	let error = $state<string | null>(null);
	let blockingBuilds = $state<string[] | null>(null);

	async function confirmDelete() {
		deleting = true;
		error = null;
		try {
			const failure = await onDelete();
			if (failure && 'blockingBuilds' in failure) blockingBuilds = failure.blockingBuilds;
			else if (failure) error = failure.error;
		} finally {
			deleting = false;
		}
	}
</script>

<div
	class="mt-6 flex flex-wrap items-center gap-2 border-t pt-4"
	style="border-color: var(--border)"
>
	<button type="button" class="btn" onclick={onEdit}>{editLabel}</button>
	{@render children?.()}
	{#if blockingBuilds}
		<DeleteBlocked builds={blockingBuilds} onCancel={() => (blockingBuilds = null)} />
	{:else if confirming}
		<span class="text-sm">{question}</span>
		<button
			type="button"
			class="btn"
			style="color: var(--danger)"
			disabled={deleting}
			onclick={confirmDelete}
		>
			{deleting ? 'Deleting…' : 'Confirm delete'}
		</button>
		<button type="button" class="btn" disabled={deleting} onclick={() => (confirming = false)}>
			Cancel
		</button>
	{:else}
		<button
			type="button"
			class="btn"
			style="color: var(--danger)"
			onclick={() => (confirming = true)}
		>
			{deleteLabel}
		</button>
	{/if}
</div>
{#if error}
	<p class="mt-2 text-sm" role="alert" style="color: var(--danger)">{error}</p>
{/if}
