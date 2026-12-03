<script lang="ts">
	import type { Artisan } from '@roguekeyboards/mykeebs-api-client';
	import { resolve } from '$app/paths';
	import PurchaseDetails from '#lib/components/PurchaseDetails.svelte';
	import { keycapSetLabel } from '#lib/deskmats.js';
	import { isPending } from '#lib/image-moderation.js';
	import PendingReviewBadge from '#lib/components/PendingReviewBadge.svelte';
	import RejectedImage from '#lib/components/RejectedImage.svelte';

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

	let failedUrl = $state<string | null>(null);

	const specs = $derived(
		(
			[
				['Colorway', artisan.colorway],
				['Size', artisan.size],
				['Profile', artisan.profile],
				['Row', artisan.row],
				['Material', artisan.material]
			] as [string, string | undefined][]
		).filter((row): row is [string, string] => Boolean(row[1]))
	);
</script>

<div class="flex flex-col items-start gap-4 sm:flex-row">
	{#if artisan.image?.url && artisan.image.url !== failedUrl}
		<button
			type="button"
			class="relative shrink-0 cursor-zoom-in"
			aria-label={isPending(artisan.image)
				? 'View full size image, pending review'
				: 'View full size image'}
			onclick={onImageClick}
		>
			<img
				src={artisan.image.url}
				alt={artisan.name}
				class="kc-thumb h-24 w-24 object-contain"
				decoding="async"
				onerror={() => {
					failedUrl = artisan.image?.url ?? null;
					onImageError?.();
				}}
			/>
			{#if isPending(artisan.image)}
				<PendingReviewBadge />
			{/if}
		</button>
	{:else if artisan.image && !artisan.image.url}
		<RejectedImage reason={artisan.image.rejectionReason} class="h-24 w-24 shrink-0" />
	{/if}
	<div class="w-full min-w-0">
		<span class="header-controls-room" aria-hidden="true"></span>
		<h2 class="heading-lg text-2xl break-words">{artisan.name}</h2>
		<p class="text-muted">{artisan.maker}</p>
		{#if artisan.keycapSet}
			<p class="mt-1 text-sm">
				Goes with
				<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved, plus a query -->
				<a
					href="{resolve('/u/[username]/keycap-sets', { username })}?open={encodeURIComponent(
						artisan.keycapSet.id
					)}"
					class="hover:underline"
					style="color: var(--accent-strong)"
				>
					{keycapSetLabel(artisan.keycapSet)}
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</p>
		{/if}
		{#if artisan.notes}
			<p class="text-muted mt-2 text-sm break-words whitespace-pre-line">{artisan.notes}</p>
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

	{#if artisan.purchase}
		<div>
			<h3 class="section-label">Purchase</h3>
			<PurchaseDetails purchase={artisan.purchase} {showPrice} />
		</div>
	{/if}
</div>
