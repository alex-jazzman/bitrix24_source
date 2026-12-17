// @flow
import { Event, Type } from 'main.core';

const FIELD_PERIOD = 'Period';
const FIELD_PERIOD_UNIT = 'PeriodUnit';
/** The class bizproc.fields marks the carriers of the modes of a field with; the one not chosen is `inert`. */
const MODE_CARRIER_SELECTOR = '.bizproc-fields-mode-carrier';
/** The row bizproc.fields assembles one field into when it draws labels. */
const FIELD_ROW_SELECTOR = '.bizproc-fields-row';

type AfterFormRenderContext = {
	isFieldsFramework: true,
	isActive(): boolean,
	writeFieldValue(fieldName: string, value: string | string[]): boolean,
	applyFieldProperty(fieldName: string, patch: Object): boolean,
};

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
	#context: ?AfterFormRenderContext = null;
	/** Numbers of the Period property as the server drew them: the pool the framework list is narrowed from. */
	#periodPool: { [string]: any } = {};
	#appliedMax: ?number = null;
	#onFormChangeBound: ?Function = null;

	afterFormRender(
		form: HTMLFormElement,
		activityFields: { [string]: any } = {},
		context?: AfterFormRenderContext,
	): void
	{
		this.#form = form;
		this.#context = Type.isObject(context) ? context : null;
		this.#limits = this.#readLimits(activityFields);

		if (this.#context)
		{
			this.#setupFramework(activityFields);

			return;
		}

		this.#setupLegacy();
	}

	#setupLegacy(): void
	{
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

	/**
	 * The fields of bizproc.fields are no native selects: the list is narrowed by a patch of the options of
	 * the Period property, and the value is written through the context, never into the markup of the engine.
	 */
	#setupFramework(activityFields: { [string]: any }): void
	{
		const options = activityFields?.[FIELD_PERIOD]?.property?.Options;
		if (!this.#limits || !this.#context?.isActive() || !Type.isPlainObject(options))
		{
			return;
		}

		this.#periodPool = options;
		this.#onFormChangeBound = this.#onFormChange.bind(this);
		// The fields of bizproc.fields sound their change from their own controls, which they re-render.
		Event.bind(this.#form, 'change', this.#onFormChangeBound);

		this.#applyFrameworkRange();
	}

	#onFormChange(): void
	{
		if (!this.#context?.isActive() || !this.#limits)
		{
			return;
		}

		const max = this.#resolveMax(this.#limits.maxByUnit, this.#readUnit());
		if (max !== this.#appliedMax)
		{
			this.#applyFrameworkRange();
		}
	}

	#applyFrameworkRange(): void
	{
		const context = this.#context;
		if (!context?.isActive() || !this.#limits)
		{
			return;
		}

		// The expression tab is no number to fit, typed into or not: a write of a value would take the field out
		// of its mode. The list stays as it is too - the number put aside behind the tab comes back on the way back
		// to the list only if its option is still there - and nothing counts as applied, so that way back fits it
		// to the unit.
		if (this.#isExpressionMode(FIELD_PERIOD))
		{
			this.#appliedMax = null;

			return;
		}

		const { min, maxByUnit } = this.#limits;
		const max = this.#resolveMax(maxByUnit, this.#readUnit());
		const previousValue = this.#readValue(FIELD_PERIOD);
		// Set before the patch: a re-render of the field may sound a change of the form on its own.
		this.#appliedMax = max;

		const options = {};
		Object.entries(this.#periodPool).forEach(([key, label]) => {
			const value = Number.parseInt(key, 10);
			if (!Number.isNaN(value) && value >= min && value <= max)
			{
				options[key] = label;
			}
		});

		if (!context.applyFieldProperty(FIELD_PERIOD, { Options: options }))
		{
			// A field the engine does not hold (a placeholder drawn by the server) is a native select.
			if (context.isActive() && this.#getField(FIELD_PERIOD))
			{
				this.#applyRangeToPlaceholder();
			}
			else
			{
				// Nothing was narrowed: the next change of the form tries again.
				this.#appliedMax = null;
			}

			return;
		}

		const value = this.#fitToRange(previousValue, min, max);
		if (value !== previousValue && context.isActive() && context.writeFieldValue(FIELD_PERIOD, value))
		{
			// The framework sounds no change for a write of its own, and the panel holds the state of the node
			// by the events of its form: a value corrected behind the user is a change like any other.
			this.#getEnabledInputs(FIELD_PERIOD)
				.find((input) => input.checked)
				?.dispatchEvent(new window.Event('change', { bubbles: true }))
			;
		}
	}

	#applyRangeToPlaceholder(): void
	{
		// The placeholder may be drawn anew by the form, and the select kept from before is then off the page.
		if (!this.#periodField?.isConnected)
		{
			this.#periodField = this.#getField(FIELD_PERIOD);
			this.#periodOptions = [...this.#periodField.options].filter((option) => option.value !== '');
		}

		this.#applyRange();
	}

	/**
	 * A unit given by an expression is unknown here: no unit, and so the whole list stays offered. Short of
	 * an expression typed in, the checked option is the unit even when disabled - the expression tab opened
	 * with nothing in it, or a read-only field, still holds the unit it shows.
	 */
	#readUnit(): string
	{
		if (this.#unitField)
		{
			return this.#unitField.value;
		}

		if (this.#hasExpression(FIELD_PERIOD_UNIT))
		{
			return '';
		}

		return this.#getField(FIELD_PERIOD_UNIT)?.value ?? this.#pickValue(this.#getInputs(FIELD_PERIOD_UNIT));
	}

	/**
	 * The value of a field in both markups: a native select or the checked radio of the framework. In the mode
	 * of an expression the framework leaves the options checked but disabled, and they are no value then.
	 */
	#readValue(name: string): string
	{
		return this.#getField(name)?.value ?? this.#pickValue(this.#getEnabledInputs(name));
	}

	#pickValue(inputs: Array<HTMLInputElement>): string
	{
		const input = inputs.find((item) => !['radio', 'checkbox'].includes(item.type) || item.checked);

		return input?.value ?? '';
	}

	/** Whether the framework field holds an expression: its companion input `<name>_text` is filled. */
	#hasExpression(name: string): boolean
	{
		return this.#getEnabledInputs(`${name}_text`).some((input) => input.value.trim() !== '');
	}

	/**
	 * Whether the expression tab of the framework field is the chosen one, filled or not. The companion
	 * `<name>_text` exists only where the field offers both modes, and the engine marks the carrier of each mode
	 * (the row of the companion, or the companion itself) and makes the one not chosen `inert`. So the nearest
	 * carrier tells the mode whatever the layout; an `inert` above it (a dialog behind a popup, a wrapper of the
	 * form) belongs to no mode. A read-only field is no exception: its companion is `readonly`, and the engine
	 * marks its carriers by the mode it stands in all the same.
	 */
	#isExpressionMode(name: string): boolean
	{
		return this.#getEnabledInputs(`${name}_text`).some((input) => !this.#isInertInField(input));
	}

	#isInertInField(input: HTMLInputElement): boolean
	{
		const inertNode = input.closest('[inert]');
		if (!inertNode)
		{
			return false;
		}

		const modeCarrier = input.closest(MODE_CARRIER_SELECTOR);
		if (modeCarrier)
		{
			return modeCarrier.contains(inertNode);
		}

		// No carrier marked: an `inert` is taken for the mode only inside the row of the field, or else the form.
		const fieldRoot = input.closest(FIELD_ROW_SELECTOR) ?? this.#form;

		return inertNode !== fieldRoot && fieldRoot?.contains(inertNode) === true;
	}

	#getEnabledInputs(name: string): Array<HTMLInputElement>
	{
		return this.#getInputs(name).filter((input) => !input.disabled);
	}

	#getInputs(name: string): Array<HTMLInputElement>
	{
		const form = this.#form;
		if (!form)
		{
			return [];
		}

		return [...form.querySelectorAll(`input[name="${CSS.escape(name)}"]`)];
	}

	destroy(): void
	{
		if (this.#unitField && this.#applyRangeBound)
		{
			Event.unbind(this.#unitField, 'change', this.#applyRangeBound);
		}

		if (this.#form && this.#onFormChangeBound)
		{
			Event.unbind(this.#form, 'change', this.#onFormChangeBound);
		}

		this.#onFormChangeBound = null;
		this.#context = null;
		this.#periodPool = {};
		this.#appliedMax = null;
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

		// No prototype: the unit is a key taken from the form, and `constructor` must name no maximum.
		const maxByUnit: { [string]: number } = Object.create(null);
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
		const max = this.#resolveMax(maxByUnit, this.#readUnit());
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

	/**
	 * No unit chosen, or one the settings give no maximum of, carries no upper bound of its own: the whole list
	 * the server drew stays offered from the minimum up, and no number is cut down.
	 */
	#resolveMax(maxByUnit: { [string]: number }, unit: ?string): number
	{
		const known = Type.isStringFilled(unit) ? maxByUnit[unit] : undefined;

		return known === undefined ? Number.POSITIVE_INFINITY : known;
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
