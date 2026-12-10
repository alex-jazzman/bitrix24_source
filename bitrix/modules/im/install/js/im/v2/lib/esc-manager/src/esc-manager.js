import { Event, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { PopupWindowManager } from 'main.popup';
import { SidePanel } from 'main.sidepanel';

import { Utils } from 'im.v2.lib.utils';
import { CallManager } from 'im.v2.lib.call';
import { Core } from 'im.v2.application.core';
import { EventType, Layout, type ApplicationContext } from 'im.v2.const';
import { FolderManager } from 'im.v2.lib.folder';
import { LayoutManager } from 'im.v2.lib.layout';
import { MessengerSlider } from 'im.v2.lib.slider';
import { DesktopManager } from 'im.v2.lib.desktop';
import { DesktopApi } from 'im.v2.lib.desktop-api';

export const EscEventAction = Object.freeze({
	handled: 'handled',
	ignored: 'ignored',
});

export class EscManager
{
	#messengerContainer: HTMLElement;
	#emitter: EventEmitter;
	#wasKeyDownHandled: boolean = false;

	static #instance: EscManager;

	constructor()
	{
		this.keyUpEventHandler = this.#onKeyUp.bind(this);
		this.keyDownEventHandler = this.#onKeyDown.bind(this);
	}

	static getInstance(): EscManager
	{
		EscManager.#instance = EscManager.#instance ?? new EscManager();

		return EscManager.#instance;
	}

	register(payload: { messengerContainer: HTMLElement, context: ApplicationContext })
	{
		const { messengerContainer, context: { emitter } } = payload;
		this.#emitter = emitter;
		this.#messengerContainer = messengerContainer;

		Event.bind(document, 'keyup', this.keyUpEventHandler);
		Event.bind(document, 'keydown', this.keyDownEventHandler);
	}

	unregister()
	{
		Event.unbind(document, 'keyup', this.keyUpEventHandler);
		Event.unbind(document, 'keydown', this.keyDownEventHandler);
	}

	async handleEsc(): Promise
	{
		if (this.#wasKeyDownHandled)
		{
			this.#wasKeyDownHandled = false;

			return;
		}

		if (this.#shouldIgnoreEscape())
		{
			return;
		}

		if (await this.#isHandledBySubscriber())
		{
			return;
		}

		if (PopupWindowManager.isAnyPopupShown())
		{
			return;
		}

		if (this.#handleActiveInput())
		{
			return;
		}

		if (this.#handleOpenedComments())
		{
			return;
		}

		if (this.#handleLayoutClear())
		{
			return;
		}

		if (await this.#handleAdditionalRecentLists())
		{
			return;
		}

		if (this.#handleMessengerSliderClose())
		{
			return;
		}

		this.#handleDesktopAction();
	}

	#shouldIgnoreEscape(): boolean
	{
		const hasVisibleCall = CallManager.getInstance().hasVisibleCall();
		// Popups handle Escape independently from the messenger.
		const isAnyPopupBlockingBackgroundEscShown = Type.isFunction(
			PopupWindowManager.isAnyPopupBlockingBackgroundEscShown,
		)
			? PopupWindowManager.isAnyPopupBlockingBackgroundEscShown()
			: PopupWindowManager.isAnyPopupShown();

		return hasVisibleCall || isAnyPopupBlockingBackgroundEscShown || this.#isExternalSliderOpened();
	}

	async #isHandledBySubscriber(): Promise<boolean>
	{
		const eventResult = await this.#emitter.emitAsync(EventType.key.onBeforeEscape);
		const globalEventResult = await EventEmitter.emitAsync(EventType.key.onBeforeEscape);

		const mergedEventResult = [...eventResult, ...globalEventResult];

		return mergedEventResult.includes(EscEventAction.handled);
	}

	#handleActiveInput(): boolean
	{
		const { activeElement } = document;
		if (!activeElement)
		{
			return false;
		}

		const isMessengerFocused = this.#messengerContainer.contains(activeElement);
		const isInputFocused = activeElement.matches('input');

		if (isMessengerFocused && isInputFocused)
		{
			activeElement.blur();

			return true;
		}

		return false;
	}

	#handleLayoutClear(): boolean
	{
		const layoutManager = LayoutManager.getInstance();
		const currentLayout = layoutManager.getLayout();
		const isChatLayout = layoutManager.isChatLayout(currentLayout.name);

		const isChatLayoutEmptyState = isChatLayout && currentLayout.entityId === '';
		if (isChatLayoutEmptyState)
		{
			return false;
		}

		if (isChatLayout)
		{
			layoutManager.clearCurrentLayoutEntityId();
		}
		else
		{
			this.#switchToDefaultLayout();
		}

		return true;
	}

	#handleMessengerSliderClose(): boolean
	{
		const slider = MessengerSlider.getInstance();
		if (slider.getCurrent() && slider.isFocused())
		{
			slider.getCurrent().close();

			return true;
		}

		return false;
	}

	#handleDesktopAction(): boolean
	{
		if (!DesktopManager.isDesktop())
		{
			return false;
		}

		DesktopApi.hideWindow();

		return true;
	}

	#onKeyUp(event: KeyboardEvent)
	{
		if (!Utils.key.isCombination(event, 'Escape'))
		{
			return;
		}

		void this.handleEsc();
	}

	#onKeyDown()
	{
		// Viewer has its own ESC keydown handler, so we need to check if it is opened
		this.#wasKeyDownHandled = BX.UI.Viewer.Instance.isOpen();
	}

	#switchToDefaultLayout()
	{
		void LayoutManager.getInstance().setLayout({
			...(FolderManager.getDefaultLayout() ?? { name: Layout.chat }),
			entityId: '',
		});
	}

	#isExternalSliderOpened(): boolean
	{
		const isEmbeddedMode = LayoutManager.getInstance().isEmbeddedMode();
		if (isEmbeddedMode)
		{
			return SidePanel.Instance.getOpenSlidersCount() > 0;
		}

		return !MessengerSlider.getInstance().isFocused();
	}

	#handleOpenedComments(): boolean
	{
		const store = Core.getStore();

		if (store.getters['messages/comments/areOpened'])
		{
			this.#emitter.emit(EventType.dialog.closeComments);

			return true;
		}

		if (store.getters['messages/comments/isThreadPanelOpened'])
		{
			// the panel of a thread has two widths: Escape gives the wide one back to the feed of the
			// parent first, and takes the thread away only from the narrow one
			if (store.getters['messages/comments/isThreadPanelExpanded'])
			{
				void store.dispatch('messages/comments/setThreadPanelExpanded', false);

				return true;
			}

			void store.dispatch('messages/comments/setThreadPanelClosed');

			return true;
		}

		return false;
	}

	async #handleAdditionalRecentLists(): Promise<boolean>
	{
		const eventResult = await EventEmitter.emitAsync(EventType.recent.closeNestedList);

		return eventResult.includes(EscEventAction.handled);
	}
}
