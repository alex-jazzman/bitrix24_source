import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { Center } from 'ui.notification';

import { mount } from 'visualeditor.editor';

import { Env } from 'landing.env';
import { PageObject } from 'landing.pageobject';
import { GenerationObserver } from 'landing.copilot.generation-observer';
// the carrier the editor mounts into is the one of landing.customcode, which skips a carrier given to the editor
import 'landing.customcode';
// the command of the history is registered on the instance of landing.history through the global
// core at run time (HistorySync); the import only declares the dependency of the extension
import 'landing.history';

import { HistorySync, type EditorLike } from './history-sync';
import { ChatEditSync } from './chat-edit-sync';
import { findTurnController, hasEditorAi, type TurnControllerLike } from './turn-port';
import { PreviewReload } from './fallback-reload';
import { EMBEDDED_FEATURES, EmbeddedSupport } from './embedded-support';
import { EmbeddedHost } from './embedded-host';
import { WritePoints } from './write-points';
import { CarrierReload } from './carrier-reload';

import './markup-editor.css';

export type MarkupEditorOptions = {
	container: HTMLElement,
	landingId: number,
	entry: string,
	siteUrl: string,
};

type MarkupEditorOption = {
	entry: string,
	landingId: number,
};

type ReadyResult = {
	ok?: boolean,
	code?: string,
} | null | undefined;

type EditorInstance = EditorLike & {
	ready?: Promise<ReadyResult>,
	destroy?: () => void,
};

type NotificationCenter = {
	notify: (options: { content: string }) => unknown,
};

type EditorError = {
	code?: string,
	message?: string,
	feature?: string,
};

type AbandonOptions = {
	silent?: boolean,
};

type EnvLike = {
	getOptions: () => { markupEditor?: unknown },
};

const ADAPTER_ID = 'landing.markup';
const CONTAINER_SELECTOR = '[data-custom-code-block]';
const MOUNT_SELECTOR = '.landing-custom-code__mount';
const MODE_CLASS = 'landing-markup-editor';
const MOUNT_CLASS = 'landing-markup-editor__mount';
const BLOCK_WRAPPER_SELECTOR = '.block-wrapper';
// the block of the editor adds no spacing of landing_master.css under the mount of the full height
const BLOCK_CLASS = 'landing-markup-editor-block';
const LOADING_CLASS = 'landing-markup-editor__overlay landing-markup-editor__overlay--loading';
// the mark of a mount the extension gave up: the mode predicate of landing.copilot.change-ai-site-editor-sync reads it
const STATE_ATTRIBUTE = 'data-landing-markup-editor';
const STATE_FAILED = 'failed';
const ERROR_MOUNT_FAILED = 'mount-failed';
// a refused save is shown by the SDK itself, in its toast of the failed save with the reason of the adapter
const SAVE_REFUSAL_CODES = new Set(['write-rejected', 'stale-version']);

// the static field is read directly: getInstance() would create an empty instance in a window without one
const readOption = (): MarkupEditorOption | null => {
	const env = (Env as { instance?: EnvLike | null }).instance;
	const option = env?.getOptions?.()?.markupEditor as Record<string, unknown> | undefined;
	if (!Type.isPlainObject(option))
	{
		return null;
	}

	const landingId = parseInt(String(option.landingId), 10);
	const entry = Type.isStringFilled(option.entry) ? String(option.entry) : '';
	if (Number.isNaN(landingId) || landingId <= 0 || entry === '')
	{
		return null;
	}

	return { entry, landingId };
};

const isEditorInstance = (value: unknown): value is EditorInstance => {
	return Type.isObject(value) && Type.isFunction((value as EditorInstance).reload);
};

type PanelWindow = Window & {
	BX?: { Landing?: { UI?: { Panel?: { StatusPanel?: { instance?: { layout?: unknown } } } } } },
};

