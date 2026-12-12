<script lang="ts">
	import type { Keyboard } from '@roguekeyboards/mykeebs-api-client';
	import PurchaseDetails from '#lib/components/PurchaseDetails.svelte';
	import { formatPrice } from '#lib/format.js';
	import { pcbLabel, plateLabel } from '#lib/keyboard-parts.js';
	import ImageGallery from '#lib/components/ImageGallery.svelte';
	import SpecList from '#lib/components/SpecList.svelte';

	let {
		keyboard,
		onImageClick,
		onImageError,
		showPrice
	}: {
		keyboard: Keyboard;
		onImageClick: (index: number) => void;
		onImageError?: () => void;
		showPrice: boolean;
	} = $props();

	const totalCost = $derived(
		showPrice ? formatPrice(keyboard.totalCost, keyboard.currency) : undefined
	);

	function materialColorText(part: { material?: string; color?: string } | undefined) {
		return part ? [part.color, part.material].filter(Boolean).join(' ') : undefined;
	}
</script>

<div>
	<span class="header-controls-room" aria-hidden="true"></span>
	<h2 class="heading-lg text-2xl break-words">{keyboard.name}</h2>
	<p class="text-muted">{keyboard.brand}</p>
	{#if keyboard.size || keyboard.layout}
		<p class="text-faint mt-1 font-mono text-sm">
			{[keyboard.size, keyboard.layout].filter(Boolean).join(' · ')}
		</p>
	{/if}
	{#if keyboard.notes}
		<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{keyboard.notes}</p>
	{/if}
</div>

<SpecList rows={[['Total cost', totalCost]]} class="mt-6 sm:w-1/2" />

<ImageGallery images={keyboard.images} alt={keyboard.name} {onImageClick} {onImageError} />

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	<SpecList
		title="Design"
		rows={[
			['Top case', materialColorText(keyboard.design?.topCase)],
			['Bottom case', materialColorText(keyboard.design?.bottomCase)],
			['Weight', materialColorText(keyboard.design?.weight)]
		]}
	/>

	{#if keyboard.plates && keyboard.plates.length > 0}
		<div>
			<h3 class="section-label">Plates</h3>
			<ul class="flex flex-col gap-4">
				{#each keyboard.plates as plate (plate.id)}
					<li>
						<p class="text-sm font-medium">{plateLabel(plate)}</p>
						{#if plate.purchase}
							<PurchaseDetails purchase={plate.purchase} {showPrice} />
						{:else}
							<p class="text-faint text-xs">Came with the keyboard</p>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if keyboard.pcbs && keyboard.pcbs.length > 0}
		<div>
			<h3 class="section-label">PCBs</h3>
			<ul class="flex flex-col gap-4">
				{#each keyboard.pcbs as pcb (pcb.id)}
					<li>
						<p class="text-sm font-medium">{pcbLabel(pcb)}</p>
						{#if pcb.purchase}
							<PurchaseDetails purchase={pcb.purchase} {showPrice} />
						{:else}
							<p class="text-faint text-xs">Came with the keyboard</p>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if keyboard.purchase}
		<div>
			<h3 class="section-label">Purchase</h3>
			<PurchaseDetails purchase={keyboard.purchase} {showPrice} priceLabel="Base price" />
		</div>
	{/if}
</div>
