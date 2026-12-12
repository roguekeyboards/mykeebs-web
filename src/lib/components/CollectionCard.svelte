<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SvelteSet } from 'svelte/reactivity';
	import type { Visibility } from '@roguekeyboards/mykeebs-api-client';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';
	import VisibilityBadge from '#lib/components/VisibilityBadge.svelte';

	let {
		name,
		subtitle,
		imageUrl,
		failedImages,
		specs = [],
		truncateSpecs = false,
		price,
		orderStatus,
		visibility,
		compact = false,
		titleExtra,
		onclick
	}: {
		name: string;
		subtitle?: string;
		imageUrl: string | undefined;
		failedImages: SvelteSet<string>;
		specs?: (string | null | undefined)[];
		truncateSpecs?: boolean;
		price?: string;
		orderStatus?: string | null;
		visibility?: Visibility;
		compact?: boolean;
		titleExtra?: Snippet;
		onclick: () => void;
	} = $props();

	const specLine = $derived(specs.filter(Boolean).join(' · '));
</script>

<button
	type="button"
	class="kc-card flex w-full items-start gap-3 text-left {compact ? 'overflow-hidden p-3' : 'p-4'}"
	{onclick}
>
	{#if imageUrl && !failedImages.has(imageUrl)}
		<img
			src={imageUrl}
			alt={name}
			class="kc-thumb h-16 w-16 shrink-0 object-contain"
			loading="lazy"
			decoding="async"
			onerror={() => failedImages.add(imageUrl)}
		/>
	{/if}
	<div class="min-w-0 flex-1">
		{#if titleExtra}
			<div class="flex items-center gap-1.5">
				<h2 class="heading-lg truncate text-lg" title={name}>{name}</h2>
				{@render titleExtra()}
			</div>
		{:else}
			<h2 class="heading-lg truncate text-lg" title={name}>{name}</h2>
		{/if}
		<p class="text-muted truncate text-sm" title={subtitle}>{subtitle}</p>
		{#if specLine}
			<p class="text-faint font-mono text-xs" class:truncate={truncateSpecs}>{specLine}</p>
		{/if}
		{#if price || orderStatus || visibility}
			<div class="mt-1 flex flex-wrap items-center gap-2">
				<p class="text-faint font-mono text-xs">{price}</p>
				<div class="ml-auto flex shrink-0 items-center gap-1.5">
					{#if orderStatus}
						<OrderStatusBadge status={orderStatus} />
					{/if}
					<VisibilityBadge {visibility} />
				</div>
			</div>
		{/if}
	</div>
</button>
