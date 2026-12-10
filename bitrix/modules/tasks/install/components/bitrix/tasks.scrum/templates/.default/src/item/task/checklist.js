import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from "main.core.events";

type Params = {
	complete: number,
	all: number
}

export class Checklist extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Item.Checklist');

		this.complete = (Type.isInteger(params.complete) ? parseInt(params.complete, 10) : 0);
		this.all = (Type.isInteger(params.all) ? parseInt(params.all, 10) : 0);

		this.value = `${this.complete}/${this.all}`;

		this.node = null;
	}

	render(): HTMLElement
	{
		const uiClasses = 'ui-label ui-label-sm ui-label-light';
		const ariaLabel = Loc.getMessage('TASKS_SCRUM_A11Y_CHECKLIST_LABEL', {'#value#': this.value});

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--entity-tasks ${this.all ? '--visible' : ''} ${uiClasses}"
				tabindex="-1"
				aria-label="${Text.encode(ariaLabel)}"
			>
				${this.value}
			</button>
		`;

		Event.bind(this.node, 'click', this.onClick.bind(this));

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	getValue(): string
	{
		return this.value;
	}

	getComplete(): number
	{
		return this.complete;
	}

	getAll(): number
	{
		return this.all;
	}

	update(params: Params)
	{
		const complete = (Type.isInteger(params.complete) ? parseInt(params.complete, 10) : 0);
		const all = (Type.isInteger(params.all) ? parseInt(params.all, 10) : 0);
		const value = `${complete}/${all}`;
		const node = this.getNode();
		if (!node)
		{
			this.complete = complete;
			this.all = all;
			this.value = value;

			return;
		}

		if (document.activeElement === node && !all)
		{
			node.closest('.tasks-scrum__item')?.focus();
		}

		this.complete = complete;
		this.all = all;
		this.value = value;

		Dom.attr(node, 'aria-label', Loc.getMessage('TASKS_SCRUM_A11Y_CHECKLIST_LABEL', {
			'#value#': this.value,
		}));
		if (this.all)
		{
			Dom.addClass(node, '--visible');
		}
		else
		{
			Dom.removeClass(node, '--visible');
		}
		node.textContent = this.value;
	}

	onClick()
	{
		this.emit('click');
	}
}
