import { hint } from 'ui.vue3.directives.hint';

type HintValue = Readonly<{ text: string }> | null;
type HintBinding = Readonly<{ value: HintValue }>;
type NativeHintBinding = Parameters<typeof hint.updated>[1];

const reasons = new WeakMap<HTMLElement, string | null>();

function toNativeBinding(element: HTMLElement, value: HintValue): NativeHintBinding
{
	// The platform directive unbinds on null, although its public type excludes null.
	if (!value)
	{
		return { value } as unknown as NativeHintBinding;
	}

	const title = element.querySelector<HTMLElement>('.crm-settings-hub-application__setting-field-title-text');

	return {
		value: {
			...value,
			popupOptions: {
				ariaLabel: value.text,
				...(title ? { bindElement: title } : {}),
			},
		},
	} as unknown as NativeHintBinding;
}

export const unavailableHint = {
	mounted(element: HTMLElement, binding: HintBinding): void
	{
		reasons.set(element, binding.value?.text ?? null);
		hint.mounted(element, toNativeBinding(element, binding.value));
	},
	updated(element: HTMLElement, binding: HintBinding): void
	{
		const previousReason = reasons.get(element) ?? null;
		const reason = binding.value?.text ?? null;
		if (previousReason !== reason)
		{
			hint.updated(element, toNativeBinding(element, null));
		}

		reasons.set(element, reason);
		hint.updated(element, toNativeBinding(element, binding.value));
	},
	beforeUnmount(element: HTMLElement): void
	{
		hint.beforeUnmount(element);
		reasons.delete(element);
	},
};
