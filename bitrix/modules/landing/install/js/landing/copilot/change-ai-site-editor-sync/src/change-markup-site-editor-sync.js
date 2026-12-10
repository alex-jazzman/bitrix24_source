import { Dom, Event, Type } from 'main.core';
import { GenerationObserver } from 'landing.copilot.generation-observer';
import { reloadCurrentWindow } from './reload-current-window';

const SETTLE_CHECK_INTERVAL = 500;
// The editor saves a changed node 300 ms after the change (Block.onNodeChange), the quiet period covers it.
const QUIET_PERIOD = 1000;
// A failed save sends no notice, so an unanswered change stops holding the reload after this time.
const UNSAVED_CHANGE_TIMEOUT = 10000;
// The show of a panel marks it at once, while its `data-is-shown` waits for an animation that may never end.
const SHOWN_CONTENT_PANEL_SELECTOR = '.landing-ui-panel-content.landing-ui-show';
const EDITOR_CHANGE_EVENTS = [
	'BX.Landing.Block:Node:update',
	'BX.Landing.Block:Node:updateAttr',
	'BX.Landing.Block:onContentSave',
];
const SAVE_EVENTS = [
	'BX.Landing.Backend:action',
	'BX.Landing.Backend:batch',
];
const SAVE_ACTION = 'Block::updateNodes';
const HISTORY_INIT_EVENT = 'BX.Landing.History:init';
const HISTORY_COMMAND = 'updateMarkupPackage';
const PREVIEW_FRAME_CLASS = 'landing-ui-view';
// The retouch extension marks the document when it gave up its mount and put the sandbox frame back.
const MARKUP_EDITOR_STATE_ATTRIBUTE = 'data-landing-markup-editor';
const MARKUP_EDITOR_STATE_FAILED = 'failed';

/**
 * Reloads the editor frame of the page whose markup package was replaced through the chat.
 * The chat panel lives in the top window, so only the frame starts over. A reload never takes
 * away an edit: it waits until the user leaves the inline text editing, closes the content panels
 * of the editor, and the last change of a node is saved.
 */
export class ChangeMarkupSiteEditorSync
{
	static COMMAND_FINISH = 'LandingCopilotGeneration:onChangeMarkupSiteFinish';

	static #pendingReloadIntervalId: ?number = null;
	static #historyReloading: boolean = false;
	static #historyRefreshRequested: boolean = false;
	static #lastActivityAt: number = 0;
	static #unsavedChangeAt: number = 0;
	static #listenedEmitters: WeakSet<Object> = new WeakSet();

