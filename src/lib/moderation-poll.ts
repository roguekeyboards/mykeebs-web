export const MODERATION_POLL_DELAYS_MS = [3_000, 5_000, 10_000, 20_000, 30_000];
export const MODERATION_POLL_LIMIT_MS = 10 * 60_000;

// `check` resolves true while the image is still pending. A failed check counts as
// pending, so a blip doesn't end the wait. Returns a function that stops polling.
export function pollWhilePending(
	check: () => Promise<boolean>,
	delays = MODERATION_POLL_DELAYS_MS,
	limitMs = MODERATION_POLL_LIMIT_MS
): () => void {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let waited = 0;
	let attempt = 0;

	function schedule() {
		const delay = delays[Math.min(attempt, delays.length - 1)];
		if (waited + delay > limitMs) return;
		waited += delay;
		attempt++;
		timer = setTimeout(async () => {
			const pending = await check().catch(() => true);
			if (pending && !stopped) schedule();
		}, delay);
	}

	schedule();
	return () => {
		stopped = true;
		clearTimeout(timer);
	};
}
