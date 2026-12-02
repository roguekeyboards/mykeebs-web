<script lang="ts">
	import { lookupsApi } from '#lib/api/client.js';
	import type { ModsDraft } from '#lib/switch-mods.js';

	let { draft = $bindable() }: { draft: ModsDraft } = $props();
	const uid = $props.id();

	type LookupKey =
		'filmBrand' | 'filmMaterial' | 'stemMaterial' | 'stemLube' | 'springMaterial' | 'springLube';

	let filmBrands = $state<string[]>([]);
	let filmMaterials = $state<string[]>([]);
	let stemMaterials = $state<string[]>([]);
	let springMaterials = $state<string[]>([]);
	let lubes = $state<string[]>([]);

	function optionsWith(loaded: string[], current: string): string[] {
		return current && !loaded.includes(current) ? [current, ...loaded] : loaded;
	}

	$effect(() => {
		Promise.all(
			[
				'switch_film_brand',
				'switch_film_material',
				'switch_material',
				'switch_spring_material',
				'switch_lube'
			].map((category) => lookupsApi.getLookup({ category }))
		)
			.then(([filmBrand, filmMaterial, stemMaterial, springMaterial, lube]) => {
				filmBrands = filmBrand.values;
				filmMaterials = filmMaterial.values;
				stemMaterials = stemMaterial.values;
				springMaterials = springMaterial.values;
				lubes = lube.values;
			})
			.catch(() => {});
	});
</script>

{#snippet select(label: string, options: string[], key: LookupKey)}
	{@const value = draft[key]}
	<div class="flex flex-col gap-1.5">
		<label class="field-label" for="{uid}-{key}">{label}</label>
		<select
			id="{uid}-{key}"
			class="field-select w-full"
			{value}
			onchange={(event) => (draft[key] = event.currentTarget.value)}
		>
			<option value="">—</option>
			{#each optionsWith(options, value) as option (option)}
				<option value={option}>{option}</option>
			{/each}
		</select>
	</div>
{/snippet}

<div class="flex flex-col gap-4">
	<fieldset class="flex flex-col gap-3">
		<legend class="field-label mb-1.5">Film</legend>
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{@render select('Film brand', filmBrands, 'filmBrand')}
			{@render select('Film material', filmMaterials, 'filmMaterial')}
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Film thickness (mm)</span>
				<input
					type="number"
					class="field-input"
					min="0"
					step="0.001"
					name="filmThickness"
					bind:value={draft.filmThickness}
				/>
			</label>
		</div>
	</fieldset>

	<fieldset class="flex flex-col gap-3">
		<legend class="field-label mb-1.5">Stem</legend>
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Stem name</span>
				<input
					type="text"
					class="field-input"
					placeholder="Stock"
					autocomplete="off"
					name="stemName"
					bind:value={draft.stemName}
				/>
			</label>
			{@render select('Stem material', stemMaterials, 'stemMaterial')}
			{@render select('Stem lube', lubes, 'stemLube')}
		</div>
	</fieldset>

	<fieldset class="flex flex-col gap-3">
		<legend class="field-label mb-1.5">Spring</legend>
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Spring name</span>
				<input
					type="text"
					class="field-input"
					placeholder="Stock"
					autocomplete="off"
					name="springName"
					bind:value={draft.springName}
				/>
			</label>
			{@render select('Spring material', springMaterials, 'springMaterial')}
			{@render select('Spring lube', lubes, 'springLube')}
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Spring actuation (g)</span>
				<input
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					name="springActuation"
					bind:value={draft.springActuation}
				/>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Spring bottom-out (g)</span>
				<input
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					name="springBottomOut"
					bind:value={draft.springBottomOut}
				/>
			</label>
			<label class="flex flex-col gap-1.5">
				<span class="field-label">Spring length (mm)</span>
				<input
					type="number"
					class="field-input"
					min="0"
					step="0.1"
					name="springLength"
					bind:value={draft.springLength}
				/>
			</label>
		</div>
	</fieldset>
</div>