	static handle(event, observer: GenerationObserver): boolean
	{
		if (String(event?.command || '').trim() !== this.COMMAND_FINISH)
		{
			return false;
		}

		// The retouch extension reloads its own editor, so the finish goes on to its handler.
		if (this.isMarkupEditorMode())
		{
			return false;
		}

		if (this.#isMatchingEvent(event, observer))
		{
			if (Dom.hasClass(window.frameElement, PREVIEW_FRAME_CLASS))
			{
				this.#historyRefreshRequested = true;
			}

			this.scheduleReload();
		}

		return true;
	}

	/**
	 * The option says the retouch editor was asked to mount; the mark of a failed mount says it is not there.
	 * Reads the static field: `Env.getInstance()` would create an empty instance in the shell window.
	 */
	static isMarkupEditorMode(): boolean
	{
		if (!BX?.Landing?.Env?.instance?.getOptions?.()?.markupEditor)
		{
			return false;
		}

		return document.documentElement.getAttribute(MARKUP_EDITOR_STATE_ATTRIBUTE) !== MARKUP_EDITOR_STATE_FAILED;
	}

	/**
	 * The reload always waits for one more check: an edit may have ended right before the event.
	 */
	static scheduleReload(): void
	{
		if (this.#pendingReloadIntervalId !== null)
		{
			return;
		}

		this.#pendingReloadIntervalId = setInterval(() => {
			if (this.#historyReloading || !this.isSettled())
			{
				return;
			}

			const history = window.parent.BX?.Landing?.History?.instance;
			if (history?.commandState === 'pending')
			{
				return;
			}

			if (this.#historyRefreshRequested)
			{
				this.#historyRefreshRequested = false;
				if (history)
				{
					void this.#reloadHistory(history);

					return;
				}
			}

			this.cancelPendingReload();
			reloadCurrentWindow();
		}, SETTLE_CHECK_INTERVAL);
	}

	static cancelPendingReload(): void
	{
		if (this.#pendingReloadIntervalId !== null)
		{
			clearInterval(this.#pendingReloadIntervalId);
			this.#pendingReloadIntervalId = null;
		}
	}

	static isReloadPending(): boolean
	{
		return this.#pendingReloadIntervalId !== null;
	}

	static isSettled(): boolean
	{
		const now = Date.now();
		if (this.isEditing())
		{
			this.#lastActivityAt = now;

			return false;
		}

		if (now - this.#lastActivityAt < QUIET_PERIOD)
		{
			return false;
		}

		return this.#unsavedChangeAt === 0 || now - this.#unsavedChangeAt >= UNSAVED_CHANGE_TIMEOUT;
	}

	static isEditing(): boolean
	{
		return (
			this.#isTextEditing()
			|| this.#hasShownContentPanel(document)
			|| this.#hasShownContentPanel(this.#getRootDocument())
		);
	}

	static listenHistory(rootWindow: Window): void
	{
		const register = (history) => {
			const Command = history?.constructor?.Command;
			if (this.isMarkupEditorMode() || !Type.isFunction(Command) || !Type.isFunction(history.registerCommand))
			{
				return;
			}

			history.registerCommand(new Command({
				id: HISTORY_COMMAND,
				command: () => {
					if (!this.isMarkupEditorMode())
					{
						this.scheduleReload();
					}

					return Promise.resolve();
				},
			}));
		};

		// The history singleton can be created by either window's bundle and uses that bundle's event store.
		const cores = new Set([rootWindow.BX, globalThis.BX]);
		cores.forEach((core) => core?.addCustomEvent?.(rootWindow, HISTORY_INIT_EVENT, register));
		Event.bind(window, 'pagehide', () => {
			cores.forEach((core) => core?.removeCustomEvent?.(rootWindow, HISTORY_INIT_EVENT, register));
		}, { once: true });

		register(rootWindow.BX?.Landing?.History?.instance);
	}

	static listenEditorActivity(emitter: ?Object): void
	{
		if (!Type.isFunction(emitter?.addCustomEvent) || this.#listenedEmitters.has(emitter))
		{
			return;
		}

		this.#listenedEmitters.add(emitter);
		EDITOR_CHANGE_EVENTS.forEach((eventName) => {
			emitter.addCustomEvent(eventName, () => this.#onEditorChange());
		});
		SAVE_EVENTS.forEach((eventName) => {
			emitter.addCustomEvent(eventName, (action) => this.#onSave(action));
		});
	}

	static resetEditorActivity(): void
	{
		this.#lastActivityAt = 0;
		this.#unsavedChangeAt = 0;
	}

	static async #reloadHistory(history): Promise<void>
	{
		this.#historyReloading = true;
		try
		{
			await history.reload();
		}
		catch (error)
		{
			console.error('Landing history was not reloaded after a markup change', error);
		}
		finally
		{
			this.#historyReloading = false;
		}
	}

	static #onEditorChange(): void
	{
		const now = Date.now();
		this.#lastActivityAt = now;
		this.#unsavedChangeAt = now;
	}

	static #onSave(action: mixed): void
	{
		if (String(action || '').replace('Landing\\Block', 'Block') === SAVE_ACTION)
		{
			this.#unsavedChangeAt = 0;
		}
	}

	static #isMatchingEvent(event, observer: GenerationObserver): boolean
	{
		if (!BX?.Landing?.Main?.getInstance)
		{
			return false;
		}

		const landingId = Math.max(0, parseInt(event?.params?.landingId, 10) || 0);
		if (landingId <= 0 || observer.getLandingId() !== landingId)
		{
			return false;
		}

		const generationId = observer.getGenerationId();

		return (
			generationId <= 0
			|| event?.params?.generationId === undefined
			|| event.params.generationId === generationId
		);
	}

	static #isTextEditing(): boolean
	{
		const currentNode = BX?.Landing?.Node?.Text?.currentNode;

		return Type.isFunction(currentNode?.isEditable) && currentNode.isEditable() === true;
	}

	static #hasShownContentPanel(targetDocument: ?Document): boolean
	{
		return Type.isFunction(targetDocument?.querySelector)
			&& targetDocument.querySelector(SHOWN_CONTENT_PANEL_SELECTOR) !== null
		;
	}

	static #getRootDocument(): ?Document
	{
		try
		{
			return BX?.Landing?.PageObject?.getRootWindow?.()?.document ?? null;
		}
		catch
		{
			return null;
		}
	}
}

ChangeMarkupSiteEditorSync.listenEditorActivity(globalThis.BX);
if (Dom.hasClass(window.frameElement, PREVIEW_FRAME_CLASS))
{
	ChangeMarkupSiteEditorSync.listenHistory(window.parent);
}
GenerationObserver.registerPullHandler(ChangeMarkupSiteEditorSync);
