<script lang="ts" generics="E extends BuildEntry">
	import { X } from '@lucide/svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import ModdedIcon from '#lib/components/ModdedIcon.svelte';
	import { invalidCount, type BuildEntry, type CountedEntry } from '#lib/build-form.js';

	let {
		entries = $bindable(),
		staleKeys,
		count,
		focusCount = $bindable(null),
		onRemoved
	}: {
		entries: E[];
		staleKeys?: ReadonlySet<string>;
		count?: { name: string; showInvalid: boolean; describedBy: string };
		focusCount?: string | null;
		onRemoved?: () => void;
	} = $props();

	const countInputs = new SvelteMap<string, HTMLInputElement>();

	function countInput(node: HTMLInputElement, key: string) {
		countInputs.set(key, node);
		return {
			destroy() {
				countInputs.delete(key);
			}
		};
	}

	// Re-picking a part only bumps its count, so its row doesn't remount.
	$effect(() => {
		if (!focusCount) return;
		const input = countInputs.get(focusCount);
		if (input) {
			input.focus();
			input.select();
		}
		focusCount = null;
	});

	function remove(key: string) {
		entries = entries.filter((entry) => entry.key !== key);
		onRemoved?.();
	}

	const counted = (entry: E) => entry as unknown as CountedEntry;
</script>

{#if entries.length > 0}
	<ul class="flex flex-col gap-2">
		{#each entries as entry (entry.key)}
			{@const stale = staleKeys?.has(entry.key)}
			{@const name = entry.sublabel ? `${entry.label}, ${entry.sublabel}` : entry.label}
			<li
				class="kc-card flex items-center gap-3 p-2"
				style:border-color={stale ? 'var(--danger)' : undefined}
			>
				{#if entry.imageUrl}
					<img
						src={entry.imageUrl}
						alt=""
						class="kc-thumb h-8 w-8 shrink-0 object-contain"
						loading="lazy"
						decoding="async"
					/>
				{/if}
				<div class="min-w-0 flex-1">
					<div class="flex items-center gap-1.5">
						<p class="truncate text-sm" title={entry.label}>{entry.label}</p>
						{#if entry.modded}
							<ModdedIcon summary={entry.modsSummary} />
						{/if}
					</div>
					{#if entry.sublabel}
						<p class="text-muted truncate text-xs" title={entry.sublabel}>{entry.sublabel}</p>
					{/if}
					{#if stale}
						<p class="text-xs" style="color: var(--danger)">No longer in your collection</p>
					{/if}
				</div>
				{#if count}
					{@const invalid = count.showInvalid && invalidCount(counted(entry))}
					<input
						name={count.name}
						type="number"
						class="field-input w-20"
						aria-label="Count of {entry.label}"
						aria-invalid={invalid}
						aria-describedby={invalid ? count.describedBy : undefined}
						min="1"
						step="1"
						bind:value={() => counted(entry).count, (value) => (counted(entry).count = value)}
						use:countInput={entry.key}
					/>
				{/if}
				<button
					type="button"
					class="btn-icon h-7 w-7 text-xs"
					aria-label="Remove {name}"
					onclick={() => remove(entry.key)}
				>
					<X class="h-3.5 w-3.5" />
				</button>
			</li>
		{/each}
	</ul>
{/if}
