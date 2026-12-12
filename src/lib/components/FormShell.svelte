<script lang="ts">
	import type { Snippet } from 'svelte';
	import { setFormContext } from '#lib/form-context.js';

	const uid = $props.id();

	let {
		heading,
		submitLabel,
		saving,
		busy = false,
		error,
		validationError,
		validationId = `validation-${uid}`,
		onSubmit,
		onCancel,
		children
	}: {
		heading: string;
		submitLabel: string;
		saving: boolean;
		busy?: boolean;
		error: string | null;
		validationError: string | null;
		validationId?: string;
		onSubmit: () => void;
		onCancel: () => void;
		children: Snippet;
	} = $props();

	setFormContext({
		get validationError() {
			return validationError;
		},
		get validationId() {
			return validationId;
		}
	});

	function guardEnterSubmit(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		const target = event.target as HTMLElement;
		if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return;
		if (target.getAttribute('role') === 'combobox') return;
		event.preventDefault();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<form
	class="flex flex-col gap-5"
	onsubmit={(event) => {
		event.preventDefault();
		onSubmit();
	}}
	onkeydown={guardEnterSubmit}
>
	<h2 class="heading-lg text-2xl">{heading}</h2>

	{@render children()}

	{#if validationError}
		<p id={validationId} class="text-sm" role="alert" style="color: var(--danger)">
			{validationError}
		</p>
	{/if}
	{#if error}
		<p class="text-sm" role="alert" style="color: var(--danger)">{error}</p>
	{/if}

	<div class="mt-2 flex gap-2">
		<button type="submit" class="btn btn-accent" disabled={saving || busy}>
			{saving ? 'Saving…' : submitLabel}
		</button>
		<button type="button" class="btn" disabled={saving} onclick={onCancel}>Cancel</button>
	</div>
</form>
