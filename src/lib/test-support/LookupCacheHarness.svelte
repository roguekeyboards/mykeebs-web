<script lang="ts">
	import { untrack } from 'svelte';
	import SelectField from '#lib/components/SelectField.svelte';
	import { createLookupCache, setLookupCache } from '#lib/lookups.svelte.js';

	let { shared }: { shared: boolean } = $props();

	if (untrack(() => shared)) setLookupCache(createLookupCache());

	let first = $state('');
	let second = $state('');
</script>

<SelectField label="Vendor" name="vendor" category="vendor" bind:value={first} />
<SelectField label="Other vendor" name="otherVendor" category="vendor" bind:value={second} />
