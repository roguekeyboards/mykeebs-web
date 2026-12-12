<script lang="ts">
	import FormShell from '#lib/components/FormShell.svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import TextField from '#lib/components/TextField.svelte';
	import { untrack } from 'svelte';
	import type { KeycapSet, KeycapSetInput } from '@roguekeyboards/mykeebs-api-client';
	import { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import VisibilityPicker from '#lib/components/VisibilityPicker.svelte';
	import { trackDirty } from '#lib/dirty.js';

	let {
		initial,
		saving,
		error,
		onSubmit,
		onCancel
	}: {
		initial?: KeycapSet;
		saving: boolean;
		error: string | null;
		onSubmit: (input: KeycapSetInput) => void;
		onCancel: () => void;
	} = $props();

	const seed = untrack(() => initial);

	let brand = $state(seed?.brand ?? '');
	let name = $state(seed?.name ?? '');
	let profile = $state(seed?.profile ?? '');
	let material = $state(seed?.material ?? '');
	let legendMethod = $state(seed?.legendMethod ?? '');
	let notes = $state(seed?.notes ?? '');
	let visibility = $state<Visibility>(seed?.visibility ?? Visibility.Private);

	export const isDirty = trackDirty(() => [
		brand,
		name,
		profile,
		material,
		legendMethod,
		notes,
		visibility
	]);

	let validationError = $state<string | null>(null);

	function handleSubmit() {
		validationError = null;

		if (!brand.trim() || !name.trim()) {
			validationError = 'Brand and name are required.';
			return;
		}

		const input: KeycapSetInput = {
			brand: brand.trim(),
			name: name.trim(),
			profile: profile.trim() || undefined,
			material: material.trim() || undefined,
			legendMethod: legendMethod.trim() || undefined,
			notes: notes.trim() || undefined,
			visibility
		};

		onSubmit(input);
	}
</script>

<FormShell
	heading={initial ? 'Edit keycap set' : 'Add keycap set'}
	submitLabel={initial ? 'Save changes' : 'Add keycap set'}
	{saving}
	{error}
	{validationError}
	onSubmit={handleSubmit}
	{onCancel}
>
	<fieldset class="flex flex-col items-start gap-1.5">
		<legend class="field-label mb-1.5">Visibility</legend>
		<VisibilityPicker bind:value={visibility} />
	</fieldset>

	<div class="grid grid-cols-1 gap-4 sm:grid-cols-6">
		<TextField
			label="Brand"
			name="brand"
			bind:value={brand}
			required
			autofocus
			class="sm:col-span-3"
		/>

		<TextField label="Name" name="name" bind:value={name} required class="sm:col-span-3" />

		<SelectField
			label="Profile"
			name="profile"
			category="keycap_profile"
			bind:value={profile}
			class="sm:col-span-2"
		/>

		<SelectField
			label="Material"
			name="material"
			category="keycap_material"
			bind:value={material}
			class="sm:col-span-2"
		/>

		<SelectField
			label="Legends"
			name="legendMethod"
			category="keycap_legend_method"
			bind:value={legendMethod}
			class="sm:col-span-2"
		/>
	</div>

	<label class="flex flex-col gap-1.5">
		<span class="field-label">Notes</span>
		<textarea name="notes" class="field-input" rows="5" maxlength="1000" bind:value={notes}
		></textarea>
	</label>
</FormShell>
