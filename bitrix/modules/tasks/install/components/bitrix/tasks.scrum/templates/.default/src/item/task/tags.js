import {Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from 'main.core.events';

export class Tags extends EventEmitter
{
	constructor(tags?: Array<string>)
	{
		super(tags);

		this.setEventNamespace('BX.Tasks.Scrum.Item.Tags');

		this.tags = (Type.isArray(tags) ? tags : []);

		this.node = [];
	}

	render(): Array<HTMLElement>
	{
		this.node = this.tags.map((tag: string) => {
			const ariaLabel = Loc.getMessage('TASKS_SCRUM_A11Y_TAG_FILTER', { '#tag#': tag });
			const node = Tag.render`
				<button
					type="button"
					class="tasks-scrum__item--hashtag --visible"
					tabindex="-1"
					aria-label="${Text.encode(ariaLabel)}"
				>#${Text.encode(tag)}</button>
			`;

			node.dataset.tagName = tag;

			Event.bind(node, 'click', (event: MouseEvent) => {
				const button = event.currentTarget;

				if (!Type.isElementNode(button))
				{
					return;
				}

				this.emit('click', button.dataset.tagName);
			});

			return node;
		});

		return this.node;
	}

	getNode(): Array<HTMLElement>
	{
		return this.node;
	}

	getNodeByValue(value: string): ?HTMLElement
	{
		return this.node[this.tags.indexOf(value)] ?? null;
	}

	getValue(): Array<string>
	{
		return this.tags;
	}

	isEqualTags(tags: Tags): boolean
	{
		return JSON.stringify(this.getValue()) === JSON.stringify(tags.getValue());
	}
}
