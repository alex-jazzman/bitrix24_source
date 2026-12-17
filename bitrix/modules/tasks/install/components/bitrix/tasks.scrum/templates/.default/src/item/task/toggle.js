import {Event, Tag, Text} from 'main.core';
import {EventEmitter} from 'main.core.events';

type Params = {
	visible: boolean
}

export class Toggle extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Item.Toggle');

		this.visible = params.visible;

		this.shown = false;
		this.disabled = false;
		this.showLabel = '';
		this.hideLabel = '';
		this.controlsId = null;
	}

	render(): HTMLElement
	{
		this.node = Tag.render`
			<button
				type="button"
				class="tasks-scrum__item--btn-toggle-tasks --visible"
				data-testid="tasks-scrum-item-subtasks-toggle-btn"
				aria-label="${Text.encode(this.getCurrentLabel())}"
				aria-expanded="${this.isShown() ? 'true' : 'false'}"
				aria-disabled="${this.isDisabled() ? 'true' : 'false'}"
				tabindex="-1"
			></button>
		`;

		this.updateControls();

		Event.bind(this.node, 'click', this.onClick.bind(this));

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	isVisible(): boolean
	{
		return this.visible;
	}

	setLabel(label: string)
	{
		this.setLabels(label, label);
	}

	setLabels(showLabel: string, hideLabel: string)
	{
		this.showLabel = showLabel;
		this.hideLabel = hideLabel;

		if (this.node?.tagName === 'BUTTON')
		{
			this.node.setAttribute('aria-label', this.getCurrentLabel());
		}
	}

	getCurrentLabel(): string
	{
		return this.isShown() ? this.hideLabel : this.showLabel;
	}

	setControls(controlsId: ?string)
	{
		this.controlsId = controlsId;

		this.updateControls();
	}

	updateControls()
	{
		if (this.node?.tagName !== 'BUTTON')
		{
			return;
		}

		if (this.controlsId)
		{
			this.node.setAttribute('aria-controls', this.controlsId);
		}
		else
		{
			this.node.removeAttribute('aria-controls');
		}
	}

	onClick()
	{
		if (this.isDisabled())
		{
			return;
		}

		if (this.isShown())
		{
			this.emit('hide');
		}
		else
		{
			this.emit('show');
		}
	}

	show()
	{
		this.setShown(true);

		this.unDisable();
	}

	hide()
	{
		this.setShown(false);

		this.unDisable();
	}

	beginShow()
	{
		this.setShown(true);
		this.disable();
	}

	beginHide()
	{
		this.setShown(false);
		this.disable();
	}

	setShown(shown: boolean)
	{
		this.shown = shown;

		if (this.node?.tagName === 'BUTTON')
		{
			this.node.setAttribute('aria-expanded', this.isShown() ? 'true' : 'false');
			this.node.setAttribute('aria-label', this.getCurrentLabel());
		}
	}

	isShown(): boolean
	{
		return this.shown;
	}

	isDisabled(): boolean
	{
		return this.disabled;
	}

	disable()
	{
		this.disabled = true;
		this.node?.setAttribute('aria-disabled', 'true');
	}

	unDisable()
	{
		this.disabled = false;
		this.node?.setAttribute('aria-disabled', 'false');
	}
}
