import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from 'main.core.events';

export type TaskCounter = {
	color: string,
	value: number
}

export class Comments extends EventEmitter
{
	constructor(taskCounter?: TaskCounter)
	{
		super(taskCounter);

		this.setEventNamespace('BX.Tasks.Scrum.Item.Comments');

		if (Type.isUndefined(taskCounter) || Type.isNull(taskCounter))
		{
			taskCounter = {
				color: '',
				value: 0
			};
		}

		this.taskCounter = taskCounter;

		this.node = null;
	}

	render(): HTMLElement
	{
		const counterValue = parseInt(this.taskCounter.value, 10);
		const ariaLabel = Loc.getMessage('TASKS_SCRUM_A11Y_COMMENTS_LABEL', {'#value#': counterValue});

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--comment-counter ${this.taskCounter.value ? '--visible' : ''}"
				tabindex="-1"
				aria-label="${Text.encode(ariaLabel)}"
			>
				<span class='ui-counter ${this.taskCounter.color}'>
					<span class='ui-counter-inner'>${counterValue}</span>
				</span>
			</button>
		`;

		Event.bind(this.node, 'click', this.onClick.bind(this));

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	getValue(): TaskCounter
	{
		return this.taskCounter;
	}

	update(taskCounter?: TaskCounter)
	{
		if (Type.isUndefined(taskCounter) || Type.isNull(taskCounter))
		{
			taskCounter = {
				color: '',
				value: 0
			};
		}

		const node = this.getNode();
		if (!node)
		{
			this.taskCounter = taskCounter;

			return;
		}

		const counterValue = parseInt(taskCounter.value, 10);
		if (document.activeElement === node && !counterValue)
		{
			node.closest('.tasks-scrum__item')?.focus();
		}

		const counterNode = node.querySelector('.ui-counter');
		if (this.taskCounter.color)
		{
			Dom.removeClass(counterNode, this.taskCounter.color);
		}
		if (taskCounter.color)
		{
			Dom.addClass(counterNode, taskCounter.color);
		}

		this.taskCounter = taskCounter;

		Dom.attr(node, 'aria-label', Loc.getMessage('TASKS_SCRUM_A11Y_COMMENTS_LABEL', {
			'#value#': counterValue,
		}));
		if (counterValue)
		{
			Dom.addClass(node, '--visible');
		}
		else
		{
			Dom.removeClass(node, '--visible');
		}
		counterNode.querySelector('.ui-counter-inner').textContent = counterValue;
	}

	onClick()
	{
		this.emit('click');
	}
}
