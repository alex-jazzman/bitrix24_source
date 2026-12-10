import { Dom, Event, Type } from 'main.core';
import { evaluateVisibility, type VisibilityState } from './evaluator';

export type ActivityField = {
	property?: { Visibility?: unknown, Hidden?: boolean },
	meta?: { settingKey?: string, visibilityValues?: Record<string, unknown>, visibilityActive?: boolean },
};

export type VisibilityControllerOptions = {
	form: HTMLElement,
	activityFields: ActivityField[],
	getCurrentValue: (propertyKey: string, fieldName: string) => unknown,
	resolveElement: (settingKey: string) => HTMLElement | null,
	onKnownState?: (settingKey: string, state: 'visible' | 'hidden') => void,
};

export class VisibilityController
{
	#options: VisibilityControllerOptions;
	#lastKnown = new Map<string, VisibilityState>();
	#initialDisplay = new Map<HTMLElement, string>();
	#destroyed = false;

	constructor(options: VisibilityControllerOptions)
	{
		this.#options = options;
		Event.bind(options.form, 'change', this.#onChange);
		Event.bind(options.form, 'input', this.#onChange);
	}

	refresh(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		for (const field of this.#options.activityFields)
		{
			const { property, meta } = field;
			if (meta?.visibilityActive !== true || !meta.settingKey || !property
				|| !Object.hasOwn(property, 'Visibility'))
			{
				continue;
			}
			const state = evaluateVisibility(property.Visibility, this.#getValues(field));
			if (state === 'unknown')
			{
				continue;
			}
			this.#applyKnownState(meta.settingKey, property.Hidden === true ? 'hidden' : state);
		}
	}

	#applyKnownState(settingKey: string, state: 'visible' | 'hidden'): void
	{
		const element = this.#options.resolveElement(settingKey);
		if (element && this.#options.form.contains(element)
			&& element.closest('form') === this.#options.form.closest('form'))
		{
			if (!this.#initialDisplay.has(element))
			{
				const display = Dom.style(element, 'display') as string;
				this.#initialDisplay.set(element, display === 'none' ? '' : display);
			}
			Dom.style(element, 'display', state === 'hidden' ? 'none' : this.#initialDisplay.get(element));
		}
		this.#lastKnown.set(settingKey, state);
		this.#options.onKnownState?.(settingKey, state);
	}

	destroy(): void
	{
		Event.unbind(this.#options.form, 'change', this.#onChange);
		Event.unbind(this.#options.form, 'input', this.#onChange);
		this.#lastKnown.clear();
		this.#initialDisplay.clear();
		this.#destroyed = true;
	}

	#getValues(field: ActivityField): Record<string, unknown>
	{
		const values = { ...field.meta?.visibilityValues };
		const visibility = field.property?.Visibility;
		if (visibility === null || !Type.isObject(visibility) || Array.isArray(visibility))
		{
			return values;
		}
		const inputs = (visibility as Record<string, unknown>).Inputs;
		if (inputs === null || !Type.isObject(inputs) || Array.isArray(inputs))
		{
			return values;
		}

		for (const [key, input] of Object.entries(inputs))
		{
			if (input !== null && Type.isObject(input) && !Array.isArray(input))
			{
				this.#putCurrentValue(values, key, input as Record<string, unknown>);
			}
		}

		return values;
	}

	#putCurrentValue(values: Record<string, unknown>, key: string, input: Record<string, unknown>): void
	{
		if (!Type.isString(input.FieldName))
		{
			return;
		}
		const value = this.#options.getCurrentValue(key, input.FieldName);
		if (value === '' && input.Kind === 'enum' && Array.isArray(input.Allowed) && !input.Allowed.includes(''))
		{
			// the evaluator falls back to Default only when the key is absent
			Reflect.deleteProperty(values, key);
		}
		else if (value !== undefined)
		{
			Object.defineProperty(values, key, { value, enumerable: true, configurable: true });
		}
	}

	#onChange = (event: globalThis.Event): void => {
		const target = event.target;
		if (target instanceof Element && target.closest('form') !== this.#options.form.closest('form'))
		{
			return;
		}
		this.refresh();
	};
}
