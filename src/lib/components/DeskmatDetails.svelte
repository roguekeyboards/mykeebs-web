<script lang="ts">
	import type { Deskmat } from '@roguekeyboards/mykeebs-api-client';
	import PurchaseDetails from '#lib/components/PurchaseDetails.svelte';
	import { deskmatSize, deskmatThickness, stitchedEdgesLabel } from '#lib/deskmats.js';
	import { keycapSetLabel } from '#lib/keycap-set.js';
	import ImageGallery from '#lib/components/ImageGallery.svelte';
	import OpenItemLink from '#lib/components/OpenItemLink.svelte';
	import SpecList from '#lib/components/SpecList.svelte';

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

	const specs = $derived<[string, string | undefined][]>([
		['Size', deskmatSize(deskmat)],
		['Thickness', deskmatThickness(deskmat)],
		['Material', deskmat.material],
		['Stitched edges', stitchedEdgesLabel(deskmat.stitchedEdges)]
	]);
</script>

<div>
	<span class="header-controls-room" aria-hidden="true"></span>
	<h2 class="heading-lg text-2xl break-words">{deskmat.name}</h2>
	<p class="text-muted">{deskmat.brand}</p>
	{#if deskmat.keycapSet}
		<p class="mt-1 text-sm">
			Matches
			<OpenItemLink
				route="/u/[username]/keycap-sets"
				{username}
				id={deskmat.keycapSet.id}
				class="hover:underline"
				style="color: var(--accent-strong)"
			>
				{keycapSetLabel(deskmat.keycapSet)}
			</OpenItemLink>
		</p>
	{/if}
	{#if deskmat.notes}
		<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{deskmat.notes}</p>
	{/if}
</div>

<ImageGallery images={deskmat.images} alt={deskmat.name} {onImageClick} {onImageError} />

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	<SpecList title="Specs" rows={specs} />

	{#if deskmat.purchase}
		<div>
			<h3 class="section-label">Purchase</h3>
			<PurchaseDetails purchase={deskmat.purchase} {showPrice} />
		</div>
	{/if}
</div>
