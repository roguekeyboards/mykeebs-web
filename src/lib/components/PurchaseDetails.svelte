<script lang="ts">
	import { formatDate, formatPrice } from '#lib/format.js';
	import type { BulkPurchase, Purchase } from '@roguekeyboards/mykeebs-api-client';
	import { awaitingDelivery, formatEstimate } from '#lib/estimated-delivery.js';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';

	let {
		purchase,
		showPrice,
		priceLabel = 'Price'
	}: {
		purchase: Purchase | BulkPurchase | undefined;
		showPrice: boolean;
		priceLabel?: string;
	} = $props();
</script>

{#if purchase}
	{#if purchase.orderStatus}
		<span class="mt-2 inline-block">
			<OrderStatusBadge status={purchase.orderStatus} showLabel />
		</span>
	{/if}
	<dl class="spec-list mt-4">
		{#if purchase.vendor}
			<div class="spec-row">
				<dt>Vendor</dt>
				<dd>{purchase.vendor}</dd>
			</div>
		{/if}
		{#if 'quantity' in purchase}
			<div class="spec-row">
				<dt>Quantity</dt>
				<dd>{purchase.quantity}</dd>
			</div>
		{/if}
		{#if showPrice && formatPrice(purchase.price, purchase.currency)}
			<div class="spec-row">
				<dt>{priceLabel}</dt>
				<dd>{formatPrice(purchase.price, purchase.currency)}</dd>
			</div>
		{/if}
		{#if formatDate(purchase.orderDate)}
			<div class="spec-row">
				<dt>Ordered</dt>
				<dd>{formatDate(purchase.orderDate)}</dd>
			</div>
		{/if}
		{#if awaitingDelivery(purchase.orderStatus) && formatEstimate(purchase.estimatedDeliveryDate)}
			<div class="spec-row">
				<dt>Estimated delivery</dt>
				<dd>{formatEstimate(purchase.estimatedDeliveryDate)}</dd>
			</div>
		{/if}
		{#if formatDate(purchase.deliveryDate)}
			<div class="spec-row">
				<dt>Delivered</dt>
				<dd>{formatDate(purchase.deliveryDate)}</dd>
			</div>
		{/if}
	</dl>
{/if}
