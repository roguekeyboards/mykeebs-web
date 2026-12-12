<script lang="ts">
	import { untrack } from 'svelte';
	import type { KeycapSetRef } from '@roguekeyboards/mykeebs-api-client';
	import { keycapSetsApi } from '#lib/api/client.js';
	import { keycapSetLabel } from '#lib/keycap-set.js';
	import { fetchAllPages } from '#lib/pagination.js';

	let {
		userId,
		current,
		label,
		value = $bindable(),
		class: className = ''
	}: {
		userId: string;
		current?: KeycapSetRef;
		label: string;
		value: string;
		class?: string;
	} = $props();

	const seed = untrack(() => current);
	let keycapSets = $state<KeycapSetRef[]>([]);
	let loadFailed = $state(false);

	$effect(() => {
		const owner = userId;
		fetchAllPages((request) => keycapSetsApi.listKeycapSets({ userId: owner, ...request }))
			.then((sets) => {
				keycapSets = sets;
				loadFailed = false;
			})
			.catch(() => (loadFailed = true));
	});

	const options = $derived.by(() => {
		const sets =
			seed && !keycapSets.some((set) => set.id === seed.id) ? [seed, ...keycapSets] : keycapSets;
		return sets
			.map((set) => ({ id: set.id, label: keycapSetLabel(set) }))
			.sort((a, b) => a.label.localeCompare(b.label));
	});
</script>

<label class="flex flex-col gap-1.5 {className}">
	<span class="field-label">{label}</span>
	<select name="keycapSetId" class="field-select w-full" bind:value>
		<option value="">None</option>
		{#each options as option (option.id)}
			<option value={option.id}>{option.label}</option>
		{/each}
	</select>
	{#if loadFailed}
		<span class="text-xs" role="alert" style="color: var(--danger)">
			Could not load your keycap sets.
		</span>
	{/if}
</label>
