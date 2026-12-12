import { ResponseError } from '@roguekeyboards/mykeebs-api-client';

export function problemError(status: number, body: unknown): ResponseError {
	return new ResponseError(
		new Response(JSON.stringify(body), {
			status,
			headers: { 'Content-Type': 'application/problem+json' }
		})
	);
}

export const conflict = (blockingBuildIds?: string[]) =>
	problemError(409, { status: 409, blocking_build_ids: blockingBuildIds });
