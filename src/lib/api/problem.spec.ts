import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResponseError } from '@roguekeyboards/mykeebs-api-client';
import { problemError } from '#lib/test-support/api-errors.js';
import { isProblemResponse, logApiError, problemBody } from './problem.js';

afterEach(() => {
	vi.restoreAllMocks();
});

describe('isProblemResponse', () => {
	it('is true only for application/problem+json', () => {
		const withType = (type: string) => new Response('{}', { headers: { 'Content-Type': type } });
		expect(isProblemResponse(withType('application/problem+json'))).toBe(true);
		expect(isProblemResponse(withType('application/json'))).toBe(false);
	});
});

describe('problemBody', () => {
	it('parses a Problem body into the client model', async () => {
		const err = problemError(409, {
			type: 'https://mykeebs.info/errors/conflict',
			status: 409,
			blocking_build_ids: ['b-1'],
			invalid_params: [{ name: 'keyboard', reason: 'gone' }]
		});

		expect(await problemBody(err)).toMatchObject({
			type: 'https://mykeebs.info/errors/conflict',
			blockingBuildIds: ['b-1'],
			invalidParams: [{ name: 'keyboard', reason: 'gone' }]
		});
	});

	it('leaves the response body readable', async () => {
		const err = problemError(400, { status: 400 });

		await problemBody(err);

		await expect(err.response.json()).resolves.toEqual({ status: 400 });
	});

	it('is null when the status differs from the one asked for', async () => {
		expect(await problemBody(problemError(400, { status: 400 }), 409)).toBeNull();
	});

	it('is null for a body that is not a JSON object, or an error that is not a response', async () => {
		const notJson = new ResponseError(new Response('oops', { status: 500 }));
		expect(await problemBody(notJson)).toBeNull();
		expect(await problemBody(new Error('network'))).toBeNull();
	});
});

describe('logApiError', () => {
	it('logs the status and body of an API error', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});

		await logApiError('updateSwitch', problemError(500, { status: 500 }));

		expect(log).toHaveBeenCalledWith('updateSwitch failed', 500, { status: 500 });
	});

	it('logs any other error as is', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const err = new Error('network');

		await logApiError('updateSwitch', err);

		expect(log).toHaveBeenCalledWith('updateSwitch failed', err);
	});
});
