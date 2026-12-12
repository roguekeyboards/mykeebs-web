<script lang="ts">
	import { untrack } from 'svelte';
	import { todayDateInput } from '#lib/format.js';
	import type { PurchaseDraft } from '#lib/purchases.js';
	import { awaitingDelivery } from '#lib/estimated-delivery.js';
	import EstimatedDeliveryField from '#lib/components/EstimatedDeliveryField.svelte';
	import SelectField from '#lib/components/SelectField.svelte';

	let {
		purchase = $bindable(),
		priceLabel = 'Price',
		priceHint,
		namePrefix = ''
	}: {
		purchase: PurchaseDraft;
		priceLabel?: string;
		priceHint?: string;
		namePrefix?: string;
	} = $props();

	const uid = $props.id();

	let showOrderDate = $derived(
		purchase.orderStatus.trim() !== '' && purchase.orderStatus.trim().toLowerCase() !== 'planned'
	);
	let isDelivered = $derived(purchase.orderStatus.trim().toLowerCase() === 'delivered');
	let awaiting = $derived(awaitingDelivery(purchase.orderStatus));

	// Only clears in response to a status change, never on mount: an existing
	// item may legitimately carry dates its current status wouldn't set.
	let lastOrderStatus = untrack(() => purchase.orderStatus);
	$effect(() => {
		if (purchase.orderStatus === lastOrderStatus) return;
		lastOrderStatus = purchase.orderStatus;
		if (!showOrderDate) purchase.orderDate = '';
		else if (!purchase.orderDate) purchase.orderDate = todayDateInput();
		if (!isDelivered) purchase.deliveryDate = '';
		else if (!purchase.deliveryDate) purchase.deliveryDate = todayDateInput();
		if (!awaiting) purchase.estimatedDeliveryDate = '';
	});
</script>

<SelectField
	label="Vendor"
	name="{namePrefix}vendor"
	category="vendor"
	bind:value={purchase.vendor}
/>
<SelectField
	label="Order status"
	name="{namePrefix}orderStatus"
	category="order_status"
	bind:value={purchase.orderStatus}
/>
<label class="flex flex-col gap-1.5">
	<span class="field-label">{priceLabel}</span>
	<input
		name="{namePrefix}price"
		type="number"
		class="field-input"
		min="0"
		step="0.01"
		aria-describedby={priceHint ? `price-hint-${uid}` : undefined}
		bind:value={purchase.price}
	/>
	{#if priceHint}
		<span id="price-hint-{uid}" class="text-faint text-xs">{priceHint}</span>
	{/if}
</label>
{#if showOrderDate}
	<label class="flex flex-col gap-1.5">
		<span class="field-label">Order date</span>
		<input
			name="{namePrefix}orderDate"
			type="date"
			class="field-input"
			bind:value={purchase.orderDate}
		/>
	</label>
{/if}
{#if awaiting}
	<EstimatedDeliveryField
		bind:value={purchase.estimatedDeliveryDate}
		name="{namePrefix}estimatedDeliveryDate"
	/>
{/if}
{#if isDelivered}
	<label class="flex flex-col gap-1.5">
		<span class="field-label">Delivery date</span>
		<input
			name="{namePrefix}deliveryDate"
			type="date"
			class="field-input"
			bind:value={purchase.deliveryDate}
		/>
	</label>
{/if}
