import { Dom, Event, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BitrixVue } from 'ui.vue3';

import { TaskNodeActivityApp } from './component/app/app';
import {
	BUTTONS_PROPERTY,
	CHAIN_RULES_PROPERTY,
	CHAIN_SOURCE_PROPERTY,
	DEADLINE_ENABLED_PROPERTY,
	DEADLINE_ENABLED_VALUE,
	DEADLINE_PROPERTY,
	EXECUTORS_PROPERTY,
	FIELDS_MODE_PROPERTY,
	FORM_ROW_TESTID_PREFIX,
	RESPONSE_FIELDS_PROPERTY,
} from './constants';
import { findFormControl, FORM_CONTROLS_KEY, resolveFormControls } from './lib/form-control';
import { createFormState, FORM_STATE_KEY } from './lib/form-state';
import { normalizeSettings } from './lib/settings';
import { parseButtons } from './lib/wire-value';
import { type TaskNodeFormState, type TaskNodeSettings } from './types';

/** The editor asks the applications of the open settings form to leave under this event. */
const UNMOUNT_EVENT = 'BX.Bizproc.Activity.unmount';

const CONTROL_EVENT = 'change';

type MountedApp = {
	provide: (key: string, value: unknown) => unknown,
	mount: (container: HTMLElement) => unknown,
	unmount: () => void,
};

type WatchedControl = {
	control: HTMLSelectElement,
	handler: () => void,
};

export type TaskNodeActivityParameters = {
	/** Values of the properties of the node, as the dialog hands them to the form. */
	currentValues: Record<string, unknown>,
	/** Container of the constructor of every structured property, by the name of the property. */
	domElementIds: Record<string, string>,
	/** Holder of a standard control a constructor shows in place of one of its own, by logical name. */
	controlIds: Record<string, string>,
	runtimeData: Record<string, unknown>,
};

/**
 * The constructors of the structured properties of the node (DTO-01) inside the ordinary settings form
 * of an activity. One application per property: the application owns the hidden input its property is
 * saved through, so a property whose constructor does not exist yet still reaches the form with the
 * value the dialog was opened with. What more than one property is built from - the buttons, the mode of
 * the response fields, the deadline switch - the class keeps in a state of its own and hands to every
 * application. The standard controls the dialog rendered for the constructors are handed over the same
 * way: a control belongs to the form and outlives the constructor that shows it.
 */
export class TaskNodeActivity
{
	#currentValues: Record<string, unknown>;
	#domElementIds: Record<string, string>;
	#controlIds: Record<string, string>;
	#settings: TaskNodeSettings;
	#state: TaskNodeFormState;
	#apps: MountedApp[] = [];
	#watchedControls: WatchedControl[] = [];
	#hiddenRows: HTMLElement[] = [];
	#isMounted: boolean = false;
	#onUnmountRequest: () => void = () => this.unmount();

