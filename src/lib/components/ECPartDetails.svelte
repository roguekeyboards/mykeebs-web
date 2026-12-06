<script lang="ts">
	import type { ECPart } from '@roguekeyboards/mykeebs-api-client';
	import BulkPurchaseDetails from '#lib/components/BulkPurchaseDetails.svelte';
	import { shownUrl } from '#lib/image-moderation.js';
	import { ecPartMaterial, ecPartTypeLabel } from '#lib/ec-parts.js';
	import ImagePlaceholder from '#lib/components/ImagePlaceholder.svelte';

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

	let failedUrl = $state<string | null>(null);
	const imageUrl = $derived(shownUrl(part.image));

	const specs = $derived(
		(
			[
				['Weight', part.domes?.weight != null ? `${part.domes.weight}g` : undefined],
				['Size', part.sliders?.size ?? part.housings?.size],
				['Stem', part.sliders?.stem],
				['Material', ecPartMaterial(part)],
				['Color', part.domes?.color],
				['Thickness', part.rings?.thickness != null ? `${part.rings.thickness}mm` : undefined]
			] as [string, string | undefined][]
		).filter((row): row is [string, string] => Boolean(row[1]))
	);
</script>

<div class="flex flex-col items-start gap-4 sm:flex-row">
	{#if imageUrl && imageUrl !== failedUrl}
		<button
			type="button"
			class="shrink-0 cursor-zoom-in"
			aria-label="View full size image"
			onclick={onImageClick}
		>
			<img
				src={imageUrl}
				alt={part.name}
				class="kc-thumb h-24 w-24 object-contain"
				decoding="async"
				onerror={() => {
					failedUrl = imageUrl ?? null;
					onImageError?.();
				}}
			/>
		</button>
	{:else if part.image && !imageUrl}
		<ImagePlaceholder image={part.image} class="h-24 w-24 shrink-0" />
	{/if}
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

	<BulkPurchaseDetails
		purchases={part.purchases}
		totalQuantity={part.totalQuantity}
		totalCost={part.totalCost}
		currency={part.currency}
		{showPrice}
	/>
</div>
