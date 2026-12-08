import { pendingImagePoller, type PendingImagePollerOptions } from '#lib/pending-images.js';

/** Call during component init. Polling ends when the component is destroyed. */
export function pollPendingImages<T>(
	options: PendingImagePollerOptions<T>,
	items: () => readonly T[] | undefined
) {
	const poller = pendingImagePoller(options);
	$effect(() => poller.sync(items() ?? []));
	$effect(() => () => poller.stopAll());
	return poller;
}
