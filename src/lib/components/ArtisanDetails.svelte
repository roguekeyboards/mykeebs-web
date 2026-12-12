<script lang="ts">
	import type { Artisan } from '@roguekeyboards/mykeebs-api-client';
	import PurchaseDetails from '#lib/components/PurchaseDetails.svelte';
	import { keycapSetLabel } from '#lib/keycap-set.js';
	import DetailImage from '#lib/components/DetailImage.svelte';
	import OpenItemLink from '#lib/components/OpenItemLink.svelte';
	import SpecList from '#lib/components/SpecList.svelte';

	let {
		artisan,
		username,
		onImageClick,
		onImageError,
		showPrice
	}: {
		artisan: Artisan;
		username: string;
		onImageClick: () => void;
		onImageError?: () => void;
		showPrice: boolean;
	} = $props();

	const specs = $derived<[string, string | undefined][]>([
		['Colorway', artisan.colorway],
		['Size', artisan.size],
		['Profile', artisan.profile],
		['Row', artisan.row],
		['Material', artisan.material]
	]);
</script>

<div class="flex flex-col items-start gap-4 sm:flex-row">
	<DetailImage image={artisan.image} alt={artisan.name} {onImageClick} {onImageError} />
	<div class="w-full min-w-0">
		<span class="header-controls-room" aria-hidden="true"></span>
		<h2 class="heading-lg text-2xl break-words">{artisan.name}</h2>
		<p class="text-muted">{artisan.maker}</p>
		{#if artisan.keycapSet}
			<p class="mt-1 text-sm">
				Goes with
				<OpenItemLink
					route="/u/[username]/keycap-sets"
					{username}
					id={artisan.keycapSet.id}
					class="hover:underline"
					style="color: var(--accent-strong)"
				>
					{keycapSetLabel(artisan.keycapSet)}
				</OpenItemLink>
			</p>
		{/if}
		{#if artisan.notes}
			<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{artisan.notes}</p>
		{/if}
	</div>
</div>

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	<SpecList title="Specs" rows={specs} />

	{#if artisan.purchase}
		<div>
			<h3 class="section-label">Purchase</h3>
			<PurchaseDetails purchase={artisan.purchase} {showPrice} />
		</div>
	{/if}
</div>
