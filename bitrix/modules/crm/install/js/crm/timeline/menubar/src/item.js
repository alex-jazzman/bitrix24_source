import { Dom, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { UI } from 'ui.notification';

import Context from './context';

export default class Item
{
	static ON_FINISH_EDIT_EVENT = 'onFinishEdit';
	static ON_FORM_STATE_CHANGE_EVENT = 'onFormStateChange';
	static ON_LOAD_FAILED_EVENT = 'onLoadFailed';

	#context: Context = null;
	#settings = {};
	#eventEmitter: EventEmitter = null;
	#isVisible: Boolean = false;
	#container: ?HTMLElement = null;
	#isFocused: Boolean = false;
	#isUserSelected: Boolean = false;
	#lastFormOpen: Boolean = false;

	initialize(context: Context, settings: ?Object): void
	{
		this.#context = context;
		this.#settings = settings;
		this.#eventEmitter = new EventEmitter();
		this.#eventEmitter.setEventNamespace('BX.Crm.Timeline.MenuBar');

		this.initializeSettings();

		if (!this.#context.isReadonly() && this.supportsLayout())
		{
			this.#container = this.createLayout();
			Dom.prepend(this.#container, this.getMenuBarContainer());
			this.initializeLayout();
		}

		this.showTour();
	}

	getEntityTypeId(): Number
	{
		return this.#context.getEntityTypeId();
	}

	getEntityId(): Number
	{
		return this.#context.getEntityId();
	}

	getEntityCategoryId(): ?Number
	{
		return this.#context.getEntityCategoryId();
	}

	getMenuBarContainer(): HTMLElement
	{
		return this.#context.getMenuBarContainer();
	}

	getExtras(): Object
	{
		return this.#context.getExtras();
	}

	getContainer(): ?HTMLElement
	{
		return this.#container;
	}

	setContainer(container: HTMLElement): void
	{
		if (
			Type.isDomNode(container)
			&& !this.#context.isReadonly()
			&& this.supportsLayout()
		)
		{
			if (this.#container)
			{
				Dom.remove(this.#container);
			}

			this.#container = container;
			Dom.prepend(this.#container, this.getMenuBarContainer());
			this.initializeLayout();
		}
	}

	supportsLayout(): Boolean
	{
		return true;
	}

	activate(): void
	{
		if (this.supportsLayout())
		{
			this.setVisible(true);
		}
		else
		{
			this.showSlider();
		}
	}

	deactivate(): void
	{
		this.setVisible(false);
	}

	showSlider(): void
	{
		throw new Error('Method showSlider() must be overridden');
	}

	getSetting(setting: String, defaultValue = null)
	{
		return this.#settings?.[setting] ?? defaultValue;
	}

	setSettings(settings: ?Object): void
	{
		this.#settings = settings;
	}

	getSettings(): ?Object
	{
		return this.#settings;
	}

	setVisible(visible: Boolean): void
	{
		visible = !!visible;
		this.#toggleVisibility(visible);
		if (!visible)
		{
			this.#isUserSelected = false;
		}

		this.#emitFormStateIfChanged();
	}

	#toggleVisibility(visible: Boolean): void
	{
		if (this.#isVisible === visible)
		{
			return;
		}

		this.#isVisible = visible;
		const container = this.getContainer();
		if (!container)
		{
			return;
		}

		if (visible)
		{
			Dom.removeClass(container, '--hidden');
			this.onShow();
		}
		else
		{
			this.onHide();
			Dom.addClass(container, '--hidden');
		}
	}

	isVisible(): Boolean
	{
		return this.#isVisible;
	}

	setFocused(isFocused: Boolean): void
	{
		this.#isFocused = Boolean(isFocused);

		const container = this.getContainer();
		if (container)
		{
			if (this.#isFocused)
			{
				Dom.addClass(container, '--focus');
			}
			else
			{
				Dom.removeClass(container, '--focus');
			}
		}

		this.#emitFormStateIfChanged();
	}

	hasCollapsedState(): Boolean
	{
		return false;
	}

	isFormOpen(): Boolean
	{
		if (!this.getContainer() || !this.isVisible())
		{
			return false;
		}

		return this.hasCollapsedState() ? this.#isFocused : this.#isUserSelected;
	}

	markUserSelected(): void
	{
		this.#isUserSelected = true;
		this.#emitFormStateIfChanged();
	}

	resetUserSelected(): void
	{
		this.#isUserSelected = false;
		this.#emitFormStateIfChanged();
	}

	addFormStateChangeListener(callback): void
	{
		this.#eventEmitter.subscribe(Item.ON_FORM_STATE_CHANGE_EVENT, callback);
	}

	#emitFormStateIfChanged(): void
	{
		const isFormOpen = this.isFormOpen();
		if (isFormOpen === this.#lastFormOpen)
		{
			return;
		}

		this.#lastFormOpen = isFormOpen;
		this.#eventEmitter?.emit(Item.ON_FORM_STATE_CHANGE_EVENT, { isFormOpen });
	}

	setLocked(isLocked: Boolean): void
	{
		const container = this.getContainer();
		if (!container)
		{
			return;
		}
		if (isLocked)
		{
			Dom.addClass(container, '--locked');
		}
		else
		{
			Dom.removeClass(container, '--locked');
		}
	}

	isLocked(): Boolean
	{
		const container = this.getContainer();
		if (!container)
		{
			return false;
		}

		return Dom.hasClass(container, '--locked');
	}

	addFinishEditListener(callback)
	{
		this.#eventEmitter.subscribe(Item.ON_FINISH_EDIT_EVENT, callback);
	}

	emitFinishEditEvent()
	{
		this.#eventEmitter.emit(Item.ON_FINISH_EDIT_EVENT);
	}

	addLoadFailedListener(callback)
	{
		this.#eventEmitter.subscribe(Item.ON_LOAD_FAILED_EVENT, callback);
	}

	emitLoadFailedEvent()
	{
		this.#eventEmitter.emit(Item.ON_LOAD_FAILED_EVENT);
	}

	createLayout(): HTMLElement
	{
		throw new Error('Method createLayout() must be overridden');
	}

	initializeSettings(): void
	{}

	initializeLayout(): void
	{}

	onShow(): void
	{}

	onHide(): void
	{}

	showTour(): void
	{}

	// the menu is gone: the item drops its subscriptions and applications outside its own markup
	destroy(): void
	{}

	showNotify(content: string): void
	{
		UI.Notification.Center.notify({ content });
	}
}