	constructor(parameters: TaskNodeActivityParameters)
	{
		this.#currentValues = Type.isPlainObject(parameters?.currentValues) ? parameters.currentValues : {};
		this.#domElementIds = Type.isPlainObject(parameters?.domElementIds) ? parameters.domElementIds : {};
		this.#controlIds = Type.isPlainObject(parameters?.controlIds) ? parameters.controlIds : {};
		this.#settings = normalizeSettings(
			Type.isPlainObject(parameters?.runtimeData) ? parameters.runtimeData.taskNodeSettings : null,
		);
		this.#state = createFormState(
			parseButtons(this.#formValue(BUTTONS_PROPERTY), this.#settings),
			this.#formValue(FIELDS_MODE_PROPERTY),
			this.#savedSwitch(DEADLINE_ENABLED_PROPERTY, DEADLINE_ENABLED_VALUE),
			this.#savedSwitch(this.#settings.sequentialProperty, this.#settings.sequentialEnabledValue),
		);
	}

	init(): void
	{
		// before mounting: the applications open at the settings the form actually shows
		this.#watchFormControls();
		// a form without the switch shows the fields of the mode the node was saved with
		this.#applyModeRows();

		const controls = resolveFormControls(this.#controlIds);

		Object.entries(this.#domElementIds).forEach(([property, elementId]: [string, string]) => {
			const container = document.getElementById(elementId);
			if (container === null)
			{
				return;
			}

			const app: MountedApp = BitrixVue.createApp(TaskNodeActivityApp, {
				property,
				value: this.#formValue(property),
				settings: this.#settings,
			});
			app.provide(FORM_STATE_KEY, this.#state);
			app.provide(FORM_CONTROLS_KEY, controls);
			app.mount(container);

			this.#apps.push(app);
		});

		EventEmitter.subscribe(UNMOUNT_EVENT, this.#onUnmountRequest);
		this.#isMounted = true;
	}

	/**
	 * The event asks every constructor of the open form to leave, and the form releases its resources both
	 * on a node switch and on closing, so leaving twice has to be harmless.
	 */
	unmount(): void
	{
		if (!this.#isMounted)
		{
			return;
		}

		this.#isMounted = false;

		EventEmitter.unsubscribe(UNMOUNT_EVENT, this.#onUnmountRequest);

		this.#watchedControls.forEach(({ control, handler }) => {
			Event.unbind(control, CONTROL_EVENT, handler);
		});
		this.#watchedControls = [];

		this.#restoreHiddenRows();

		this.#apps.forEach((app) => app.unmount());
		this.#apps = [];
	}

	/**
	 * The mode of the response fields, the deadline switch and the switch of the sequential mode are
	 * ordinary fields of the form, rendered by the dialog itself, and the constructors only follow what the
	 * author chose there. A form without one of them - a map the activity narrowed down - leaves that
	 * setting at the value the node was saved with.
	 */
	#watchFormControls(): void
	{
		this.#watchControl(FIELDS_MODE_PROPERTY, RESPONSE_FIELDS_PROPERTY, (value: string) => {
			this.#state.fieldsMode = value;
		});
		this.#watchControl(DEADLINE_ENABLED_PROPERTY, DEADLINE_PROPERTY, (value: string) => {
			this.#state.deadlineEnabled = value === DEADLINE_ENABLED_VALUE;
		});
		// which field of the form the mode is switched by is named by the dialog itself (C3)
		this.#watchControl(this.#settings.sequentialProperty, CHAIN_RULES_PROPERTY, (value: string) => {
			this.#state.sequential = value === this.#settings.sequentialEnabledValue;
			this.#applyModeRows();
		});
	}

	#watchControl(property: string, container: string, apply: (value: string) => void): void
	{
		const control = findFormControl(
			document.getElementById(this.#domElementIds[container] ?? ''),
			property,
		);
		if (control === null)
		{
			return;
		}

		const handler = () => apply(control.value);

		apply(control.value);
		Event.bind(control, CONTROL_EVENT, handler);
		this.#watchedControls.push({ control, handler });
	}

	/**
	 * Which field of executors the node reads follows from the mode, so the form shows the one it reads
	 * and hides the other: the sequential node takes the executors of every step from the chain, the
	 * ordinary one from the list. The rows belong to the form, so what was hidden comes back on unmount.
	 */
	#applyModeRows(): void
	{
		this.#restoreHiddenRows();

		const form = this.#formElement();
		if (form === null)
		{
			return;
		}

		const hiddenProperties = this.#state.sequential
			? [EXECUTORS_PROPERTY]
			: [CHAIN_SOURCE_PROPERTY, CHAIN_RULES_PROPERTY]
		;

		hiddenProperties.forEach((property) => {
			const row = form.querySelector<HTMLElement>(
				`[data-testid="${FORM_ROW_TESTID_PREFIX}${property}"]`,
			);
			if (row === null)
			{
				return;
			}

			Dom.style(row, 'display', 'none');
			this.#hiddenRows.push(row);
		});
	}

	#restoreHiddenRows(): void
	{
		this.#hiddenRows.forEach((row) => Dom.style(row, 'display', null));
		this.#hiddenRows = [];
	}

	/**
	 * The form the constructors belong to, looked up the way a control they follow is: through the
	 * container of a property of this very node, so a second form on the page - another node opened next
	 * to this one - cannot be rearranged by this one.
	 */
	#formElement(): HTMLFormElement | null
	{
		const container = document.getElementById(this.#domElementIds[CHAIN_RULES_PROPERTY] ?? '');

		return container?.closest('form') ?? null;
	}

	/**
	 * Whether the node was saved with the setting on. Only needed while the form has no switch of its own:
	 * the property travels as a BOOL, and the dialog hands it over already as one.
	 */
	#savedSwitch(property: string, enabledValue: string): boolean
	{
		const value = this.#currentValues[property];

		return value === true || value === enabledValue;
	}

	/** A node that was never configured has no value at all, and the form gets an empty one. */
	#formValue(property: string): string
	{
		return Type.isStringFilled(this.#currentValues[property])
			? (this.#currentValues[property] as string)
			: ''
		;
	}
}
