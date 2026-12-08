import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pendingImagePoller } from './pending-images';
import { MODERATION_POLL_DELAYS_MS, MODERATION_POLL_LIMIT_MS } from './moderation-poll';

type Item = { id: string; pending: boolean };

const FIRST_CHECK = MODERATION_POLL_DELAYS_MS[0];

function setup(answer: (id: string) => Promise<Item> = async (id) => ({ id, pending: false })) {
	const fetchItem = vi.fn(answer);
	const onFresh = vi.fn();
	const poller = pendingImagePoller<Item>({
		key: (item) => item.id,
		hasPending: (item) => item.pending,
		fetchItem,
		onFresh
	});
	return { poller, fetchItem, onFresh };
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((r) => (resolve = r));
	return { promise, resolve };
}

const pending = (id: string): Item => ({ id, pending: true });
const settled = (id: string): Item => ({ id, pending: false });

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('pendingImagePoller', () => {
	it('polls each item with a pending image, and only those', async () => {
		const { poller, fetchItem, onFresh } = setup();

		poller.sync([pending('a'), settled('b'), pending('c')]);
		await vi.advanceTimersByTimeAsync(FIRST_CHECK);

		expect(fetchItem.mock.calls.map(([id]) => id)).toEqual(['a', 'c']);
		expect(onFresh).toHaveBeenCalledWith(settled('a'), 'a');
		expect(onFresh).toHaveBeenCalledWith(settled('c'), 'c');
	});

	it('keeps polling while the image is pending, passing on each answer, and stops once it is not', async () => {
		const { poller, fetchItem, onFresh } = setup();
		fetchItem.mockResolvedValueOnce(pending('a'));

		poller.sync([pending('a')]);
		await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);

		expect(fetchItem).toHaveBeenCalledTimes(2);
		expect(onFresh.mock.calls).toEqual([
			[pending('a'), 'a'],
			[settled('a'), 'a']
		]);
	});

	it("doesn't start a second poll for an item already being polled", async () => {
		const { poller, fetchItem } = setup();

		poller.sync([pending('a')]);
		poller.sync([pending('a')]);
		await vi.advanceTimersByTimeAsync(FIRST_CHECK);

		expect(fetchItem).toHaveBeenCalledTimes(1);
	});

	it("doesn't restart a poll that gave up while its image is still pending", async () => {
		const { poller, fetchItem } = setup(async (id) => pending(id));

		poller.sync([pending('a')]);
		await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);
		const calls = fetchItem.mock.calls.length;
		poller.sync([pending('a')]);
		await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);

		expect(fetchItem).toHaveBeenCalledTimes(calls);
	});

	it('stops polling an item that is gone, dropping an answer still on its way', async () => {
		const answer = deferred<Item>();
		const { poller, fetchItem, onFresh } = setup(() => answer.promise);

		poller.sync([pending('a')]);
		await vi.advanceTimersByTimeAsync(FIRST_CHECK);
		poller.sync([]);
		answer.resolve(settled('a'));
		await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);

		expect(onFresh).not.toHaveBeenCalled();
		expect(fetchItem).toHaveBeenCalledTimes(1);
	});

	it('stops everything at stopAll', async () => {
		const { poller, fetchItem } = setup();

		poller.sync([pending('a'), pending('b')]);
		poller.stopAll();
		await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);

		expect(fetchItem).not.toHaveBeenCalled();
	});

	describe('pause', () => {
		it('drops an answer about the photo being replaced, and polls afresh afterwards', async () => {
			const old = deferred<Item>();
			const { poller, fetchItem, onFresh } = setup();
			fetchItem.mockReturnValueOnce(old.promise);
			poller.sync([pending('a')]);
			await vi.advanceTimersByTimeAsync(FIRST_CHECK);

			await poller.pause('a', async () => {
				old.resolve(settled('a'));
				await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);
				poller.sync([pending('a')]);
			});
			expect(onFresh).not.toHaveBeenCalled();
			expect(fetchItem).toHaveBeenCalledTimes(1);

			await vi.advanceTimersByTimeAsync(FIRST_CHECK);
			expect(fetchItem).toHaveBeenCalledTimes(2);
			expect(onFresh).toHaveBeenCalledWith(settled('a'), 'a');
		});

		it('leaves other items polling', async () => {
			const { poller, fetchItem } = setup();
			poller.sync([pending('a'), pending('b')]);

			await poller.pause('a', () => vi.advanceTimersByTimeAsync(FIRST_CHECK));

			expect(fetchItem.mock.calls.map(([id]) => id)).toEqual(['b']);
		});

		it("doesn't poll after a pause when the image is no longer pending", async () => {
			const { poller, fetchItem } = setup();
			poller.sync([pending('a')]);

			await poller.pause('a', async () => poller.sync([settled('a')]));
			await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);

			expect(fetchItem).not.toHaveBeenCalled();
		});

		it('waits for overlapping pauses of one item to finish', async () => {
			const first = deferred<void>();
			const { poller, fetchItem } = setup();
			poller.sync([pending('a')]);

			const firstPause = poller.pause('a', () => first.promise);
			await poller.pause('a', async () => {});
			await vi.advanceTimersByTimeAsync(MODERATION_POLL_LIMIT_MS);
			expect(fetchItem).not.toHaveBeenCalled();

			first.resolve();
			await firstPause;
			await vi.advanceTimersByTimeAsync(FIRST_CHECK);
			expect(fetchItem).toHaveBeenCalledTimes(1);
		});

		it('resumes polling after a failed task, and passes the failure on', async () => {
			const { poller, fetchItem } = setup();
			poller.sync([pending('a')]);

			await expect(
				poller.pause('a', async () => {
					throw new Error('upload failed');
				})
			).rejects.toThrow('upload failed');
			await vi.advanceTimersByTimeAsync(FIRST_CHECK);

			expect(fetchItem).toHaveBeenCalledTimes(1);
		});
	});
});
