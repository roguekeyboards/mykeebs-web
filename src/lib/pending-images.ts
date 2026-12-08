import { pollWhilePending } from '#lib/moderation-poll.js';

export type PendingImagePollerOptions<T> = {
	key: (item: T) => string;
	hasPending: (item: T) => boolean;
	fetchItem: (id: string) => Promise<T>;
	onFresh: (item: T, id: string) => void;
};

// One poll per item with a pending image. A stopped poll's answer is dropped, which is
// what keeps a check on a replaced photo from landing on the new one: the page runs
// every upload and removal through pause(), which stops the item's poll first.
export function pendingImagePoller<T>({
	key,
	hasPending,
	fetchItem,
	onFresh
}: PendingImagePollerOptions<T>) {
	// A poll stays here once it ends, even after giving up, so sync() doesn't restart it.
	// Only pause() or the item dropping out of the pending set clears it.
	const polls = new Map<string, () => void>();
	const paused = new Map<string, number>();
	let wanted = new Set<string>();

	function start(id: string) {
		let live = true;
		const stopPolling = pollWhilePending(async () => {
			const item = await fetchItem(id);
			if (!live) return false;
			onFresh(item, id);
			return hasPending(item);
		});
		polls.set(id, () => {
			live = false;
			stopPolling();
		});
	}

	function stop(id: string) {
		polls.get(id)?.();
		polls.delete(id);
	}

	return {
		sync(items: readonly T[]) {
			wanted = new Set(items.filter(hasPending).map(key));
			for (const id of [...polls.keys()]) if (!wanted.has(id)) stop(id);
			for (const id of wanted) if (!polls.has(id) && !paused.has(id)) start(id);
		},
		async pause<R>(id: string, task: () => Promise<R>): Promise<R> {
			stop(id);
			paused.set(id, (paused.get(id) ?? 0) + 1);
			try {
				return await task();
			} finally {
				const count = (paused.get(id) ?? 1) - 1;
				if (count > 0) paused.set(id, count);
				else {
					paused.delete(id);
					if (wanted.has(id) && !polls.has(id)) start(id);
				}
			}
		},
		stopAll() {
			for (const id of [...polls.keys()]) stop(id);
			wanted = new Set();
		}
	};
}
