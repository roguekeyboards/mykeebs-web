<script lang="ts">
	import { formatDate, formatPrice } from '#lib/format.js';
	import type { BulkPurchase, Purchase } from '@roguekeyboards/mykeebs-api-client';
	import { awaitingDelivery, formatEstimate } from '#lib/estimated-delivery.js';
	import OrderStatusBadge from '#lib/components/OrderStatusBadge.svelte';
	import SpecList from '#lib/components/SpecList.svelte';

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
	<SpecList
		class="mt-4"
		rows={[
			['Vendor', purchase.vendor],
			['Quantity', 'quantity' in purchase ? purchase.quantity : undefined],
			[priceLabel, showPrice ? formatPrice(purchase.price, purchase.currency) : undefined],
			['Ordered', formatDate(purchase.orderDate)],
			[
				'Estimated delivery',
				awaitingDelivery(purchase.orderStatus)
					? formatEstimate(purchase.estimatedDeliveryDate)
					: undefined
			],
			['Delivered', formatDate(purchase.deliveryDate)]
		]}
	/>
{/if}
