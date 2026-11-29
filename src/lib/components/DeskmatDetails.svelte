<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import type { Deskmat } from '@roguekeyboards/mykeebs-api-client';
	import { resolve } from '$app/paths';
	import PurchaseDetails from '#lib/components/PurchaseDetails.svelte';
	import {
		deskmatSize,
		deskmatThickness,
		keycapSetLabel,
		stitchedEdgesLabel
	} from '#lib/deskmats.js';
	import { isPending, viewableImages } from '#lib/image-moderation.js';
	import PendingReviewBadge from '#lib/components/PendingReviewBadge.svelte';
	import RejectedImage from '#lib/components/RejectedImage.svelte';

	let {
		deskmat,
		username,
		onImageClick,
		onImageError,
		showPrice
	}: {
		deskmat: Deskmat;
		username: string;
		onImageClick: (index: number) => void;
		onImageError?: () => void;
		showPrice: boolean;
	} = $props();

	const failedUrls = new SvelteSet<string>();
	const viewable = $derived(viewableImages(deskmat.images));
	const specs = $derived(
		(
			[
				['Size', deskmatSize(deskmat)],
				['Thickness', deskmatThickness(deskmat)],
				['Material', deskmat.material],
				['Stitched edges', stitchedEdgesLabel(deskmat.stitchedEdges)]
			] as [string, string | undefined][]
		).filter((row): row is [string, string] => Boolean(row[1]))
	);
</script>

<div>
	<span class="header-controls-room" aria-hidden="true"></span>
	<h2 class="heading-lg text-2xl break-words">{deskmat.name}</h2>
	<p class="text-muted">{deskmat.brand}</p>
	{#if deskmat.keycapSet}
		<p class="mt-1 text-sm">
			Matches
			<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus a query -->
			<a
				href="{resolve('/u/[username]/keycap-sets', { username })}?open={encodeURIComponent(
					deskmat.keycapSet.id
				)}"
				class="hover:underline"
				style="color: var(--accent-strong)"
			>
				{keycapSetLabel(deskmat.keycapSet)}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</p>
	{/if}
	{#if deskmat.notes}
		<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{deskmat.notes}</p>
	{/if}
</div>

{#if deskmat.images && deskmat.images.length > 0}
	<div class="mt-6">
		<h3 class="section-label">Images</h3>
		<div class="flex flex-wrap gap-3">
			{#each deskmat.images as image (image.imageId)}
				{@const url = image.url}
				{#if url === undefined}
					<RejectedImage reason={image.rejectionReason} class="h-20 w-20 shrink-0" />
				{:else if !failedUrls.has(url)}
					<button
						type="button"
						class="kc-thumb relative h-20 w-20 shrink-0 overflow-hidden"
						aria-label={isPending(image)
							? 'View full size image, pending review'
							: 'View full size image'}
						onclick={() => onImageClick(viewable.findIndex((v) => v.imageId === image.imageId))}
					>
						<img
							src={url}
							alt={deskmat.name}
							class="h-full w-full object-contain"
							loading="lazy"
							decoding="async"
							onerror={() => {
								failedUrls.add(url);
								onImageError?.();
							}}
						/>
						{#if isPending(image)}
							<PendingReviewBadge />
						{/if}
					</button>
				{/if}
			{/each}
		</div>
	</div>
{/if}

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	{#if specs.length > 0}
		<div>
			<h3 class="section-label">Specs</h3>
			<dl class="spec-list">
				{#each specs as [label, value] (label)}
					<div class="spec-row">
						<dt>{label}</dt>
						<dd>{value}</dd>
					</div>
				{/each}
			</dl>
		</div>
	{/if}

	{#if deskmat.purchase}
		<div>
			<h3 class="section-label">Purchase</h3>
			<PurchaseDetails purchase={deskmat.purchase} {showPrice} />
		</div>
	{/if}
</div>
