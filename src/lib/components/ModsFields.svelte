<script lang="ts">
	import SelectField from '#lib/components/SelectField.svelte';
	import type { ModsDraft } from '#lib/switch-mods.js';

	let { draft = $bindable() }: { draft: ModsDraft } = $props();
</script>

<div class="flex flex-col gap-4">
	<fieldset class="flex flex-col gap-3">
		<legend class="field-label mb-1.5">Film</legend>
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
			<SelectField
				label="Film brand"
				name="filmBrand"
				category="switch_film_brand"
				bind:value={draft.filmBrand}
			/>
			<SelectField
				label="Film material"
				name="filmMaterial"
				category="switch_film_material"
				bind:value={draft.filmMaterial}
			/>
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
			<SelectField
				label="Stem material"
				name="stemMaterial"
				category="switch_material"
				bind:value={draft.stemMaterial}
			/>
			<SelectField
				label="Stem lube"
				name="stemLube"
				category="switch_lube"
				bind:value={draft.stemLube}
			/>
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
			<SelectField
				label="Spring material"
				name="springMaterial"
				category="switch_spring_material"
				bind:value={draft.springMaterial}
			/>
			<SelectField
				label="Spring lube"
				name="springLube"
				category="switch_lube"
				bind:value={draft.springLube}
			/>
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
