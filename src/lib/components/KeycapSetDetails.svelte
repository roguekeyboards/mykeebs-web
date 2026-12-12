<script lang="ts">
	import { artisanByline } from '#lib/artisans.js';
	import type { Artisan, KeycapKit, KeycapSet } from '@roguekeyboards/mykeebs-api-client';
	import { resolve } from '$app/paths';
	import { SvelteSet } from 'svelte/reactivity';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';
	import { formatPrice } from '#lib/format.js';
	import { shownUrl } from '#lib/image-moderation.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';

	let {
		set,
		failedImages,
		onImageError,
		onKitClick,
		onAddKit,
		username,
		artisans,
		artisansFailed = false,
		onAddArtisan,
		showPrice
	}: {
		set: KeycapSet;
		failedImages: ReadonlySet<string>;
		onImageError: (url: string) => void;
		onKitClick: (kit: KeycapKit) => void;
		onAddKit?: () => void;
		username: string;
		artisans?: Artisan[];
		artisansFailed?: boolean;
		onAddArtisan?: () => void;
		showPrice: boolean;
	} = $props();

	const legends = $derived(set.legendMethod === 'Blank' ? 'Blank legends' : set.legendMethod);
	const totalCost = $derived(showPrice ? formatPrice(set.totalCost, set.currency) : undefined);
	const failedArtisanImages = new SvelteSet<string>();
	const showArtisans = $derived(onAddArtisan !== undefined || (artisans?.length ?? 0) > 0);
</script>

<div>
	<span class="header-controls-room" aria-hidden="true"></span>
	<h2 class="heading-lg text-2xl break-words">{set.name}</h2>
	<p class="text-muted">{set.brand}</p>
	{#if set.profile || set.material || set.legendMethod}
		<p class="text-faint mt-1 font-mono text-sm">
			{[set.profile, set.material, legends].filter(Boolean).join(' · ')}
		</p>
	{/if}
	{#if set.notes}
		<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{set.notes}</p>
	{/if}
</div>

{#if totalCost}
	<dl class="spec-list mt-6 sm:w-1/2">
		<div class="spec-row">
			<dt>Total cost</dt>
			<dd>{totalCost}</dd>
		</div>
	</dl>
{/if}

<div class="mt-6 flex items-center justify-between">
	<h3 class="section-label">Kits</h3>
	{#if onAddKit}
		<button type="button" class="btn" onclick={onAddKit}>+ Add kit</button>
	{/if}
</div>

{#if set.kits && set.kits.length > 0}
	<div class="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
		{#each set.kits as kit (kit.kitId)}
			{@const imageUrl = shownUrl(kit.image)}
			{@const imageFailed = imageUrl != null && failedImages.has(imageUrl)}
			<button
				type="button"
				class="kc-card w-full overflow-hidden p-3 text-left"
				onclick={() => onKitClick(kit)}
			>
				{#if imageUrl && !imageFailed}
					<img
						src={imageUrl}
						alt=""
						class="kc-thumb-tile aspect-square w-full object-contain"
						loading="lazy"
						decoding="async"
						onerror={() => onImageError(imageUrl)}
					/>
				{:else if kit.image && !imageUrl}
					<ImagePlaceholder image={kit.image} class="aspect-square w-full text-sm" />
				{:else}
					<div
						class="kc-thumb-tile text-faint flex aspect-square w-full items-center justify-center text-sm"
					>
						No image
					</div>
				{/if}
				<div class="mt-2 flex items-center justify-between gap-2 pr-1">
					<h3 class="flex items-center gap-1.5 font-semibold">
						{kit.name}
						{#if kit.kitId === set.primaryKitId}
							<span class="text-faint text-xs" title="Primary kit">★</span>
						{/if}
					</h3>
					{#if kit.purchase?.orderStatus}
						<span class="shrink-0">
							<OrderStatusBadge status={kit.purchase.orderStatus} showLabel />
						</span>
					{/if}
				</div>
			</button>
		{/each}
	</div>
{:else}
	<p class="text-muted mt-3 text-sm">No kits recorded for this set.</p>
{/if}

{#if showArtisans}
	<div class="mt-6 flex items-center justify-between">
		<h3 class="section-label">Artisans</h3>
		{#if onAddArtisan}
			<button type="button" class="btn" onclick={onAddArtisan}>+ Add artisan</button>
		{/if}
	</div>

	{#if artisansFailed}
		<p class="mt-3 text-sm" role="alert" style="color: var(--danger)">
			Could not load this set's artisans.
		</p>
	{:else if artisans && artisans.length > 0}
		<ul class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
			{#each artisans as artisan (artisan.id)}
				{@const imageUrl = shownUrl(artisan.image)}
				{@const byline = artisanByline(artisan)}
				<li>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus a query -->
					<a
						href="{resolve('/u/[username]/artisans', { username })}?open={encodeURIComponent(
							artisan.id
						)}"
						class="kc-card flex items-center gap-3 p-2"
					>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
						{#if imageUrl && !failedArtisanImages.has(imageUrl)}
							<img
								src={imageUrl}
								alt=""
								class="kc-thumb h-12 w-12 shrink-0 object-contain"
								loading="lazy"
								decoding="async"
								onerror={() => failedArtisanImages.add(imageUrl)}
							/>
						{/if}
						<span class="min-w-0">
							<span class="block truncate font-semibold" title={artisan.name}>{artisan.name}</span>
							<span class="text-muted block truncate text-sm" title={byline}>{byline}</span>
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else if artisans}
		<p class="text-muted mt-3 text-sm">No artisans recorded for this set.</p>
	{/if}
{/if}
