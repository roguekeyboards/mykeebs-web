<script lang="ts">
	import ModdedIcon from '#lib/components/ModdedIcon.svelte';
	import type { Build } from '@roguekeyboards/mykeebs-api-client';
	import { formatDate, formatPrice } from '#lib/format.js';
	import { pcbLabel, plateLabel } from '#lib/keyboard-parts.js';
	import ImageGallery from '#lib/components/ImageGallery.svelte';
	import SpecList from '#lib/components/SpecList.svelte';

	let {
		build,
		onKeyboardClick,
		onSwitchClick,
		onECPartClick,
		onKeycapKitClick,
		onArtisanClick,
		onImageClick,
		onImageError,
		showPrice
	}: {
		build: Build;
		onKeyboardClick: (keyboardId: string) => void;
		onSwitchClick: (switchId: string) => void;
		onECPartClick: (ecPartId: string) => void;
		onKeycapKitClick: (keycapSetId: string, kitId: string) => void;
		onArtisanClick: (artisanId: string) => void;
		onImageClick: (index: number) => void;
		onImageError?: () => void;
		showPrice: boolean;
	} = $props();

	const sortedKeycapKits = $derived(
		[...(build.keycapSets ?? [])]
			.sort((a, b) => a.name.localeCompare(b.name))
			.flatMap((set) => set.kits.map((kit) => ({ set, kit })))
	);

	const sortedArtisans = $derived(
		[...(build.artisans ?? [])].sort((a, b) => a.name.localeCompare(b.name))
	);
</script>

<div>
	<button
		type="button"
		class="flex flex-col items-start gap-3 text-left sm:flex-row sm:items-center"
		onclick={() => onKeyboardClick(build.keyboard.id)}
	>
		{#if build.keyboard.imageUrl}
			<img
				src={build.keyboard.imageUrl}
				alt={build.keyboard.name}
				class="kc-thumb h-16 w-16 shrink-0 object-contain"
				decoding="async"
			/>
		{/if}
		<div class="w-full min-w-0">
			<h2 class="heading-lg pr-20 text-2xl break-words hover:underline">{build.keyboard.name}</h2>
			<p class="text-muted">{build.keyboard.brand}</p>
		</div>
	</button>
	{#if formatDate(build.buildDate) || (showPrice && formatPrice(build.totalCost, build.currency))}
		<p class="text-faint mt-1 font-mono text-sm">
			{[
				formatDate(build.buildDate),
				showPrice ? formatPrice(build.totalCost, build.currency) : undefined
			]
				.filter(Boolean)
				.join(' · ')}
		</p>
	{/if}
	{#if build.notes}
		<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{build.notes}</p>
	{/if}
</div>

<ImageGallery images={build.images} alt="Build" {onImageClick} {onImageError} />

<div class="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
	<SpecList
		title="Build details"
		rows={[
			['Build type', build.buildType],
			['Plate', build.plate && plateLabel(build.plate)],
			['PCB', build.pcb && pcbLabel(build.pcb)],
			[
				'Mount type',
				build.caseMountType?.type &&
					[build.caseMountType.type, build.caseMountType.durometer].filter(Boolean).join(' · ')
			],
			[
				'Stabs',
				build.stabs?.name && [build.stabs.name, build.stabs.mountType].filter(Boolean).join(' · ')
			],
			['Foam', build.foam == null ? undefined : build.foam ? 'Yes' : 'No']
		]}
	/>

	{#if build.switches && build.switches.length > 0}
		<div>
			<h3 class="section-label">Switches</h3>
			<ul class="space-y-2 text-sm">
				{#each build.switches as entry, index (index)}
					<li>
						<button
							type="button"
							class="flex items-center gap-2 text-left hover:underline"
							onclick={() => onSwitchClick(entry._switch.id)}
						>
							{#if entry._switch.imageUrl}
								<img
									src={entry._switch.imageUrl}
									alt={entry._switch.name}
									class="kc-thumb h-8 w-8 shrink-0 object-contain"
									loading="lazy"
									decoding="async"
								/>
							{/if}
							<span class="font-mono">
								{entry.count}x {entry._switch.name} ({entry._switch.brand})
							</span>
							{#if entry._switch.modded}
								<ModdedIcon />
							{/if}
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if build.ecParts && build.ecParts.length > 0}
		<div>
			<h3 class="section-label">EC parts</h3>
			<ul class="space-y-2 text-sm">
				{#each build.ecParts as entry, index (index)}
					<li>
						<button
							type="button"
							class="flex items-center gap-2 text-left hover:underline"
							onclick={() => onECPartClick(entry.ecPart.id)}
						>
							{#if entry.ecPart.imageUrl}
								<img
									src={entry.ecPart.imageUrl}
									alt={entry.ecPart.name}
									class="kc-thumb h-8 w-8 shrink-0 object-contain"
									loading="lazy"
									decoding="async"
								/>
							{/if}
							<span class="font-mono">
								{entry.count}x {entry.ecPart.name} ({entry.ecPart.brand})
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if sortedKeycapKits.length > 0}
		<div>
			<h3 class="section-label">Keycap kits</h3>
			<ul class="space-y-2 text-sm">
				{#each sortedKeycapKits as { set, kit } (`${set.id}-${kit.kitId}`)}
					<li>
						<button
							type="button"
							class="flex items-center gap-2 text-left hover:underline"
							onclick={() => onKeycapKitClick(set.id, kit.kitId)}
						>
							{#if kit.imageUrl}
								<img
									src={kit.imageUrl}
									alt={kit.name}
									class="kc-thumb h-8 w-8 shrink-0 object-contain"
									loading="lazy"
									decoding="async"
								/>
							{/if}
							<span class="font-mono">{set.name} &mdash; {kit.name}</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if sortedArtisans.length > 0}
		<div>
			<h3 class="section-label">Artisans</h3>
			<ul class="space-y-2 text-sm">
				{#each sortedArtisans as artisan (artisan.id)}
					<li>
						<button
							type="button"
							class="flex items-center gap-2 text-left hover:underline"
							onclick={() => onArtisanClick(artisan.id)}
						>
							{#if artisan.imageUrl}
								<img
									src={artisan.imageUrl}
									alt={artisan.name}
									class="kc-thumb h-8 w-8 shrink-0 object-contain"
									loading="lazy"
									decoding="async"
								/>
							{/if}
							<span class="font-mono">
								{[artisan.name, artisan.colorway].filter(Boolean).join(' · ')}
								<span class="text-muted">({artisan.maker})</span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
