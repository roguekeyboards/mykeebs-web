import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pollWhilePending } from './moderation-poll';

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('pollWhilePending', () => {
	it('checks after each delay, holding at the last one', async () => {
		const check = vi.fn(async () => true);
		pollWhilePending(check, [1_000, 2_000], 60_000);

		await vi.advanceTimersByTimeAsync(999);
		expect(check).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(check).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(check).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(check).toHaveBeenCalledTimes(3);
	});

	it('stops once the image is no longer pending', async () => {
		const check = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false);
		pollWhilePending(check, [1_000], 60_000);

		await vi.advanceTimersByTimeAsync(10_000);

		expect(check).toHaveBeenCalledTimes(2);
	});

	it('keeps going after a failed check', async () => {
		const check = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValue(false);
		pollWhilePending(check, [1_000], 60_000);

		await vi.advanceTimersByTimeAsync(10_000);

		expect(check).toHaveBeenCalledTimes(2);
	});

	it('gives up at the limit', async () => {
		const check = vi.fn(async () => true);
		pollWhilePending(check, [1_000], 3_500);

		await vi.advanceTimersByTimeAsync(60_000);

		expect(check).toHaveBeenCalledTimes(3);
	});

	it('stops when told to, including during a check', async () => {
		let finish: (pending: boolean) => void = () => {};
		const check = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
		const stop = pollWhilePending(check, [1_000], 60_000);

		await vi.advanceTimersByTimeAsync(1_000);
		stop();
		finish(true);
		await vi.advanceTimersByTimeAsync(10_000);

		expect(check).toHaveBeenCalledTimes(1);
	});
});
