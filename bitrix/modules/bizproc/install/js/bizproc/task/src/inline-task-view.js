import { Tag, Dom, Event, Type, Text, Loc } from 'main.core';
import { Button, ButtonSize } from 'ui.buttons';

import { UserId } from 'bizproc.types';

import { taskButtonAirAppearance } from './air-button-style';
import { taskButtonPaletteClass } from './button-appearance';
import { Task, UserStatus, TaskButton } from './task';

import './css/air.css';

export class InlineTaskView
{
	#task: Task;
	#responsibleUser: ?{ id: number, status: UserStatus };
	#useAirDesign: boolean;
	#onDefaultButtonClick: ?(event: MouseEvent, node: HTMLElement) => void;

	constructor(options: {
		task: Task,
		responsibleUser?: UserId;
		useAirDesign?: boolean,
		onDefaultButtonClick?: (event: MouseEvent, node: HTMLElement) => void,
	})
	{
		this.#task = options.task;
		this.#useAirDesign = options.useAirDesign === true;
		this.#onDefaultButtonClick = (
			Type.isFunction(options.onDefaultButtonClick) ? options.onDefaultButtonClick : null
		);
		this.setResponsibleUser(options.responsibleUser);
	}

	setResponsibleUser(userId: UserId): InlineTaskView
	{
		if (Type.isNumber(userId))
		{
			this.#responsibleUser = this.#task.users.find((user) => user.id === userId);
		}

		return this;
	}

	render(): ?HTMLElement
	{
		if (this.#useAirDesign)
		{
			return this.#renderAir();
		}

		if (!this.#task.isInline())
		{
			return this.#renderDefaultTaskButton();
		}

		if (Type.isArrayFilled(this.#task.controls.buttons))
		{
			return this.#renderTaskButtons();
		}

		return null;
	}

	renderTaskAnchor(): HTMLElement
	{
		return Tag.render`
			<a href="${Text.encode(this.#task.url || '#')}"></a>
		`;
	}

	#renderTaskButtons(): HTMLElement
	{
		const buttonsPanel = Tag.render`<div class="bp-btn-panel-block"></div>`;

		const taskButtons = this.#task.controls.buttons;

		if (!Type.isArray(taskButtons))
		{
			return buttonsPanel;
		}

		for (const button of taskButtons)
		{
			let renderedButton = null;
			if (!Object.hasOwn(button, 'default'))
			{
				renderedButton = this.#renderTaskButton(button);
			}
			else if (button.default === true)
			{
				renderedButton = this.#renderDefaultTaskButton();
			}

			if (Type.isDomNode(renderedButton))
			{
				Dom.append(renderedButton, buttonsPanel);
			}
		}

		return buttonsPanel;
	}

	#renderTaskButton(button: TaskButton): HTMLElement
	{
		const paletteClass = taskButtonPaletteClass(button);
		const encodedText = Text.encode(button.TEXT);

		const renderedButton = Tag.render`
			<div
				class="ui-btn ui-btn-round ui-btn-xs ui-btn-no-caps ${paletteClass}"
				title="${encodedText}"
			>
				<div class="ui-btn-text">${encodedText}</div>
			</div>
		`;

		if (Type.isFunction(button.onclick))
		{
			Event.bind(renderedButton, 'click', button.onclick.bind(renderedButton));
		}

		return renderedButton;
	}

	#renderDefaultTaskButton(): ?HTMLElement
	{
		const anchor = this.renderTaskAnchor();

		if (Type.isDomNode(anchor))
		{
			Dom.addClass(anchor, ['ui-btn', 'ui-btn-primary', 'ui-btn-round', 'ui-btn-xs', 'ui-btn-no-caps']);
			const buttonText = Loc.getMessage('BIZPROC_TASK_DEFAULT_TASK_BUTTON');
			anchor.innerText = buttonText;

			return Tag.render`
				<div class="bp-btn-panel-block" title="${Text.encode(buttonText)}">
					${anchor}
				</div>
			`;
		}

		return null;
	}

	#renderAir(): ?HTMLElement
	{
		if (!this.#task.isInline())
		{
			return this.#renderAirPanel([this.#renderAirDefaultTaskButton()]);
		}

		const taskButtons = this.#task.controls.buttons;
		if (!Type.isArrayFilled(taskButtons))
		{
			return null;
		}

		const renderedButtons = taskButtons.map((button) => {
			if (!Object.hasOwn(button, 'default'))
			{
				return this.#renderAirTaskButton(button);
			}

			return button.default === true ? this.#renderAirDefaultTaskButton() : null;
		});

		return this.#renderAirPanel(renderedButtons.filter((button) => Type.isDomNode(button)));
	}

	#renderAirPanel(buttons: Array<HTMLElement>): HTMLElement
	{
		const buttonsPanel = Tag.render`<div class="bp-btn-panel-block --air"></div>`;
		for (const button of buttons)
		{
			Dom.append(button, buttonsPanel);
		}

		return buttonsPanel;
	}

	#renderAirTaskButton(button: TaskButton): HTMLElement
	{
		const { style, icon } = taskButtonAirAppearance(button);
		const text = Type.isString(button.TEXT) ? button.TEXT : '';

		return new Button({
			useAirDesign: true,
			style,
			icon,
			size: ButtonSize.EXTRA_SMALL,
			text,
			props: {
				type: 'button',
				title: text,
				'aria-label': text,
			},
			// the handler sees the same context as on the legacy button: the node and the event
			onclick: Type.isFunction(button.onclick)
				? (airButton: Button, event: MouseEvent) => button.onclick.call(airButton.getContainer(), event)
				: null,
		}).render();
	}

	#renderAirDefaultTaskButton(): HTMLElement
	{
		const text = Loc.getMessage('BIZPROC_TASK_DEFAULT_TASK_BUTTON');
		const onDefaultButtonClick = this.#onDefaultButtonClick;

		return new Button({
			useAirDesign: true,
			...taskButtonAirAppearance({ default: true }),
			size: ButtonSize.EXTRA_SMALL,
			text,
			link: this.#task.url || '#',
			props: {
				title: text,
			},
			// the caller opens the task its own way, the link stays for a new tab and the context menu
			onclick: onDefaultButtonClick
				? (airButton: Button, event: MouseEvent) => {
					event.preventDefault();
					onDefaultButtonClick(event, airButton.getContainer());
				}
				: null,
		}).render();
	}
}
