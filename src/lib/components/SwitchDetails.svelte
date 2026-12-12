<script lang="ts">
	import type { Switch as SwitchModel } from '@roguekeyboards/mykeebs-api-client';
	import BulkPurchaseDetails from '#lib/components/BulkPurchaseDetails.svelte';
	import DetailImage from '#lib/components/DetailImage.svelte';
	import SpecList from '#lib/components/SpecList.svelte';
	import { isModded } from '#lib/switch-mods.js';

	let {
		sw,
		onImageClick,
		onImageError,
		showPrice
	}: {
		sw: SwitchModel;
		onImageClick: () => void;
		onImageError?: () => void;
		showPrice: boolean;
	} = $props();

	const withUnit = (value: number | undefined, unit: string) =>
		value != null ? `${value}${unit}` : undefined;
	const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');
</script>

<div class="flex flex-col items-start gap-4 sm:flex-row">
	<DetailImage image={sw.image} alt={sw.name} {onImageClick} {onImageError} />
	<div class="w-full min-w-0">
		<span class="header-controls-room" aria-hidden="true"></span>
		<h2 class="heading-lg text-2xl break-words">{sw.name}</h2>
		<p class="text-muted">{[sw.brand, sw.manufacturer].filter(Boolean).join(' · ')}</p>
		<p class="text-faint mt-1 font-mono text-sm">
			{[sw.type, sw.factoryLubed ? 'Factory lubed' : undefined].filter(Boolean).join(' · ')}
		</p>
		{#if sw.notes}
			<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{sw.notes}</p>
		{/if}
	</div>
</div>

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	<SpecList
		title="Construction"
		rows={[
			['Pins', sw.pins],
			['Top housing', sw.material?.topHousing],
			['Bottom housing', sw.material?.bottomHousing],
			['Stem', sw.material?.stem]
		]}
	/>

	<SpecList
		title="Feel"
		rows={[
			['Actuation force', withUnit(sw.force?.actuation, 'g')],
			['Bottom-out force', withUnit(sw.force?.bottomOut, 'g')],
			['Spring material', sw.spring?.material],
			['Spring length', withUnit(sw.spring?.length, 'mm')],
			['Pre-travel', withUnit(sw.spring?.preTravel, 'mm')],
			['Total travel', withUnit(sw.spring?.totalTravel, 'mm')]
		]}
	/>

	{#if isModded(sw.mods)}
		{@const film = sw.mods?.film}
		{@const stem = sw.mods?.stem}
		{@const spring = sw.mods?.spring}
		<SpecList
			title="Mods"
			rows={[
				['Film', joined(film?.brand, film?.material, withUnit(film?.thickness, 'mm'))],
				['Stem', joined(stem?.name, stem?.material)],
				['Stem lube', stem?.lube],
				['Spring', joined(spring?.name, spring?.material)],
				['Spring actuation', withUnit(spring?.actuation, 'g')],
				['Spring bottom-out', withUnit(spring?.bottomOut, 'g')],
				['Spring length', withUnit(spring?.length, 'mm')],
				['Spring lube', spring?.lube]
			]}
		/>
	{/if}

	<BulkPurchaseDetails
		purchases={sw.purchases}
		totalQuantity={sw.totalQuantity}
		totalCost={sw.totalCost}
		currency={sw.currency}
		{showPrice}
	/>
</div>
