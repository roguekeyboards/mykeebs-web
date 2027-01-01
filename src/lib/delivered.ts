import type { KeycapKit, KeycapSet } from '@roguekeyboards/mykeebs-api-client';

type Ordered = { orderStatus?: string };

// Not everyone tracks orders, so an item with no order status counts as delivered.
export function isDelivered(purchase: Ordered | undefined): boolean {
	const status = purchase?.orderStatus?.trim().toLowerCase() ?? '';
	return status === '' || status === 'delivered';
}

export function anyDelivered(purchases: Ordered[] | undefined): boolean {
	return !purchases?.length || purchases.some(isDelivered);
}

export function deliveredKits(set: KeycapSet): KeycapKit[] {
	return (set.kits ?? []).filter((kit) => isDelivered(kit.purchase));
}

export function hasDeliveredKit(set: KeycapSet): boolean {
	return !set.kits?.length || deliveredKits(set).length > 0;
}
