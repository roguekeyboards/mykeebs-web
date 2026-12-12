<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	let {
		open = $bindable(false),
		label = '',
		closeLabel = 'Done',
		trigger,
		children
	}: {
		open?: boolean;
		label?: string;
		closeLabel?: string | null;
		trigger?: Snippet<[{ attach: Attachment<HTMLButtonElement>; onclick: () => void }]>;
		children: Snippet<[close: () => void]>;
	} = $props();

	let button: HTMLButtonElement | null = null;
	let refocus = false;

	// Closing unmounts the focused control, dropping focus to <body>, so the
	// trigger takes it back when it remounts.
	const attach: Attachment<HTMLButtonElement> = (node) => {
		button = node;
		if (refocus) {
			node.focus();
			refocus = false;
		}
		return () => {
			if (button === node) button = null;
		};
	};

	const show = () => (open = true);

	export function close() {
		open = false;
		refocus = true;
	}

	export function focus() {
		if (button) button.focus();
		else refocus = true;
	}
</script>

{#if open}
	{@render children(close)}
	{#if closeLabel}
		<button type="button" class="btn self-start" onclick={close}>{closeLabel}</button>
	{/if}
{:else if trigger}
	{@render trigger({ attach, onclick: show })}
{:else}
	<button type="button" class="btn self-start" {@attach attach} onclick={show}>{label}</button>
{/if}