// the status panel of landing.master is made by the editor of landing in this same preview window and puts its
// layout into the root document; the static field is read: getInstance() would make a panel where landing has none
const getStatusPanelLayout = (view: Window | null): HTMLElement | null => {
	const layout: unknown = (view as PanelWindow | null)?.BX?.Landing?.UI?.Panel?.StatusPanel?.instance?.layout;

	return Type.isElementNode(layout) ? layout : null;
};

// read at the call: the tests replace notify of the center
const getOwnCenter = (): NotificationCenter => Center as unknown as NotificationCenter;

// the notification of a given up mount outlives the reload of the preview document in the root window
const getNotificationCenter = (): NotificationCenter => {
	const rootCenter: unknown = (PageObject.getRootWindow() as { BX?: any } | null)?.BX?.UI?.Notification?.Center;
	if (Type.isObject(rootCenter) && Type.isFunction((rootCenter as NotificationCenter).notify))
	{
		return rootCenter as NotificationCenter;
	}

	return getOwnCenter();
};

/**
 * Mounts the retouch editor of visualeditor into the carrier of a markup page in place of the sandbox
 * frame of landing.customcode. Works in the preview document only: there the Env of landing carries
 * the markupEditor option, which the backend sets for a custom page the user may edit; in that mode
 * the backend prints the carrier without the payload of its source, so no sandbox frame is mounted.
 */
export class MarkupEditor
{
	#container: HTMLElement;
	#landingId: number;
	#entry: string;
	#siteUrl: string;
	#editor: EditorInstance | null = null;
	#historySync: HistorySync | null = null;
	#chatEditSync: ChatEditSync | null = null;
	#controller: TurnControllerLike | null = null;
	#detachTurn: (() => void) | null = null;
	#embeddedSupport: EmbeddedSupport | null = null;
	#embeddedHost: EmbeddedHost | null = null;
	#removeStepGuard: (() => void) | null = null;
	#writePoints: WritePoints | null = null;
	#carrierReload: CarrierReload | null = null;
	#loadingOverlay: HTMLElement | null = null;
	#mountFailed: boolean = false;
	#abandoned: boolean = false;
	#hiddenPanel: { layout: HTMLElement, display: string, priority: string } | null = null;

	static boot(doc: Document = document): MarkupEditor | null
	{
		if (doc.readyState === 'loading')
		{
			Event.bind(doc, 'DOMContentLoaded', () => {
				MarkupEditor.#run(doc);
			}, { once: true });

			return null;
		}

		return MarkupEditor.#run(doc);
	}

	static #run(doc: Document): MarkupEditor | null
	{
		const option = readOption();
		const view = doc.defaultView;
		if (option === null || view === null)
		{
			return null;
		}

		const mountNode = doc.querySelector<HTMLElement>(CONTAINER_SELECTOR)?.querySelector<HTMLElement>(MOUNT_SELECTOR);
		if (!mountNode)
		{
			return null;
		}

		const instance = new MarkupEditor({
			container: mountNode,
			landingId: option.landingId,
			entry: option.entry,
			siteUrl: `${view.location.origin}/`,
		});
		instance.mount();

		// the preview frame is reloaded on a page switch: a subscription in the root core would outlive
		// the document and a stale update would reread a dead editor
		Event.bind(view, 'pagehide', () => instance.destroy(), { once: true });

		return instance;
	}

	constructor(options: MarkupEditorOptions)
	{
		this.#container = options.container;
		this.#landingId = options.landingId;
		this.#entry = options.entry;
		this.#siteUrl = options.siteUrl;
	}

