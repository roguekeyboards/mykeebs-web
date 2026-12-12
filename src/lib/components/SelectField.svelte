<script lang="ts" generics="T extends string = string">
	import { untrack } from 'svelte';
	import { fieldInvalid, getFormContext } from '#lib/form-context.js';
	import { lookupList, optionsWith } from '#lib/lookups.svelte.js';

	let {
		label,
		name,
		value = $bindable(),
		options,
		category,
		optionLabel = (option: T) => option,
		placeholder = '—',
		placeholderDisabled = false,
		required = false,
		class: className = ''
	}: {
		label: string;
		name: string;
		value: string;
		options?: readonly T[];
		category?: string;
		optionLabel?: (option: T) => string;
		placeholder?: string;
		placeholderDisabled?: boolean;
		required?: boolean;
		class?: string;
	} = $props();

	const id = $props.id();
	const form = getFormContext();
	const loaded = untrack(() => (category ? lookupList(category) : undefined));
	const invalid = $derived(fieldInvalid(form, required, value));
</script>

<div class="flex flex-col gap-1.5 {className}">
	<label class="field-label" for={id}>
		{label}{#if required}
			<span aria-hidden="true" style="color: var(--danger)">*</span>{/if}
	</label>
	<select
		{id}
		{name}
		class="field-select w-full"
		bind:value
		aria-required={required || undefined}
		aria-invalid={required ? invalid : undefined}
		aria-describedby={invalid ? form?.validationId : undefined}
	>
		<option value="" disabled={placeholderDisabled}>{placeholder}</option>
		{#each optionsWith(options ?? loaded?.values ?? [], value) as option (option)}
			<option value={option}>{optionLabel(option as T)}</option>
		{/each}
	</select>
</div>
