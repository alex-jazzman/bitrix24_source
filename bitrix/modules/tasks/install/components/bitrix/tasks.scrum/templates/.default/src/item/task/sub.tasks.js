import {Dom, Event, Loc, Tag, Text, Type} from 'main.core';
import {EventEmitter} from 'main.core.events';
import {Loader} from 'main.loader';

import type {Item} from '../item';

const TRANSITION_FALLBACK_TIMEOUT = 250;

export class SubTasks extends EventEmitter
{
	constructor(parentItem: Item)
	{
		super();

		this.setEventNamespace('BX.Tasks.Scrum.SubTasks');

		this.parentItem = parentItem;

		this.list = new Map();

		this.id = `tasks-scrum-subtasks-${Text.getRandom()}`;
		this.node = null;
		this.regionNode = null;
		this.listNode = null;
		this.loading = false;
		this.shown = false;
		this.destroyed = false;
		this.transitionResolvers = new Set();
		this.transitionFallbackTimeout = null;

		this.syncToggle();
	}

	render(): HTMLElement
	{
		if (this.node)
		{
			return this.node;
		}

		this.node = Tag.render`
			<div class="tasks-scrum__item-sub-tasks" role="listitem">
				<div
					id="${Text.encode(this.id)}"
					class="tasks-scrum__item-sub-tasks-region"
					role="region"
					aria-label="${Text.encode(this.getRegionLabel())}"
				></div>
			</div>
		`;
		this.regionNode = this.node.querySelector('.tasks-scrum__item-sub-tasks-region');
		this.syncToggle(this.id);

		Event.bind(this.node, 'transitionend', this.onTransitionEnd.bind(this, this.node));

		if (this.isEmpty())
		{
			this.beginLoading();
		}

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	removeYourself()
	{
		this.destroyed = true;
		this.shown = false;
		this.hideLoader();
		this.completeTransition();
		this.list.clear();

		this.parentItem.getToggle()?.setControls(null);

		if (!Type.isNull(this.node))
		{
			Dom.remove(this.node);
		}

		this.node = null;
		this.regionNode = null;
		this.listNode = null;
		this.loader = null;
	}

	getLabel(): string
	{
		return this.getRegionLabel();
	}

	getRegionLabel(): string
	{
		return Loc.getMessage('TASKS_SCRUM_A11Y_SUBTASKS_REGION_LABEL', this.getLocPlaceholders());
	}

	getListLabel(): string
	{
		return Loc.getMessage('TASKS_SCRUM_A11Y_SUBTASKS_LIST_LABEL', this.getLocPlaceholders());
	}

	getShowLabel(): string
	{
		return Loc.getMessage('TASKS_SCRUM_A11Y_SHOW_SUBTASKS', this.getLocPlaceholders());
	}

	getHideLabel(): string
	{
		return Loc.getMessage('TASKS_SCRUM_A11Y_HIDE_SUBTASKS', this.getLocPlaceholders());
	}

	getLocPlaceholders(): {[key: string]: string | number}
	{
		return {
			'#name#': this.parentItem.getName()?.getValue() || '',
			'#id#': this.parentItem.getSourceId() || this.parentItem.getId(),
		};
	}

	syncToggle(controlsId: ?string = (this.node ? this.id : null))
	{
		const toggle = this.parentItem.getToggle();

		if (!toggle)
		{
			return;
		}

		toggle.setLabels(this.getShowLabel(), this.getHideLabel());
		toggle.setControls(controlsId);

		this.regionNode?.setAttribute('aria-label', this.getRegionLabel());
		this.listNode?.setAttribute('aria-label', this.getListLabel());
	}

	isEmpty(): boolean
	{
		return this.list.size === 0;
	}

	getParentItem(): Item
	{
		return this.parentItem;
	}

	addTask(item: Item)
	{
		if (this.destroyed)
		{
			return;
		}

		this.list.set(item.getId(), item);
	}

	getList(): Map<number, Item>
	{
		return this.list;
	}

	cleanTasks()
	{
		this.list.forEach((item: Item) => {
			Dom.remove(item.getNode());
		});

		this.list.clear();
	}

	show(): Promise
	{
		return new Promise(
			(resolve) => {
				if (this.destroyed || Type.isNull(this.getNode()))
				{
					resolve();

					return;
				}

				this.shown = true;
				this.getNode().hidden = false;
				this.getNode().inert = false;

				if (this.list.size)
				{
					const shouldAnnounce = this.loading;

					this.hideLoader();

					this.renderSubTasks();

					if (shouldAnnounce)
					{
						this.announceLoaded();
					}
				}
				else
				{
					this.beginLoading();
				}

				Dom.style(this.getNode(), 'height', `${ this.getNode().scrollHeight }px`);

				this.waitTransition(resolve);
			})
		;
	}

	hide(): Promise
	{
		return new Promise(
			(resolve) => {
				if (this.destroyed || Type.isNull(this.getNode()))
				{
					resolve();

					return;
				}

				this.hideLoader();
				this.shown = false;
				this.getNode().inert = true;

				/* eslint-disable */
				this.getNode().style.height = `${ this.getNode().scrollHeight }px`;
				if (this.listNode)
				{
					this.listNode.innerHTML = '';
				}
				this.getNode().clientHeight;
				this.getNode().style.height = '0';
				/* eslint-enable */

				this.waitTransition(resolve);
			})
		;
	}

	showLoading()
	{
		if (this.destroyed || Type.isNull(this.getNode()))
		{
			return;
		}

		this.shown = true;
		this.getNode().hidden = false;
		this.getNode().inert = false;
		this.beginLoading();

		Dom.style(this.getNode(), 'height', `${ this.getNode().scrollHeight }px`);
	}

	reset()
	{
		this.parentItem.getToggle()?.hide();
		Dom.removeClass(this.parentItem.getNode(), '--open');
		this.hideLoader();
		this.shown = false;

		if (!Type.isNull(this.getNode()))
		{
			this.getNode().inert = true;
			this.getNode().hidden = true;
			Dom.style(this.getNode(), 'height', '0');
		}

		if (this.listNode)
		{
			this.listNode.innerHTML = '';
		}

		this.completeTransition();
	}

	isShown(): boolean
	{
		return this.shown && !Type.isNull(this.node) && !this.node.hidden;
	}

	renderSubTasks()
	{
		this.regionNode.innerHTML = '';
		this.listNode = Tag.render`
			<div role="list" aria-label="${Text.encode(this.getListLabel())}"></div>
		`;
		Dom.append(this.listNode, this.regionNode);

		this.list.forEach((item: Item) => {
			Dom.append(item.render(), this.listNode);
		});
	}

	beginLoading()
	{
		if (!this.loading)
		{
			this.loading = true;
			this.regionNode.setAttribute('aria-busy', 'true');
			BX.UI.Accessibility.LiveAnnouncer.announce(
				Loc.getMessage('TASKS_SCRUM_A11Y_SUBTASKS_LOADING', this.getLocPlaceholders()),
				'polite'
			);
		}

		this.showLoader();
	}

	announceLoaded()
	{
		BX.UI.Accessibility.LiveAnnouncer.announce(
			Loc.getMessagePlural('TASKS_SCRUM_A11Y_SUBTASKS_LOADED', this.list.size, {
				'#count#': this.list.size,
				...this.getLocPlaceholders(),
			}),
			'polite'
		);
	}

	showLoader()
	{
		if (this.loader)
		{
			this.loader.show();

			return;
		}

		const listPosition = Dom.getPosition(this.regionNode);

		this.loader = new Loader({
			target: this.regionNode,
			size: 60,
			mode: 'inline',
			color: 'rgba(82, 92, 105, 0.9)',
			offset: {
				top: `12px`,
				left: `${(listPosition.width / 2 - 30)}px`
			}
		});

		this.loader.show();
	}

	hideLoader()
	{
		this.loading = false;
		this.regionNode?.removeAttribute('aria-busy');

		if (this.loader)
		{
			this.loader.hide();
		}
	}

	waitTransition(resolve: Function)
	{
		this.clearTransitionFallback();
		this.transitionResolvers.add(resolve);
		this.transitionFallbackTimeout = setTimeout(
			() => this.completeTransition(),
			TRANSITION_FALLBACK_TIMEOUT,
		);
	}

	clearTransitionFallback()
	{
		if (this.transitionFallbackTimeout)
		{
			clearTimeout(this.transitionFallbackTimeout);
			this.transitionFallbackTimeout = null;
		}
	}

	completeTransition()
	{
		this.clearTransitionFallback();

		const node = this.getNode();
		const resolvers = [...this.transitionResolvers];
		this.transitionResolvers.clear();

		if (!node)
		{
			resolvers.forEach((resolve) => resolve());

			return;
		}

		if (this.isShown())
		{
			Dom.style(node, 'height', 'auto');
		}
		else
		{
			node.hidden = true;
			if (this.listNode)
			{
				this.listNode.innerHTML = '';
			}
		}

		resolvers.forEach((resolve) => resolve());
	}

	onTransitionEnd(node: HTMLElement, event: TransitionEvent)
	{
		if (event.target !== node)
		{
			return;
		}

		this.completeTransition();
	}
}
