<script lang="ts">
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';

	let {
		busy = false,
		validationError = null,
		onSubmit,
		onCancel,
		onComboboxEnter
	}: {
		busy?: boolean;
		validationError?: string | null;
		onSubmit: () => void;
		onCancel: () => void;
		onComboboxEnter: (defaultPrevented: boolean) => void;
	} = $props();

	let brand = $state('');
	let finish = $state('');
</script>

<FormShell
	heading="Add thing"
	submitLabel="Add thing"
	saving={false}
	{busy}
	error={null}
	{validationError}
	{onSubmit}
	{onCancel}
>
	<TextField label="Brand" name="brand" bind:value={brand} required />
	<SelectField label="Finish" name="finish" options={['Matte', 'Gloss']} bind:value={finish} />
	<input
		name="search"
		role="combobox"
		aria-label="Search"
		aria-controls="none"
		aria-expanded="false"
		onkeydown={(event) => {
			if (event.key === 'Enter') queueMicrotask(() => onComboboxEnter(event.defaultPrevented));
		}}
	/>
</FormShell>
