<script lang="ts">
	import { fieldInvalid, getFormContext } from '#lib/form-context.js';

	let {
		label,
		name,
		value = $bindable(),
		required = false,
		autofocus = false,
		placeholder,
		maxlength,
		class: className = ''
	}: {
		label: string;
		name: string;
		value: string;
		required?: boolean;
		autofocus?: boolean;
		placeholder?: string;
		maxlength?: number;
		class?: string;
	} = $props();

	const form = getFormContext();
	const invalid = $derived(fieldInvalid(form, required, value));
</script>

<label class="flex flex-col gap-1.5 {className}">
	<span class="field-label">
		{label}{#if required}
			<span aria-hidden="true" style="color: var(--danger)">*</span>{/if}
	</span>
	<input
		{name}
		type="text"
		class="field-input"
		bind:value
		{placeholder}
		{maxlength}
		aria-required={required || undefined}
		aria-invalid={required ? invalid : undefined}
		aria-describedby={invalid ? form?.validationId : undefined}
		autocomplete="off"
		data-autofocus={autofocus || undefined}
	/>
</label>
