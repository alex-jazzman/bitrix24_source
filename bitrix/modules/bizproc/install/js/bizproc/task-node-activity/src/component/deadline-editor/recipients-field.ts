import { Dom, Event } from 'main.core';
import { inject } from 'ui.vue3';

import { OVERDUE_RECIPIENTS_CONTROL } from '../../constants';
import { FORM_CONTROLS_KEY } from '../../lib/form-control';

const CONTROL_EVENTS: string[] = ['input', 'change'];

type ComponentThis = {
	control: HTMLElement | null,
	field: HTMLTextAreaElement | null,
	onControlChange: () => void,
	$refs: { container: HTMLElement },
	$emit: (event: string, recipients: string) => void,
};

/**
 * The standard control of a user property - employees, groups and roles, a value of the document - as the
 * dialog rendered it into a hidden holder of the form. The node belongs to the application and is only
 * borrowed here: switching the overdue action away and back shows the same control with what was typed
 * into it, and the value the form saves is the one of the control itself.
 */
// @vue/component
export const RecipientsField = {
	name: 'BizprocTaskNodeRecipientsField',
	emits: ['update:recipients'],
	setup(): { control: HTMLElement | null }
	{
		const controls = inject<Record<string, HTMLElement>>(FORM_CONTROLS_KEY, {});

		return { control: controls[OVERDUE_RECIPIENTS_CONTROL] ?? null };
	},
	created(this: ComponentThis): void
	{
		// A node of the form and not a value: kept out of the reactive state, it is moved and not redrawn.
		this.field = null;
	},
	mounted(this: ComponentThis): void
	{
		if (this.control === null)
		{
			return;
		}

		Dom.append(this.control, this.$refs.container);
		Dom.style(this.control, 'display', null);

		// The value selector of the settings panel announces its insertion with an event that does not
		// bubble, so the listener sits on the control itself and not on the container around it.
		const field = this.control.querySelector<HTMLTextAreaElement>('textarea');
		if (field !== null)
		{
			CONTROL_EVENTS.forEach((eventName: string) => {
				Event.bind(field, eventName, this.onControlChange);
			});
		}

		this.field = field;
		this.onControlChange();
	},
	beforeUnmount(this: ComponentThis): void
	{
		const field = this.field;
		if (field !== null)
		{
			CONTROL_EVENTS.forEach((eventName: string) => {
				Event.unbind(field, eventName, this.onControlChange);
			});
			this.field = null;
		}

		// Only the settings of the chosen action travel, so a control the author no longer sees leaves the
		// form together with them. The application keeps the node, and the constructor gets it back as it
		// was left.
		Dom.remove(this.control);
	},
	methods:
	{
		onControlChange(this: ComponentThis): void
		{
			this.$emit('update:recipients', this.field?.value ?? '');
		},
	},
	template: `
		<div ref="container" data-testid="bizproc-task-node-overdue-recipients"></div>
	`,
};
