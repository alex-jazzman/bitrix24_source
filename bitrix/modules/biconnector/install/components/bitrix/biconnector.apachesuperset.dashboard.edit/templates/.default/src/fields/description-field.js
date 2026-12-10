import { Dom, Tag, Type } from 'main.core';
import { BasicEditor } from 'ui.text-editor';

export class DescriptionField
{
	#defaultValue: string;
	#fieldNode: ?HTMLElement;
	#editor: ?BasicEditor;

	constructor(defaultValue: string = '')
	{
		this.#defaultValue = Type.isString(defaultValue) ? defaultValue : '';
		this.#fieldNode = null;
		this.#editor = null;
	}

	render(): HTMLElement
	{
		return Tag.render`
			<div
				class="dashboard-description-wrapper dashboard-description-editor"
				id="dashboard-description-field"
			>
			</div>
		`;
	}

	bind(rootNode: HTMLElement, labelId: ?string = null): void
	{
		if (!Type.isDomNode(rootNode))
		{
			return;
		}

		this.#fieldNode = rootNode.querySelector('#dashboard-description-field');
		if (!Type.isDomNode(this.#fieldNode))
		{
			return;
		}

		this.#editor = new BasicEditor({
			content: this.#defaultValue,
			minHeight: 120,
			maxHeight: 360,
			removePlugins: ['BlockToolbar'],
			toolbar: [
				'bold', 'italic', 'underline', 'strikethrough',
				'|',
				'numbered-list', 'bulleted-list',
				'|',
				'link', 'copilot',
			],
		});
		this.#editor.renderTo(this.#fieldNode);
		// The toolbar is shown under the text, so it follows the text in the DOM too: Tab and a screen reader
		// reach it after the field, as it is seen.
		Dom.insertAfter(this.#editor.getToolbarContainer(), this.#editor.getScrollerContainer());

		if (Type.isStringFilled(labelId))
		{
			Dom.attr(this.#editor.getEditableContainer(), 'aria-labelledby', labelId);
		}
	}

	getValue(): string
	{
		return this.#editor?.getText() ?? '';
	}
}
