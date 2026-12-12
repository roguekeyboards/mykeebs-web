import { ProblemFromJSON, ResponseError, type Problem } from '@roguekeyboards/mykeebs-api-client';

export function isProblemResponse(response: Response): boolean {
	return response.headers.get('Content-Type')?.includes('application/problem+json') ?? false;
}

async function jsonBody(err: ResponseError): Promise<unknown> {
	return err.response
		.clone()
		.json()
		.catch(() => null);
}

export async function problemBody(err: unknown, status?: number): Promise<Problem | null> {
	if (!(err instanceof ResponseError)) return null;
	if (status !== undefined && err.response.status !== status) return null;
	const body = await jsonBody(err);
	return body && typeof body === 'object' ? ProblemFromJSON(body) : null;
}

export async function logApiError(operation: string, err: unknown): Promise<void> {
	if (err instanceof ResponseError) {
		console.error(`${operation} failed`, err.response.status, await jsonBody(err));
	} else {
		console.error(`${operation} failed`, err);
	}
}
