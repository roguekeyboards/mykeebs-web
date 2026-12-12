import { describe, expect, it } from 'vitest';
import { fieldInvalid } from './form-context.js';

describe('fieldInvalid', () => {
	const failed = { validationError: 'Brand is required.', validationId: 'v' };
	const clean = { validationError: null, validationId: 'v' };

	it('marks an empty required field once the form has failed validation', () => {
		expect(fieldInvalid(failed, true, '  ')).toBe(true);
		expect(fieldInvalid(failed, true, 'GMK')).toBe(false);
	});

	it('leaves optional fields, untried forms and fields outside a form alone', () => {
		expect(fieldInvalid(failed, false, '')).toBe(false);
		expect(fieldInvalid(clean, true, '')).toBe(false);
		expect(fieldInvalid(undefined, true, '')).toBe(false);
	});
});
