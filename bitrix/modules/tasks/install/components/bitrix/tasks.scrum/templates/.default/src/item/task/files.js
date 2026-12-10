import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from 'main.core.events';

export class Files extends EventEmitter
{
	constructor(count: number)
	{
		super(count);

		this.setEventNamespace('BX.Tasks.Scrum.Item.Files');

		this.value = (Type.isInteger(count) ? parseInt(count, 10) : 0);

		this.node = null;
	}

	render(): HTMLElement
	{
		const uiClasses = 'ui-label ui-label-sm ui-label-light';
		const ariaLabel = Loc.getMessage('TASKS_SCRUM_A11Y_ATTACHMENTS_LABEL', {'#value#': this.value});

		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--attachment-counter ${this.value ? '--visible' : ''} ${uiClasses}"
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

	update(count: number)
	{
		const value = (Type.isInteger(count) ? parseInt(count, 10) : 0);
		const node = this.getNode();
		if (!node)
		{
			this.value = value;

			return;
		}

		if (document.activeElement === node && !value)
		{
			node.closest('.tasks-scrum__item')?.focus();
		}

		this.value = value;

		Dom.attr(node, 'aria-label', Loc.getMessage('TASKS_SCRUM_A11Y_ATTACHMENTS_LABEL', {
			'#value#': this.value,
		}));
		if (this.value)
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
