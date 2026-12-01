<script lang="ts">
	import { untrack } from 'svelte';
	import type { Build, BulkPurchase, Switch, SwitchMods } from '@roguekeyboards/mykeebs-api-client';
	import { formatDate } from '#lib/format.js';
	import { blockingBuildLabel } from '#lib/delete-blocked.js';
	import { modsDraft, modsFromDraft } from '#lib/switch-mods.js';
	import {
		affectedBuilds,
		modPlan,
		modPurchases,
		takenFromCurrentBuilds,
		type AffectedBuild,
		type ModPlan
	} from '#lib/switch-mod-plan.js';
	import ModsFields from './ModsFields.svelte';

	let {
		sw,
		pendingMods,
		loadBuilds,
		saving,
		error,
		onSubmit,
		onCancel
	}: {
		sw: Switch;
		pendingMods?: SwitchMods;
		loadBuilds: () => Promise<Build[]>;
		saving: boolean;
		error: string | null;
		onSubmit: (plan: Exclude<ModPlan, { kind: 'none' }>, mods: SwitchMods | undefined) => void;
		onCancel: () => void;
	} = $props();

	const seed = untrack(() => sw);
	const uid = $props.id();

	const purchases = modPurchases(seed);
	const available = purchases.filter((p) => !p.unavailable);
	let counts = $state<Record<number, number | null>>(
		Object.fromEntries(available.map((p) => [p.index, p.purchase.quantity ?? 0]))
	);
	let draft = $state(modsDraft(untrack(() => pendingMods) ?? seed.mods));

	const initialCounts = JSON.stringify(counts);
	const initialMods = JSON.stringify(modsFromDraft(modsDraft(seed.mods)) ?? null);

	export function isDirty(): boolean {
		return (
			JSON.stringify(counts) !== initialCounts ||
			JSON.stringify(modsFromDraft(draft) ?? null) !== initialMods
		);
	}

	const plan = $derived(
		modPlan(seed, new Map(Object.entries(counts).map(([i, c]) => [Number(i), c ?? 0])))
	);

	let builds = $state<AffectedBuild[] | null>(null);
	let buildsError = $state(false);

	$effect(() => {
		untrack(() => loadBuilds())
			.then((loaded) => (builds = affectedBuilds(loaded, seed.id)))
			.catch(() => (buildsError = true));
	});

	const takenFromBuilds = $derived(takenFromCurrentBuilds(seed, plan));

	function purchaseLabel(purchase: BulkPurchase, index: number): string {
		const parts = [purchase.vendor, formatDate(purchase.deliveryDate ?? purchase.orderDate)];
		return parts.filter(Boolean).join(' · ') || `Purchase ${index + 1}`;
	}

	function buildNote(affected: AffectedBuild): string {
		if (plan.kind === 'split') {
			return affected.current
				? 'Keeps the stock switch. If the modded ones came out of this build, edit it afterward to use the new switch.'
				: 'Keeps the stock switch.';
		}
		return affected.current
			? 'Will show these mods.'
			: 'Will show these mods too, though it may have been built with stock switches.';
	}

	let validationError = $state<string | null>(null);
	const validationId = `validation-${uid}`;

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		validationError = null;

		const over = available.find(({ index, purchase }) => {
			const count = counts[index] ?? 0;
			return !Number.isInteger(count) || count < 0 || count > (purchase.quantity ?? 0);
		});
		if (over) {
			validationError = `Choose between 0 and ${over.purchase.quantity} from ${purchaseLabel(over.purchase, over.index)}.`;
			return;
		}
		if (plan.kind === 'none') {
			validationError = 'Choose how many switches were modded.';
			return;
		}
		const mods = modsFromDraft(draft);
		if (plan.kind === 'split' && !mods) {
			validationError = 'Add the mods the new switch has.';
			return;
		}
		onSubmit(plan, mods);
	}
</script>

<form class="flex flex-col gap-5" novalidate onsubmit={handleSubmit}>
	<h2 class="heading-lg text-2xl">Mods for {seed.name}</h2>

	<fieldset class="flex flex-col gap-2">
		<legend class="field-label mb-1.5">Which switches</legend>
		{#if available.length === 1 && purchases.length === 1}
			{@const only = available[0]}
			<div class="flex items-center gap-2 text-sm">
				<label for="{uid}-count">How many?</label>
				<input
					id="{uid}-count"
					type="number"
					class="field-input w-24"
					min="0"
					max={only.purchase.quantity}
					step="1"
					aria-describedby={validationError ? validationId : undefined}
					bind:value={counts[only.index]}
				/>
				<span class="text-muted">of {only.purchase.quantity}</span>
			</div>
		{:else}
			<ul class="flex flex-col gap-2">
				{#each purchases as { index, purchase, unavailable } (index)}
					<li
						class="kc-card flex items-center gap-3 p-2 text-sm"
						style:opacity={unavailable ? 0.6 : undefined}
					>
						<div class="min-w-0 flex-1">
							<p class="truncate">{purchaseLabel(purchase, index)}</p>
							{#if unavailable}
								<p class="text-muted text-xs">{unavailable}</p>
							{/if}
						</div>
						{#if !unavailable}
							<input
								type="number"
								class="field-input w-20"
								min="0"
								max={purchase.quantity}
								step="1"
								aria-label="How many from {purchaseLabel(purchase, index)}"
								aria-describedby={validationError ? validationId : undefined}
								name="count-{index}"
								bind:value={counts[index]}
							/>
						{/if}
						<span class="text-muted w-12 shrink-0 text-right">of {purchase.quantity ?? '—'}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<p class="text-muted text-sm" role="status">
			{#if plan.kind === 'update'}
				Saves these mods on this switch{available.length < purchases.length
					? ', including the ones not delivered yet'
					: ''}.
			{:else if plan.kind === 'split'}
				Splits {plan.total} off into a new switch with these mods.
			{/if}
		</p>
	</fieldset>

	<ModsFields bind:draft />

	<section class="flex flex-col gap-2" aria-labelledby="{uid}-builds">
		<h3 id="{uid}-builds" class="field-label">Builds using this switch</h3>
		{#if buildsError}
			<p class="text-muted text-sm">Could not check which builds use this switch.</p>
		{:else if builds === null}
			<p class="text-muted text-sm" role="status">Checking builds&hellip;</p>
		{:else if builds.length === 0}
			<p class="text-muted text-sm">None.</p>
		{:else}
			{#if takenFromBuilds > 0}
				<p class="text-sm">
					Only {seed.availableQuantity} are free, so at least {takenFromBuilds} of the switches being
					modded are in a current build.
				</p>
			{/if}
			<ul class="flex flex-col gap-2">
				{#each builds as affected (affected.build.id)}
					<li class="kc-card p-2 text-sm">
						<p>
							{blockingBuildLabel(affected.build)}
							<span class="text-muted">
								· {affected.count} · {affected.current ? 'Current build' : 'Older build'}
							</span>
						</p>
						<p class="text-muted text-xs">{buildNote(affected)}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if validationError}
		<p id={validationId} class="text-sm" role="alert" style="color: var(--danger)">
			{validationError}
		</p>
	{/if}
	{#if error}
		<p class="text-sm" role="alert" style="color: var(--danger)">{error}</p>
	{/if}

	<div class="mt-2 flex gap-2">
		<button type="submit" class="btn btn-accent" disabled={saving}>
			{saving ? 'Saving…' : 'Save mods'}
		</button>
		<button type="button" class="btn" disabled={saving} onclick={onCancel}>Cancel</button>
	</div>
</form>
