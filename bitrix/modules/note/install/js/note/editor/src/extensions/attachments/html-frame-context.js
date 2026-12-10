import { Event, Type } from 'main.core';
import { markRaw, reactive } from 'ui.vue3';

import { HtmlFrameViewport } from '../../services/html-frame-viewport';

type ContextOptions = { createViewport?: () => HtmlFrameViewport, target?: EventTarget };

/**
 * What the HTML frames of one editor share: the viewport that asks for their addresses as they come near
 * the view, and whether something is being dragged over the page. A frame swallows the pointer, so while a
 * block or a file is dragged every frame of the editor hides behind its shield - the drop has to land in
 * the document, not in the page.
 *
 * Taken by the node view of each file block and given back when the view goes; the last one to give it
 * back destroys it.
 */
export class HtmlFrameContext
{
	static #byEditor: WeakMap<Object, HtmlFrameContext> = new WeakMap();

	viewport: HtmlFrameViewport;
	state: { dragging: boolean };
	#users: number = 0;
	#target: EventTarget;

	static acquire(editor: ?Object, options: ContextOptions = {}): HtmlFrameContext
	{
		if (!Type.isObject(editor))
		{
			return new HtmlFrameContext(options);
		}

		let context = HtmlFrameContext.#byEditor.get(editor);
		if (!context)
		{
			context = new HtmlFrameContext(options);
			HtmlFrameContext.#byEditor.set(editor, context);
		}
		context.#users++;

		return context;
	}

	static release(editor: ?Object): void
	{
		const context = Type.isObject(editor) ? HtmlFrameContext.#byEditor.get(editor) : null;
		if (!context)
		{
			return;
		}

		context.#users--;
		if (context.#users <= 0)
		{
			HtmlFrameContext.#byEditor.delete(editor);
			context.destroy();
		}
	}

	static peek(editor: ?Object): ?HtmlFrameContext
	{
		return Type.isObject(editor) ? (HtmlFrameContext.#byEditor.get(editor) ?? null) : null;
	}

	constructor({ createViewport = () => new HtmlFrameViewport(), target = document }: ContextOptions = {})
	{
		this.viewport = createViewport();
		this.state = reactive({ dragging: false });
		this.#target = target;
		Event.bind(this.#target, 'dragstart', this.#onDragStart, true);
		Event.bind(this.#target, 'dragenter', this.#onDragStart, true);
		Event.bind(this.#target, 'dragend', this.#onDragEnd, true);
		Event.bind(this.#target, 'drop', this.#onDragEnd, true);
		// A drag that left the window without a drop sends neither: the next move of the pointer ends it.
		Event.bind(this.#target, 'pointermove', this.#onDragEnd, true);
		// Handed to the blocks as a prop: a reactive proxy around it would break the private fields of the
		// viewport. Only `state` is reactive.
		markRaw(this);
	}

	destroy(): void
	{
		Event.unbind(this.#target, 'dragstart', this.#onDragStart, true);
		Event.unbind(this.#target, 'dragenter', this.#onDragStart, true);
		Event.unbind(this.#target, 'dragend', this.#onDragEnd, true);
		Event.unbind(this.#target, 'drop', this.#onDragEnd, true);
		Event.unbind(this.#target, 'pointermove', this.#onDragEnd, true);
		this.viewport.destroy();
		this.state.dragging = false;
	}

	#onDragStart = (): void => {
		this.state.dragging = true;
	};

	#onDragEnd = (): void => {
		if (this.state.dragging)
		{
			this.state.dragging = false;
		}
	};
}
