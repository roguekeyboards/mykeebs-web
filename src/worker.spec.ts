import { describe, expect, it, vi } from 'vitest';
import type { PreviewApis } from '#lib/link-preview.js';
import { handle, type Env } from './worker.ts';

const shell = '<html><head></head><body></body></html>';

function env(): Env & { ASSETS: { fetch: ReturnType<typeof vi.fn> } } {
	return {
		ASSETS: {
			fetch: vi.fn(
				async () =>
					new Response(shell, {
						headers: {
							'content-type': 'text/html; charset=utf-8',
							'x-frame-options': 'DENY',
							etag: '"abc"',
							'content-length': String(shell.length)
						}
					})
			)
		},
		PUBLIC_MYKEEBS_API_BASE_PATH: 'https://api.example'
	};
}

const apis = (getProfile: () => Promise<unknown>) =>
	({ profiles: { getProfile: vi.fn(getProfile) } }) as unknown as PreviewApis;

const profile = async () => ({ userId: 'u1', username: 'rogue.serenity', discoverable: true });

describe('worker', () => {
	it('serves the app shell with preview tags, keeping its headers', async () => {
		const e = env();
		const response = await handle(
			new Request('https://mykeebs.info/u/rogue.serenity'),
			e,
			apis(profile)
		);

		expect(e.ASSETS.fetch).toHaveBeenCalledWith(new URL('https://mykeebs.info/'));
		expect(await response.text()).toContain(
			'<meta property="og:title" content="@rogue.serenity" />'
		);
		expect(response.headers.get('x-frame-options')).toBe('DENY');
		expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
		expect(response.headers.has('etag')).toBe(false);
		expect(response.headers.has('content-length')).toBe(false);
	});

	it('serves the plain shell when the API fails', async () => {
		const response = await handle(
			new Request('https://mykeebs.info/u/rogue.serenity'),
			env(),
			apis(async () => {
				throw new Error('down');
			})
		);

		expect(response.status).toBe(200);
		expect(await response.text()).toBe(shell);
	});

	it("doesn't look anything up for a HEAD request", async () => {
		const getProfile = vi.fn(profile);
		const response = await handle(
			new Request('https://mykeebs.info/u/rogue.serenity', { method: 'HEAD' }),
			env(),
			{ profiles: { getProfile } } as unknown as PreviewApis
		);

		expect(response.status).toBe(200);
		expect(getProfile).not.toHaveBeenCalled();
	});
});
