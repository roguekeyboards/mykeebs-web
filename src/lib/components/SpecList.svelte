<script lang="ts">
	type Value = string | number | null | undefined;

	let {
		title,
		rows,
		class: className = ''
	}: {
		title?: string;
		rows: [label: string, value: Value][];
		class?: string;
	} = $props();

	const shown = $derived(
		rows.filter((row): row is [string, string | number] => row[1] != null && row[1] !== '')
	);
</script>

{#snippet list()}
	<dl class="spec-list {className}">
		{#each shown as [label, value], index (index)}
			<div class="spec-row">
				<dt>{label}</dt>
				<dd>{value}</dd>
			</div>
		{/each}
	</dl>
{/snippet}

{#if shown.length > 0}
	{#if title}
		<div>
			<h3 class="section-label">{title}</h3>
			{@render list()}
		</div>
	{:else}
		{@render list()}
	{/if}
{/if}
