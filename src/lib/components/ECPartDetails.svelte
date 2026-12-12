<script lang="ts">
	import type { ECPart } from '@roguekeyboards/mykeebs-api-client';
	import BulkPurchaseDetails from '#lib/components/BulkPurchaseDetails.svelte';
	import { ecPartMaterial, ecPartTypeLabel } from '#lib/ec-parts.js';
	import DetailImage from '#lib/components/DetailImage.svelte';
	import SpecList from '#lib/components/SpecList.svelte';

	let {
		part,
		onImageClick,
		onImageError,
		showPrice
	}: {
		part: ECPart;
		onImageClick: () => void;
		onImageError?: () => void;
		showPrice: boolean;
	} = $props();

	const specs = $derived<[string, string | undefined][]>([
		['Weight', part.domes?.weight != null ? `${part.domes.weight}g` : undefined],
		['Size', part.sliders?.size ?? part.housings?.size],
		['Stem', part.sliders?.stem],
		['Material', ecPartMaterial(part)],
		['Color', part.domes?.color],
		['Thickness', part.rings?.thickness != null ? `${part.rings.thickness}mm` : undefined]
	]);
</script>

<div class="flex flex-col items-start gap-4 sm:flex-row">
	<DetailImage image={part.image} alt={part.name} {onImageClick} {onImageError} />
	<div class="w-full min-w-0">
		<span class="header-controls-room" aria-hidden="true"></span>
		<h2 class="heading-lg text-2xl break-words">{part.name}</h2>
		<p class="text-muted">{part.brand}</p>
		<p class="text-faint mt-1 font-mono text-sm">{ecPartTypeLabel(part.partType)}</p>
		{#if part.notes}
			<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{part.notes}</p>
		{/if}
	</div>
</div>

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	<SpecList title="Specs" rows={specs} />

	<BulkPurchaseDetails
		purchases={part.purchases}
		totalQuantity={part.totalQuantity}
		totalCost={part.totalCost}
		currency={part.currency}
		{showPrice}
	/>
</div>
