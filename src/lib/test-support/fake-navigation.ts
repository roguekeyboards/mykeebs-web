import { vi } from 'vitest';
import { replaceState as fakeReplaceState } from '#lib/test-support/fake-page.svelte.js';

export const replaceState = vi.fn(fakeReplaceState);
