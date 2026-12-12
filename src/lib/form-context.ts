import { getContext, setContext } from 'svelte';

export type FormContext = {
	readonly validationError: string | null;
	readonly validationId: string;
};

const KEY = Symbol('form-context');

export function setFormContext(context: FormContext): void {
	setContext(KEY, context);
}

export function getFormContext(): FormContext | undefined {
	return getContext<FormContext | undefined>(KEY);
}

export function fieldInvalid(
	form: FormContext | undefined,
	required: boolean,
	value: string | undefined
): boolean {
	return required && form?.validationError != null && !value?.trim();
}
