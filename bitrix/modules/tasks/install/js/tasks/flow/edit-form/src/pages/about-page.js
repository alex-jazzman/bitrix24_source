import { ajax, Event, Loc, Tag, Type } from 'main.core';
import { TextInput, TextArea, UserSelector } from 'ui.form-elements.view';
import { Tooltip, TooltipTrigger } from 'ui.system.tooltip';
import { Hint } from 'ui.system.hint';
import { Interval, IntervalSelector } from 'tasks.interval-selector';
import { FieldA11y } from '../field-a11y.ts';
import { FormPage } from './form-page';
import { ValueChecker } from '../value-checker';
import { bindFilterNumberInput } from '../bind-filter-number-input';

import type { Flow } from '../edit-form';

type Params = {
	onChangeHandler: Function,
};

export class AboutPage extends FormPage
{
	#params: Params;

	#layout: {
		aboutPageForm: HTMLFormElement,

		flowName: TextInput,
		flowDescription: TextInput,
		taskCreatorsSelector: UserSelector,
		plannedCompletionTime: TextInput,
		plannedCompletionTimeIntervalSelector: IntervalSelector,
		skipWeekends: ValueChecker,
	};

	#flow: Flow;
	#fieldPrefix: string = FieldA11y.createSessionName();
	#fields: {} = {};
	#errors: {} = {};
	#destroyed: boolean = false;
	#tooltips: Tooltip[] = [];
	#intervalChanged: Function;
	#unlock: Function;
	#hint: Hint;
	#submit: Function = (event) => event.preventDefault();

	constructor(params: Params)
	{
		super();
		this.#params = params;
		this.#layout = {};
		this.#flow = {};
	}

	setFlow(flow: Flow): void
	{
		this.#flow = flow;
	}

	getFlowId(): ?number
	{
		return this.#flow.id ?? null;
	}

	getId(): string
	{
		return 'about-flow';
	}

	getTitle(): string
	{
		return Loc.getMessage('TASKS_FLOW_EDIT_FORM_ABOUT_FLOW');
	}

	getRequiredData(): string[]
	{
		return ['name', 'plannedCompletionTime', 'taskCreators'];
	}

	getInitialFocusTarget(): HTMLElement | null
	{
		return !this.#destroyed && !this.#flow.id && this.#layout.flowName?.getValue().trim() === ''
			? this.#layout.flowName.getInputNode() : null;
	}

	getErrorFocusTarget(field: string): HTMLElement | null
	{
		if (this.#destroyed || !Object.hasOwn(this.#errors, field))
		{
			return null;
		}

		return this.#getField(field)?.getInputNode() ?? null;
	}

	#getField(field: string)
	{
		return { name: this.#layout.flowName, plannedCompletionTime: this.#layout.plannedCompletionTime }[field];
	}

	#setError(field: string, message: string): void
	{
		const control = this.#getField(field) ?? this.#layout.taskCreatorsSelector;
		control.setErrors([message]);
		this.#fields[field]?.setError();
		this.#errors[field] = this.getFields()[field];
	}

	showErrors(incorrectData: string[]): void
	{
		const messages = {
			name: 'TASKS_FLOW_EDIT_FORM_FLOW_NAME_ERROR',
			plannedCompletionTime: 'TASKS_FLOW_EDIT_FORM_PLANNED_COMPLETION_TIME_ERROR',
			taskCreators: 'TASKS_FLOW_EDIT_FORM_TASKS_CREATORS_ERROR',
		};
		this.getRequiredData().forEach((field) => {
			if (incorrectData.includes(field))
			{
				this.#setError(field, Loc.getMessage(messages[field]));
			}
		});
	}

	#clearError(field: string): void
	{
		(this.#getField(field) ?? this.#layout.taskCreatorsSelector)?.cleanError();
		this.#fields[field]?.clearError();
		delete this.#errors[field];
	}

	cleanErrors(): void
	{
		Object.keys(this.#errors).forEach((field) => this.#clearError(field));
	}

	update(): void
	{
		const fields = this.getFields();
		Object.keys(this.#errors).forEach((field) => {
			const value = fields[field];
			if (this.#isFilled(field, value) && JSON.stringify(value) !== JSON.stringify(this.#errors[field]))
			{
				this.#clearError(field);
			}
		});
	}

	#isFilled(field: string, value: any): boolean
	{
		if (field === 'plannedCompletionTime')
		{
			return value > 0;
		}

		return value?.length > 0;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}
		this.#destroyed = true;
		if (this.#layout.aboutPageForm)
		{
			Event.unbind(this.#layout.aboutPageForm, 'change', this.#params.onChangeHandler);
			Event.unbind(this.#layout.aboutPageForm, 'submit', this.#submit);
		}
		this.#layout.plannedCompletionTimeIntervalSelector?.unsubscribe('intervalChanged', this.#intervalChanged);
		this.#layout.plannedCompletionTimeIntervalSelector?.destroy?.();
		this.#layout.skipWeekends?.unsubscribe('unlock', this.#unlock);
		this.#tooltips.forEach((tooltip) => tooltip.destroy());
		this.#tooltips = [];
		this.#hint?.destroy();
		this.#layout.taskCreatorsSelector?.getSelector().getDialog().destroy();
		this.cleanErrors();
	}

	getFields(flowData: Flow = {}): Flow
	{
		const plannedCompletionTimeValue = parseInt(this.#layout.plannedCompletionTime?.getValue(), 10);
		const intervalDuration = this.#layout.plannedCompletionTimeIntervalSelector?.getDuration();
		const interval = this.#layout.plannedCompletionTimeIntervalSelector?.getInterval();

		return {
			name: flowData.name ?? this.#layout.flowName?.getValue().trim() ?? '',
			description: flowData.description ?? this.#layout.flowDescription?.getValue() ?? '',
			taskCreators: flowData.taskCreators ?? this.#getTasksCreatorsFromSelector(),
			plannedCompletionTime: flowData.plannedCompletionTime ?? (plannedCompletionTimeValue * intervalDuration || 0),
			matchSchedule: flowData.matchSchedule ?? this.#isShortInterval(interval),
			matchWorkTime: flowData.matchWorkTime ?? (this.#layout.skipWeekends?.isChecked() ?? true),
		};
	}

	#getTasksCreatorsFromSelector()
	{
		let taskCreators = this.#layout.taskCreatorsSelector
			?.getSelector()
			.getTags()
			.map((tag) => [tag.entityId, tag.id])
		;

		if (Type.isUndefined(taskCreators) || taskCreators.length === 0)
		{
			taskCreators = this.#layout.taskCreatorsSelector
				?.getSelector()
				?.getDialog()
				.getPreselectedItems()
			;
		}

		return taskCreators;
	}

	#isShortInterval(interval: Interval): boolean
	{
		const shortIntervals = ['minutes', 'hours'];

		return shortIntervals.includes(interval);
	}

	render(): HTMLElement
	{
		if (this.#layout.aboutPageForm || this.#destroyed)
		{
			return this.#layout.aboutPageForm;
		}

		this.#layout.flowName = new TextInput({
			id: 'tasks-flow-edit-form-field-name',
			inputName: `${this.#fieldPrefix}-name`,
			label: Loc.getMessage('TASKS_FLOW_EDIT_FORM_FLOW_NAME'),
			placeholder: Loc.getMessage('TASKS_FLOW_EDIT_FORM_FLOW_NAME_PLACEHOLDER'),
			value: this.#flow.name,
		});

		this.#layout.flowDescription = new TextArea({
			id: 'tasks-flow-edit-form-field-description',
			inputName: `${this.#fieldPrefix}-description`,
			label: Loc.getMessage('TASKS_FLOW_EDIT_FORM_DESCRIPTION'),
			placeholder: Loc.getMessage('TASKS_FLOW_EDIT_FORM_DESCRIPTION_PLACEHOLDER'),
			value: this.#flow.description,
			resizeOnlyY: true,
		});

		this.#layout.taskCreatorsSelector = new UserSelector({
			id: 'tasks-flow-edit-form-field-creators',
			label: Loc.getMessage('TASKS_FLOW_EDIT_FORM_WHO_CAN_ADD_TASKS'),
			enableDepartments: true,
			values: this.#flow.taskCreators,
			dialogEvents: {
				onLoad: this.onDialogLoad,
			},
		});

		this.#layout.aboutPageForm = Tag.render`
			<form class="tasks-flow__create-about">
				${this.#layout.flowName.render()}
				${this.#layout.flowDescription.render()}
				<div class="tasks-flow__create-separator --empty"></div>
				${this.#layout.taskCreatorsSelector.render()}
				<div class="tasks-flow__create-separator --empty"></div>
				${this.#renderPlannedCompletionTime()}
			</form>
		`;

		this.#bindField('name', this.#layout.flowName, this.#layout.flowName.getInputNode());
		// TextArea exposes its control through getNode(), its getInputNode() is the base null.
		this.#bindField('description', this.#layout.flowDescription, this.#layout.flowDescription.getNode());
		Event.bind(this.#layout.aboutPageForm, 'submit', this.#submit);
		Event.bind(this.#layout.aboutPageForm, 'change', this.#params.onChangeHandler);

		return this.#layout.aboutPageForm;
	}

	focusToEmptyName()
	{
		this.getInitialFocusTarget()?.focus();
	}

	#bindField(field: string, control: TextInput | TextArea, node: HTMLElement): void
	{
		this.#fields[field] = new FieldA11y(node, control.getName(), control.renderErrors());
	}

	#renderPlannedCompletionTime(): HTMLElement
	{
		const value = this.#flow.plannedCompletionTime;
		this.#layout.plannedCompletionTimeIntervalSelector = new IntervalSelector({ value });

		this.#intervalChanged = (event) => {
			if (!this.#destroyed)
			{
				this.#layout.skipWeekends.disable(this.#isShortInterval(event.getData().interval));
			}
		};
		this.#layout.plannedCompletionTimeIntervalSelector.subscribe('intervalChanged', this.#intervalChanged);

		const duration = this.#layout.plannedCompletionTimeIntervalSelector.getDuration();

		const plannedCompletionTimeLabel = Loc.getMessage('TASKS_FLOW_EDIT_FORM_PLANNED_COMPLETION_TIME');
		const hintAction = this.#renderHint();

		this.#layout.plannedCompletionTime = new TextInput({
			id: `${this.#fieldPrefix}-time-wrap`,
			inputName: `${this.#fieldPrefix}-time`,
			label: plannedCompletionTimeLabel,
			placeholder: '5',
			value: String(value / duration || ''),
		});
		this.#bindField(
			'plannedCompletionTime',
			this.#layout.plannedCompletionTime,
			this.#layout.plannedCompletionTime.getInputNode(),
		);

		const maxInt = (2 ** 32) / 2 - 1;
		const monthDuration = 60 * 60 * 24 * 31;

		bindFilterNumberInput({
			input: this.#layout.plannedCompletionTime.getInputNode(),
			max: Math.floor(maxInt / monthDuration),
		});

		const interval = this.#layout.plannedCompletionTimeIntervalSelector.getInterval();
		const isSkipWeekendsDisabled = this.#isShortInterval(interval);

		this.#layout.skipWeekends = new ValueChecker({
			id: 'planned-completion-time-skip-weekends',
			title: Loc.getMessage('TASKS_FLOW_EDIT_FORM_SKIP_WEEKENDS'),
			value: isSkipWeekendsDisabled ? true : this.#flow.id === 0 || this.#flow.matchWorkTime,
			size: 'extra-small',
			isFieldDisabled: isSkipWeekendsDisabled,
		});

		const timeField = this.#layout.plannedCompletionTime.render();
		const root = Tag.render`
			<div data-id="tasks-flow-edit-form-field-planned-time">
				<div class="tasks-flow__create-planned_completion-time">
					${timeField}
					<div class="tasks-flow__create-planned_completion-time-interval">
						${this.#layout.plannedCompletionTimeIntervalSelector.render()}
					</div>
				</div>
				${this.#layout.skipWeekends.render()}
			</div>
		`;

		// Next to the visible label, not inside it: a button within the label would join the field name.
		const timeLabel = timeField.querySelector(`label[for="${this.#layout.plannedCompletionTime.getName()}"]`);
		if (timeLabel)
		{
			timeLabel.after(hintAction);
		}
		else
		{
			root.prepend(hintAction);
		}

		this.#bindSkipWeekendsReason();

		return root;
	}

	#renderHint(): HTMLElement
	{
		this.#hint = new Hint({
			// The filled glyph keeps the size of the former ui.hint and the look of the "?" of Help below the form.
			filled: true,
			ariaLabel: Loc.getMessage('TASKS_FLOW_EDIT_FORM_PLANNED_COMPLETION_TIME_HINT_ARIA'),
			tooltipOptions: {
				content: Loc.getMessage('TASKS_FLOW_EDIT_FORM_PLANNED_COMPLETION_TIME_HINT'),
				maxWidth: 320,
			},
		});

		return this.#hint.render();
	}

	#bindSkipWeekendsReason(): void
	{
		const switcher = this.#layout.skipWeekends.getChecker().switcher;
		const tooltip = new Tooltip({
			target: switcher.getNode(),
			content: Loc.getMessage('TASKS_FLOW_EDIT_FORM_DISABLED_SKIP_WEEKENDS_HINT'),
			trigger: [TooltipTrigger.Hover, TooltipTrigger.Focus],
			events: {
				onShow: (event) => {
					if (this.#destroyed || !switcher.isDisabled())
					{
						event.getTarget().hide();
					}
				},
			},
		});
		this.#unlock = () => tooltip.hide();
		this.#layout.skipWeekends.subscribe('unlock', this.#unlock);
		this.#tooltips.push(tooltip);
	}

	async onContinueClick(flowData: Flow = {}): Promise<boolean>
	{
		// The field, not the sent data, tells whether the reply is stale: a loaded name keeps the spaces at its
		// edges that the value of the field drops.
		const name = this.getFields().name;
		const { data: response } = await ajax.runAction('tasks.flow.Flow.isExists', {
			data: {
				flowData: flowData,
			},
		});

		if (this.#destroyed || name !== this.getFields().name)
		{
			return false;
		}

		if (response.exists)
		{
			this.#setError('name', Loc.getMessage('TASKS_FLOW_EDIT_FORM_FLOW_DUPLICATE_ERROR'));

			return false;
		}

		return true;
	}
}
