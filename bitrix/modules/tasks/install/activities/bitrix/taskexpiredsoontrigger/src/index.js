// @flow
import { Event, Type } from 'main.core';

const FIELD_PERIOD = 'Period';
const FIELD_PERIOD_UNIT = 'PeriodUnit';

/**
 * Keeps the list of numbers the settings form offers in step with the chosen unit: the server draws
 * one list wide enough for every unit, and only the pair of values tells which part of it is allowed.
 *
 * The limits are not written here: they arrive in the settings of the Period property, from the very
 * constants the validation of the node judges by. Without them the renderer leaves the form alone -
 * and so does the server check, which stays the one answer about the range.
 */
export class TaskExpiredSoonTriggerRenderer
{
	#form: ?HTMLFormElement = null;
	#periodField: ?HTMLSelectElement = null;
	#unitField: ?HTMLSelectElement = null;
	/** Numbers as the server drew them, in order: the pool the allowed part of the list is taken from. */
	#periodOptions: Array<HTMLOptionElement> = [];
	#limits: ?{ min: number, maxByUnit: { [string]: number } } = null;
	#applyRangeBound: ?Function = null;

	afterFormRender(form: HTMLFormElement, activityFields: { [string]: any } = {}): void
	{
		this.#form = form;
		this.#limits = this.#readLimits(activityFields);
		this.#periodField = this.#getField(FIELD_PERIOD);
		this.#unitField = this.#getField(FIELD_PERIOD_UNIT);

		if (!this.#limits || !this.#periodField || !this.#unitField)
		{
			return;
		}

		this.#periodOptions = [...this.#periodField.options].filter((option) => option.value !== '');

		this.#applyRangeBound = this.#applyRange.bind(this);
		Event.bind(this.#unitField, 'change', this.#applyRangeBound);

		this.#applyRange();
	}

	destroy(): void
	{
		if (this.#unitField && this.#applyRangeBound)
		{
			Event.unbind(this.#unitField, 'change', this.#applyRangeBound);
		}

		this.#form = null;
		this.#periodField = null;
		this.#unitField = null;
		this.#periodOptions = [];
		this.#applyRangeBound = null;
	}

	#readLimits(activityFields: { [string]: any }): ?{ min: number, maxByUnit: { [string]: number } }
	{
		const settings = activityFields?.[FIELD_PERIOD]?.property?.Settings;
		if (!Type.isPlainObject(settings) || !Type.isPlainObject(settings.MaxValueByUnit))
		{
			return null;
		}

		const maxByUnit = {};
		Object.entries(settings.MaxValueByUnit).forEach(([unit, max]) => {
			const value = Number.parseInt(max, 10);
			if (!Number.isNaN(value))
			{
				maxByUnit[unit] = value;
			}
		});

		const min = Number.parseInt(settings.MinValue, 10);
		if (Number.isNaN(min) || Object.keys(maxByUnit).length === 0)
		{
			return null;
		}

		return { min, maxByUnit };
	}

	#applyRange(): void
	{
		const periodField = this.#periodField;
		if (!periodField || !this.#limits)
		{
			return;
		}

		const { min, maxByUnit } = this.#limits;
		const max = this.#resolveMax(maxByUnit, this.#unitField?.value);
		const previousValue = periodField.value;

		this.#periodOptions.forEach((option) => {
			const value = Number.parseInt(option.value, 10);
			if (Number.isNaN(value) || value < min || value > max)
			{
				option.remove();

				return;
			}

			// Re-adding walks the pool in its own order, so the numbers line up again whatever the
			// previous unit took out of the list.
			periodField.add(option);
		});

		const value = this.#fitToRange(previousValue, min, max);
		periodField.value = value;

		if (value !== previousValue)
		{
			// The panel holds the state of the node by the events of its form, and a value corrected
			// behind the user is a change of the form like any other.
			periodField.dispatchEvent(new window.Event('change', { bubbles: true }));
		}
	}

	/** No unit chosen carries no range of its own, so the whole list the server drew stays offered. */
	#resolveMax(maxByUnit: { [string]: number }, unit: ?string): number
	{
		const known = Type.isStringFilled(unit) ? maxByUnit[unit] : undefined;

		return known === undefined ? Math.max(...Object.values(maxByUnit)) : known;
	}

	/** An empty value stays empty: the field is required, and the check of it belongs to the server. */
	#fitToRange(value: string, min: number, max: number): string
	{
		const number = Number.parseInt(value, 10);
		if (Number.isNaN(number))
		{
			return '';
		}

		return String(Math.min(Math.max(number, min), max));
	}

	#getField(name: string): ?HTMLSelectElement
	{
		const field = this.#form?.elements?.[name];

		return field instanceof HTMLSelectElement ? field : null;
	}
}