	mount(): void
	{
		if (this.#editor !== null)
		{
			return;
		}

		const doc = this.#container.ownerDocument;
		this.#mountFailed = false;
		this.#abandoned = false;
		Dom.attr(doc.documentElement, STATE_ATTRIBUTE, null);
		Dom.addClass(doc.documentElement, MODE_CLASS);
		Dom.addClass(this.#container, MOUNT_CLASS);
		Dom.addClass(this.#container.closest(BLOCK_WRAPPER_SELECTOR), BLOCK_CLASS);
		// the turn of the agent is driven from the root window, where the chat of the site is
		this.#controller = findTurnController(this.#landingId, PageObject.getRootWindow());
		// the ignored features are reported during the mount, before the instance is known
		this.#embeddedSupport = new EmbeddedSupport();

		let editor: unknown = null;
		try
		{
			editor = mount(this.#container, {
				adapterId: ADAPTER_ID,
				context: { landingId: this.#landingId },
				// a picture is uploaded by the wrapper of visualeditor through the adapter as a file of the package
				features: { uploadMode: 'file' },
				ai: this.#controller?.getMountAiOptions(),
				editorOptions: {
					siteUrl: this.#siteUrl,
					lang: Loc.getMessage('LANGUAGE_ID'),
					entry: this.#entry,
					features: { ...EMBEDDED_FEATURES },
					onSaved: () => this.#handleSaved(),
					onQueue: (data?: { count?: number }) => this.#embeddedHost?.handleQueue(data),
					onError: (error: EditorError) => this.#handleError(error),
				},
			});
		}
		catch (error)
		{
			console.error('landing.markup-editor: the retouch editor was not mounted', error);
		}

		// the SDK may refuse the mount before it returns: the refusal comes through onError; without
		// editor.ai the turn cannot lock the editor, so the page is given back to the sandbox frame (AC-009)
		if (!isEditorInstance(editor) || this.#mountFailed || !hasEditorAi(editor))
		{
			this.#abandon(editor);

			return;
		}

		this.#editor = editor;
		this.#carrierReload = new CarrierReload({ container: this.#container, getEditor: () => this.#editor });
		this.#carrierReload.attach();
		this.#embeddedHost = new EmbeddedHost({
			editor,
			entry: this.#entry,
		});
		this.#showLoading();
		this.#waitForReady(editor);
		this.#historySync = new HistorySync({
			rootWindow: PageObject.getRootWindow(),
			ownerDocument: doc,
		});
		this.#historySync.attach(editor);
		// the editor has no history of its own: a step of landing goes only after the queue is written
		this.#removeStepGuard = this.#historySync.addBeforeStepGuard(() => this.#writeBeforeStep());
		this.#chatEditSync = new ChatEditSync({
			landingId: this.#landingId,
			historySync: this.#historySync,
			getEditor: () => this.#editor,
			getController: () => this.#controller,
			observerClass: GenerationObserver,
		});
		this.#chatEditSync.attach();
		this.#attachTurn(editor, this.#historySync);
	}

	getEditor(): unknown
	{
		return this.#editor;
	}

	isMounted(): boolean
	{
		return this.#editor !== null;
	}

	isLoading(): boolean
	{
		return this.#loadingOverlay !== null;
	}

	destroy(): void
	{
		this.#hideLoading();
		this.#carrierReload?.detach();
		this.#carrierReload = null;
		this.#removeStepGuard?.();
		this.#removeStepGuard = null;
		this.#historySync?.detach();
		this.#historySync = null;
		this.#chatEditSync?.detach();
		this.#chatEditSync = null;
		this.#detachFromTurn();
		this.#controller = null;
		this.#writePoints?.detach();
		this.#writePoints = null;
		this.#embeddedHost?.detach();
		this.#embeddedHost = null;
		this.#showStatusPanel();
		this.#editor = null;
	}

	/**
	 * The editor is given back to the sandbox frame of landing.customcode: the carrier of this render has no
	 * payload, so the preview document is reloaded with the editor declined (markup_editor=N). Till then the
	 * document is marked, so the sync of the chat edits reloads the frame as it does without the editor.
	 */
	#abandon(editor: unknown, options: AbandonOptions = {}): void
	{
		if (this.#abandoned)
		{
			return;
		}

		const doc = this.#container.ownerDocument;
		const controller = this.#controller;
		this.#abandoned = true;
		this.#mountFailed = true;
		this.destroy();
		this.#callController(() => controller?.markEditorAbandoned());
		if (Type.isObject(editor) && Type.isFunction((editor as EditorInstance).destroy))
		{
			try
			{
				(editor as EditorInstance).destroy?.();
			}
			catch (error)
			{
				console.error('landing.markup-editor: the refused editor was not destroyed', error);
			}
		}

		if (options.silent === true)
		{
			// a setting of the package, not a failure: the user gets no notification, the developer a trace
			// eslint-disable-next-line no-console
			console.warn('landing.markup-editor: the retouch editor has no embedded mode, the page goes without it');
		}
		else
		{
			this.#notify(Loc.getMessage('LANDING_EXT_MARKUP_EDITOR_MOUNT_FAILED'), getNotificationCenter());
		}
		Dom.removeClass(doc.documentElement, MODE_CLASS);
		Dom.removeClass(this.#container, MOUNT_CLASS);
		Dom.removeClass(this.#container.closest(BLOCK_WRAPPER_SELECTOR), BLOCK_CLASS);
		Dom.attr(doc.documentElement, STATE_ATTRIBUTE, STATE_FAILED);
		PreviewReload.reloadWithoutEditor(doc.defaultView);
	}

	#attachTurn(editor: EditorInstance, historySync: HistorySync): void
	{
		const controller = this.#controller;
		if (controller === null || !hasEditorAi(editor))
		{
			return;
		}

		this.#callController(() => {
			const view = this.#container.ownerDocument.defaultView;
			this.#detachTurn = controller.attachEditor({
				ai: editor.ai,
				reload: () => editor.reload(),
				reloadHistory: () => historySync.reloadHistory(),
				// a cycle the SDK keeps after a refused end goes only with the editor: the document starts over
				restart: () => PreviewReload.restart(view),
			});
		});
	}

	#detachFromTurn(): void
	{
		const detach = this.#detachTurn;
		this.#detachTurn = null;
		this.#callController(() => detach?.());
	}

	// the controller belongs to the root window: a failure there must not break the editor of the frame
	#callController(call: () => void): void
	{
		try
		{
			call();
		}
		catch (error)
		{
			console.error('landing.markup-editor: the turn of the chat did not answer', error);
		}
	}

	// the shell of the SDK first shows a stage to pick a page from, until it opens the entry: the overlay
	// hides it until editor.ready settles
	#showLoading(): void
	{
		if (this.#loadingOverlay !== null)
		{
			return;
		}

		this.#loadingOverlay = Tag.render`
			<div class="${LOADING_CLASS}" role="status" aria-live="polite">
				${Loc.getMessage('LANDING_EXT_MARKUP_EDITOR_LOADING_TEXT')}
			</div>
		`;
		Dom.append(this.#loadingOverlay, this.#container);
	}

	#hideLoading(): void
	{
		Dom.remove(this.#loadingOverlay);
		this.#loadingOverlay = null;
	}

	// ready answers {ok: true} or a refusal {ok: false, code} and never rejects (contract 2.1 of the SDK);
	// an editor without ready, or with an answer of no shape, is taken as up. The overlay stays until the
	// support of the embedded mode is checked: an editor with its own chrome is never shown
	#waitForReady(editor: EditorInstance): void
	{
		const ready = editor.ready;
		if (!Type.isObject(ready) || !Type.isFunction((ready as Promise<ReadyResult>).then))
		{
			this.#hideLoading();
			void this.#checkSupport(editor);

			return;
		}

		(ready as Promise<ReadyResult>)
			.then(async (result: ReadyResult) => {
				if (this.#editor !== editor)
				{
					return;
				}

				if (Type.isObject(result) && result.ok === false)
				{
					this.#abandon(editor);

					return;
				}

				if (await this.#checkSupport(editor))
				{
					this.#hideLoading();
				}
			})
			.catch((error: unknown) => {
				console.error('landing.markup-editor: the retouch editor did not get ready', error);
				if (this.#editor === editor)
				{
					this.#abandon(editor);
				}
			});
	}

	// an older package of the SDK keeps its chrome and history: the page goes back to the sandbox frame silently
	async #checkSupport(editor: EditorInstance): Promise<boolean>
	{
		const support = this.#embeddedSupport;
		const supported = support !== null && await support.check(editor);
		if (this.#editor !== editor)
		{
			return false;
		}

		if (supported)
		{
			void this.#embeddedHost?.attach();
			this.#attachWritePoints();
			this.#hideStatusPanel();
		}
		else
		{
			this.#abandon(editor, { silent: true });
		}

		return supported;
	}

	// Dom.style of main.core sets no priority: the panel is hidden over an !important display and its own value
	// with its priority is given back, so the style declaration of the layout is used directly
	/* eslint-disable @bitrix24/bitrix24-rules/no-style */
	// the toasts of the editor show the state of the write in the same corner: the status panel of landing would
	// repeat them and lie under them, so it is not shown while the editor is embedded
	#hideStatusPanel(): void
	{
		const layout = getStatusPanelLayout(this.#container.ownerDocument.defaultView);
		if (layout === null || this.#hiddenPanel !== null)
		{
			return;
		}

		this.#hiddenPanel = {
			layout,
			display: layout.style.getPropertyValue('display'),
			priority: layout.style.getPropertyPriority('display'),
		};
		layout.style.setProperty('display', 'none', 'important');
	}

	// the layout lives in the root document and outlives the preview one: the next page may have no editor
	#showStatusPanel(): void
	{
		const hidden = this.#hiddenPanel;
		this.#hiddenPanel = null;
		if (hidden === null)
		{
			return;
		}

		if (hidden.display === '')
		{
			hidden.layout.style.removeProperty('display');
		}
		else
		{
			hidden.layout.style.setProperty('display', hidden.display, hidden.priority);
		}
	}
	/* eslint-enable @bitrix24/bitrix24-rules/no-style */

	// the publication, ⌘S/Ctrl+S and a leave of the page write the queue: the editor has no chrome of its own
	#attachWritePoints(): void
	{
		const host = this.#embeddedHost;
		const previewWindow = this.#container.ownerDocument.defaultView;
		if (host === null || previewWindow === null)
		{
			return;
		}

		this.#writePoints = new WritePoints({ rootWindow: PageObject.getRootWindow(), previewWindow, host });
		this.#writePoints.attach();
	}

	async #writeBeforeStep(): Promise<boolean>
	{
		const host = this.#embeddedHost;
		if (host === null)
		{
			return true;
		}

		return (await host.writeBeforeStep()).ok;
	}

	// the view the adapter stores is the saved one (EditorViewSnapshot): the editor keeps its bytes as the base
	async #handleSaved(): Promise<void>
	{
		await this.#historySync?.reloadHistory();
	}

	// the message of the adapter comes localized from the backend and is shown as it is
	#handleError(error: EditorError): void
	{
		if (this.#embeddedSupport?.noteError(error))
		{
			return;
		}

		if (error?.code === ERROR_MOUNT_FAILED)
		{
			this.#mountFailed = true;
			if (this.#editor !== null)
			{
				this.#abandon(this.#editor);
			}

			return;
		}

		// the reason of a refused write for the step that waits for it: the stopped state carries the code only
		this.#embeddedHost?.handleError(error);
		if (SAVE_REFUSAL_CODES.has(error?.code ?? ''))
		{
			return;
		}

		const message = Type.isStringFilled(error?.message) ? error.message : error?.code;
		this.#notify(message);
	}

	#notify(message: unknown, center: NotificationCenter = getOwnCenter()): void
	{
		if (!Type.isStringFilled(message))
		{
			return;
		}

		// the content of a notification is html: the message of the adapter goes in as text
		center.notify({ content: Text.encode(message) });
	}
}

MarkupEditor.boot();
