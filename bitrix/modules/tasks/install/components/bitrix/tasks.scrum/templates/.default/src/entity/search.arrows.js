import {Dom, Event, Loc, Tag, Text} from 'main.core';
import {EventEmitter} from 'main.core.events';
import {LiveAnnouncer} from 'ui.a11y';

import {Item} from '../item/item';

import '../css/search.arrows.css';

type Params = {
	currentPosition: number,
	list: Set<Item>
}

export class SearchArrows extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.SearchArrows');

		this.list = params.list;

		this.currentPosition = parseInt(params.currentPosition, 10);

		this.node = null;
		this.closeButton = null;
		this.previousButton = null;
		this.nextButton = null;
		this.positionNode = null;

		this.announcer = null;
		this.activated = false;

		this.handlers = {
			close: this.onClose.bind(this),
			prev: this.onPrev.bind(this),
			next: this.onNext.bind(this),
			keyDown: this.onKeyDown.bind(this),
		};
	}

	render(): HTMLElement
	{
		this.node = Tag.render`
			<div
				class="tasks-scrum__item--nav-linked tasks-scrum__scope"
				role="group"
				aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASKS_NAVIGATION_LABEL'))}"
			>
				<button
					type="button"
					class="tasks-scrum__item--nav-linked-close"
					aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_CLOSE'))}"
				></button>
				<div class="tasks-scrum__item--nav-linked-block">
					<button
						type="button"
						class="tasks-scrum__item--nav-linked-prev"
						aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_PREVIOUS'))}"
					></button>
					<div class="tasks-scrum__item--nav-linked-num-container --visible" aria-hidden="true">
						<div class="tasks-scrum__item--nav-linked-num">${this.currentPosition}/${this.list.size}</div>
					</div>
					<button
						type="button"
						class="tasks-scrum__item--nav-linked-next"
						aria-label="${Text.encode(Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_NEXT'))}"
					></button>
				</div>
			</div>
		`;

		this.closeButton = this.node.querySelector('.tasks-scrum__item--nav-linked-close');
		this.previousButton = this.node.querySelector('.tasks-scrum__item--nav-linked-prev');
		this.nextButton = this.node.querySelector('.tasks-scrum__item--nav-linked-next');
		this.positionNode = this.node.querySelector('.tasks-scrum__item--nav-linked-num');

		Event.bind(this.closeButton, 'click', this.handlers.close);
		Event.bind(this.previousButton, 'click', this.handlers.prev);
		Event.bind(this.nextButton, 'click', this.handlers.next);
		Event.bind(this.node, 'keydown', this.handlers.keyDown);

		return this.node;
	}

	/**
	 * Entry into the mode: the close button takes focus even when the mode was opened by pointer,
	 * because the widget is the last node of the body and a keyboard user would otherwise reach it
	 * only by walking the whole page.
	 */
	activate()
	{
		if (this.activated || !this.node || !this.node.isConnected)
		{
			return;
		}

		this.activated = true;

		this.closeButton.focus({preventScroll: true});

		this.announcePosition();
	}

	getNode(): HTMLElement
	{
		return this.node;
	}

	updateCurrentPosition(value: number)
	{
		const position = parseInt(value, 10);

		if (!this.node || position === this.currentPosition)
		{
			return;
		}

		this.currentPosition = position;

		this.positionNode.textContent = `${this.currentPosition}/${this.list.size}`;

		this.announcePosition();
	}

	remove()
	{
		if (!this.node)
		{
			return;
		}

		Event.unbind(this.closeButton, 'click', this.handlers.close);
		Event.unbind(this.previousButton, 'click', this.handlers.prev);
		Event.unbind(this.nextButton, 'click', this.handlers.next);
		Event.unbind(this.node, 'keydown', this.handlers.keyDown);

		Dom.remove(this.node);

		this.node = null;
		this.closeButton = null;
		this.previousButton = null;
		this.nextButton = null;
		this.positionNode = null;

		if (this.announcer)
		{
			this.announcer.destroy();

			this.announcer = null;
		}
	}

	onClose()
	{
		this.emit('close');
	}

	onPrev()
	{
		this.emit('prev');
	}

	onNext()
	{
		this.emit('next');
	}

	onKeyDown(event: KeyboardEvent)
	{
		if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || event.repeat)
		{
			return;
		}

		if (event.key === 'ArrowLeft')
		{
			event.preventDefault();

			this.onPrev();
		}

		if (event.key === 'ArrowRight')
		{
			event.preventDefault();

			this.onNext();
		}
	}

	announcePosition()
	{
		if (!this.announcer)
		{
			this.announcer = this.createAnnouncer();
		}

		this.announcer.announce(
			Loc.getMessage('TASKS_SCRUM_A11Y_LINKED_TASK_POSITION', {
				'#CURRENT#': this.currentPosition,
				'#TOTAL#': this.list.size,
			}),
		);
	}

	createAnnouncer(): LiveAnnouncer
	{
		return new LiveAnnouncer();
	}
}
