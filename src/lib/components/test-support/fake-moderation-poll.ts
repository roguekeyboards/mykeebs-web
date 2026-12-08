// Stands in for #lib/moderation-poll.js, so a page test runs each check when it chooses
// instead of waiting out the real delays.
type Poll = { check: () => Promise<boolean>; stopped: boolean };

const polls: Poll[] = [];

export const MODERATION_POLL_DELAYS_MS = [0];
export const MODERATION_POLL_LIMIT_MS = 0;

export function pollWhilePending(check: () => Promise<boolean>): () => void {
	const poll = { check, stopped: false };
	polls.push(poll);
	return () => {
		poll.stopped = true;
	};
}

export function activePolls(): number {
	return polls.filter((poll) => !poll.stopped).length;
}

/** Runs every live poll's check once, ending the polls that come back settled. */
export async function runPollChecks(): Promise<void> {
	await Promise.all(
		polls
			.filter((poll) => !poll.stopped)
			.map(async (poll) => {
				const stillPending = await poll.check().catch(() => true);
				if (!stillPending) poll.stopped = true;
			})
	);
}

/** Ends every live poll as if it had reached its time limit. */
export function giveUpPolls(): void {
	for (const poll of polls) poll.stopped = true;
}

export function resetPolls(): void {
	for (const poll of polls) poll.stopped = true;
	polls.length = 0;
}
