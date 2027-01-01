<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { Artisan, KeycapSet } from '@roguekeyboards/mykeebs-api-client';
	import { artisansApi } from '#lib/api/client.js';
	import { artisanByline } from '#lib/artisans.js';
	import type { BuildEntry, KitEntry } from '#lib/build-form.js';
	import { kitKey } from '#lib/build-refs.js';
	import { deliveredKits, isDelivered } from '#lib/delivered.js';
	import { shownUrl } from '#lib/image-moderation.js';
	import { fetchAllPages } from '#lib/pagination.js';

	let {
		set,
		userId,
		kits,
		artisans,
		onAdd,
		onCancel
	}: {
		set: KeycapSet;
		userId: string;
		kits: KitEntry[];
		artisans: BuildEntry[];
		onAdd: (kitIds: ReadonlySet<string>, artisans: Artisan[]) => void;
		onCancel: () => void;
	} = $props();

	const offeredKits = $derived(deliveredKits(set));
	const checkedKitIds = new SvelteSet<string>();
	const checkedArtisanIds = new SvelteSet<string>();
	let setArtisans = $state<Artisan[] | null>(null);
	let artisansFailed = $state(false);
	let token = 0;

	$effect(() => {
		const keycapSetId = set.id;
		const current = ++token;
		checkedKitIds.clear();
		checkedArtisanIds.clear();
		setArtisans = null;
		artisansFailed = false;
		fetchAllPages((request) => artisansApi.listArtisans({ userId, keycapSetId, ...request }))
			.then((loaded) => {
				if (current === token)
					setArtisans = loaded.filter((artisan) => isDelivered(artisan.purchase));
			})
			.catch(() => {
				if (current === token) artisansFailed = true;
			});
	});

	const kitAdded = (kitId: string) => kits.some((entry) => entry.key === kitKey(set.id, kitId));
	const artisanAdded = (id: string) => artisans.some((entry) => entry.key === id);

	function focusIf(node: HTMLElement, focus: boolean) {
		if (focus) node.focus();
	}

	function toggle(ids: SvelteSet<string>, id: string, checked: boolean) {
		if (checked) ids.add(id);
		else ids.delete(id);
	}

	function add() {
		onAdd(
			checkedKitIds,
			(setArtisans ?? []).filter((artisan) => checkedArtisanIds.has(artisan.id))
		);
	}
</script>

<div class="flex flex-col gap-2">
	<p class="text-muted text-sm">Pick kits from "{set.name}":</p>
	{#if offeredKits.length > 0}
		<ul class="flex flex-col gap-2">
			{#each offeredKits as kit, index (kit.kitId)}
				{@const added = kitAdded(kit.kitId)}
				{@const imageUrl = shownUrl(kit.image)}
				<li>
					<label
						class="kc-picker-row flex w-full items-center gap-3 rounded border p-2 {added
							? 'opacity-50'
							: ''}"
						style="border-color: var(--border)"
					>
						<input
							name="kits"
							value={kit.kitId}
							type="checkbox"
							class="field-checkbox"
							disabled={added}
							checked={added || checkedKitIds.has(kit.kitId)}
							use:focusIf={index === 0 && !added}
							onchange={(event) => toggle(checkedKitIds, kit.kitId, event.currentTarget.checked)}
						/>
						{#if imageUrl}
							<img
								src={imageUrl}
								alt=""
								class="kc-thumb h-8 w-8 shrink-0 object-contain"
								loading="lazy"
								decoding="async"
							/>
						{/if}
						<span class="text-sm">{kit.name}</span>
						{#if added}
							<span class="text-faint ml-auto text-xs">Added</span>
						{/if}
					</label>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted text-sm">This set has no kits.</p>
	{/if}
	{#if artisansFailed}
		<p class="text-xs" role="alert" style="color: var(--danger)">
			Could not load this set's artisans.
		</p>
	{:else if setArtisans && setArtisans.length > 0}
		<p class="text-muted text-sm">Artisans that go with "{set.name}":</p>
		<ul class="flex flex-col gap-2">
			{#each setArtisans as artisan (artisan.id)}
				{@const added = artisanAdded(artisan.id)}
				{@const imageUrl = shownUrl(artisan.image)}
				{@const byline = artisanByline(artisan)}
				<li>
					<label
						class="kc-picker-row flex w-full items-center gap-3 rounded border p-2 {added
							? 'opacity-50'
							: ''}"
						style="border-color: var(--border)"
					>
						<input
							name="artisans"
							value={artisan.id}
							type="checkbox"
							class="field-checkbox"
							disabled={added}
							checked={added || checkedArtisanIds.has(artisan.id)}
							onchange={(event) =>
								toggle(checkedArtisanIds, artisan.id, event.currentTarget.checked)}
						/>
						{#if imageUrl}
							<img
								src={imageUrl}
								alt=""
								class="kc-thumb h-8 w-8 shrink-0 object-contain"
								loading="lazy"
								decoding="async"
							/>
						{/if}
						<span class="min-w-0">
							<span class="block truncate text-sm" title={artisan.name}>{artisan.name}</span>
							<span class="text-muted block truncate text-xs" title={byline}>{byline}</span>
						</span>
						{#if added}
							<span class="text-faint ml-auto shrink-0 text-xs">Added</span>
						{:else if artisan.available}
							<span class="text-faint ml-auto shrink-0 font-mono text-xs uppercase">
								Available
							</span>
						{/if}
					</label>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="flex gap-2">
		<button
			type="button"
			class="btn btn-accent"
			disabled={checkedKitIds.size === 0 && checkedArtisanIds.size === 0}
			onclick={add}
		>
			Add selected
		</button>
		<button type="button" class="btn" onclick={onCancel}>Cancel</button>
	</div>
</div>
