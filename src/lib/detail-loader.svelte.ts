export type DetailLoader<T> = {
	readonly item: T | null;
	readonly error: string | null;
	readonly loading: boolean;
	readonly open: boolean;
	load(fetch: () => Promise<T | null>): Promise<void>;
	close(): void;
};

export function detailLoader<T>(messages: { failed: string; missing?: string }): DetailLoader<T> {
	let item = $state<T | null>(null);
	let error = $state<string | null>(null);
	let loading = $state(false);
	let token = 0;

	return {
		get item() {
			return item;
		},
		get error() {
			return error;
		},
		get loading() {
			return loading;
		},
		get open() {
			return loading || error !== null || item !== null;
		},
		async load(fetch) {
			const current = ++token;
			item = null;
			error = null;
			loading = true;
			try {
				const found = await fetch();
				if (current !== token) return;
				if (found === null) error = messages.missing ?? messages.failed;
				else item = found;
			} catch {
				if (current === token) error = messages.failed;
			} finally {
				if (current === token) loading = false;
			}
		},
		close() {
			token++;
			item = null;
			error = null;
			loading = false;
		}
	};
}
