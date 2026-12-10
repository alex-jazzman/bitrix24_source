import { Dom, Event, Loc, Tag, Text, ZIndexManager } from 'main.core';
import { type Popup, PopupManager } from 'main.popup';
import { AirButtonStyle, Button, type ButtonOptions, ButtonSize } from 'ui.buttons';
import { Dialog, type DialogEvents } from 'ui.system.dialog';
import { type App as VueApp, BitrixVue, reactive } from 'ui.vue3';

import { NoteRequestError } from 'note.client';
import { notifyWithAction } from 'note.ui.notify';
import { NoteThemeContext } from 'note.ui.theme-context';

import { deleteTemplate, renameTemplate, setTemplateVisibility } from '../feature/manage-template';
import { TemplateService } from '../infrastructure/service/template-service';
import { type TemplateListCursor, type TemplateListScope, type TemplateSnapshot } from '../infrastructure/service/types';
import { copyTemplateLink } from '../infrastructure/template-link';
import { type TemplateItem, toTemplateItems } from '../model/template-list';

import {
	TemplatesDialogComponent,
	type TemplatesDialogState,
	type TemplatesPhonePreview,
	type TemplatesTabState,
} from './templates-dialog-component';

import './templates-dialog.css';

// What opens a template in the editor needs no more than this; a new template is no item of a list yet.
export type TemplateRef = {
	id: number,
	title: string,
	// A new template still has the default name: its editor offers the hint in place of it.
	isTitleDefault?: boolean,
};

// The registry of layers of the page: the back press of the phone closes the last one opened.
export type TemplatesDialogLayers = {
	openLayer(id: string, close: () => void): void,
	closeLayer(id: string): void,
};

// "Use" of the preview the header of the shell shows on the phone inside the app.
export type TemplatesPreviewHeader = {
	label: string,
	busy: boolean,
	press: () => void,
};

export type TemplatesDialogOptions = {
	// The read-only editor of note.editor that shows a template by its id; the caller hands it over,
	// note.templates does not depend on the editor. Its `takeSnapshot()` gives the text it shows.
	previewComponent?: Object | null,
	// What "Use" does is the caller's: fill the open article or pick a place for a new one. The snapshot is
	// the text of the preview at the press of "Use"; null when the preview had none ready. A rejection
	// keeps the window open.
	onUse: (item: TemplateItem, snapshot: TemplateSnapshot | null) => Promise<void>,
	// Opens the template in its editor; `edit` asks for the edit mode at once.
	onOpen?: (item: TemplateRef, options: { edit: boolean }) => void,
	// The phone: the window takes the whole visible area, a tap on a card shows the template on all of it.
	phone?: boolean,
	// The phone inside the app: the header of the shell names the window and its back closes it, the window
	// has no row of its own with the title and the cross.
	nativeHeader?: boolean,
	// With the header of the shell: "Use" of the preview for its header, null once the cards are back.
	onPreviewHeader?: (header: TemplatesPreviewHeader | null) => void,
	layers?: TemplatesDialogLayers | null,
	// Told once, whatever closed the window.
	onClose?: () => void,
};

export type TemplatesDialogHandle = {
	close(): void,
};

function getMessage(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

function emptyTab(): TemplatesTabState
{
	return { items: [], nextCursor: null, loaded: false, stale: false };
}

// The pause in typing after which a search goes to the server.
const SEARCH_DELAY_MS = 300;

// How long a next page that failed is not asked again by the scroll or the arrows.
const MORE_RETRY_PAUSE_MS = 5000;

// The viewers the preview opens over the window: of pictures and files (ui.viewer) and of diagrams
// (note.editor). Toasts and the like stand in the same stack, but leave the Escape to the window.
const VIEWER_LAYER_SELECTOR = '.ui-viewer, .note-editor-diagram-fullscreen';

const TEMPLATES_DIALOG_LAYER = 'templates-dialog';

// The preview of the phone over the cards: the back press takes it off before the window.
const TEMPLATES_PREVIEW_LAYER = 'templates-dialog-preview';

// `ButtonOptions` declares icon options as required; a plain text button sets none of them.
function createButton(options: Partial<ButtonOptions>): Button
{
	return new Button(options as ButtonOptions);
}

// The question before a template goes to the bin; the editor of a template asks it too.
export function confirmTemplateDelete(text: string, heading: string = ''): Promise<boolean>
{
	return new Promise((resolve) => {
		let answered = false;
		const answer = (value: boolean): void => {
			if (!answered)
			{
				answered = true;
				resolve(value);
			}
		};

		const content = Tag.render`<div class="note-templates-confirm" data-testid="note-templates-confirm"></div>`;
		content.textContent = text;
		const title = heading === '' ? getMessage('NOTE_TEMPLATES_DELETE_CONFIRM_TITLE') : heading;
		// The same warning as the deletion of an article: a title, the consequence under it, the safe
		// answer filled and first.
		const dialog = new Dialog({
			title,
			content,
			hasOverlay: true,
			centerButtons: [
				createButton({
					text: getMessage('NOTE_TEMPLATES_CANCEL'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.FILLED,
					useAirDesign: true,
					dataset: { testid: 'note-templates-confirm-cancel' },
					onclick: () => {
						answer(false);
						dialog.hide();

						return {};
					},
				}),
				createButton({
					text: getMessage('NOTE_TEMPLATES_DELETE'),
					size: ButtonSize.LARGE,
					style: AirButtonStyle.PLAIN,
					useAirDesign: true,
					dataset: { testid: 'note-templates-confirm-delete' },
					onclick: () => {
						answer(true);
						dialog.hide();

						return {};
					},
				}),
			],
			events: {
				onShow: () => {
					content.closest('.popup-window')?.setAttribute('aria-label', title);
				},
				onHide: () => answer(false),
			} as Partial<DialogEvents> as DialogEvents,
		});

		NoteThemeContext.themeDialog(dialog, content, { extraClass: 'note-templates-confirm-dialog' });
		dialog.show();
	});
}

/**
 * The window "Templates": the tabs "Mine" and "Shared", a search over the tab and the preview of
 * the chosen template. The window stays vanilla `ui.system.dialog`, its contents are Vue and
 * live as long as the window does.
 */
class TemplatesDialog
{
	#options: TemplatesDialogOptions;
	#service: TemplateService = new TemplateService();
	#state: TemplatesDialogState;
	#dialog: Dialog | null = null;
	#app: VueApp | null = null;
	#disposed: boolean = false;
	// Tells the answer of a load whether it is still the latest one asked for.
	#loadToken: number = 0;

	// The list whose next page failed, and when: the scroll and the arrows leave it alone for a while.
	#failedMore: { source: object, at: number } | null = null;
	// The same for the answer of a search; the query is the one typed last, trimmed.
	#searchToken: number = 0;
	#searchTimer: ReturnType<typeof setTimeout> | null = null;
	#query: string = '';
	#popupId: string = '';
	// The visible area the window of the phone follows: the keyboard of the search takes the rest.
	#viewport: VisualViewport | null = null;
	#popupElement: HTMLElement | null = null;
	#preview: TemplatesPhonePreview | null = null;
	#fitToViewport: () => void = (): void => {
		const viewport = this.#viewport;
		if (viewport && this.#popupElement)
		{
			Dom.style(this.#popupElement, '--note-templates-dialog-top', `${viewport.offsetTop}px`);
			Dom.style(this.#popupElement, '--note-templates-dialog-height', `${viewport.height}px`);
		}
	};

	// The Escapes a viewer over the window took: the preview under it must not go back to the grid on them.
	#escapesOfLayers: WeakSet<Event> = new WeakSet();
	#onEscapeOverLayer: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' && this.#hasLayerAbove())
		{
			this.#escapesOfLayers.add(event);
			this.#holdEscape();
		}
	};

	constructor(options: TemplatesDialogOptions)
	{
		this.#options = options;
		this.#state = reactive({
			tab: 'mine',
			tabs: { mine: emptyTab(), all: emptyTab() },
			isLoading: true,
			usingId: null,
			isCreating: false,
			search: null,
			isSearching: false,
			isLoadingMore: false,
		});
	}

	open(): void
	{
		const container = Tag.render`<div class="note-templates-dialog__mount"></div>`;
		const title = getMessage('NOTE_TEMPLATES_TITLE');
		const nativeHeader = this.#hasNativeHeader();
		this.#dialog = new Dialog({
			title: nativeHeader ? '' : title,
			content: container,
			hasOverlay: true,
			hasCloseButton: !nativeHeader,
			closeByEsc: true,
			hasVerticalPadding: false,
			hasHorizontalPadding: false,
			events: {
				onHide: () => this.#dispose(),
			} as Partial<DialogEvents> as DialogEvents,
		});

		NoteThemeContext.themeDialog(this.#dialog, container, { extraClass: 'note-templates-dialog' });
		this.#dialog.show();

		const popup = container.closest('.popup-window') as HTMLElement | null;
		if (popup)
		{
			this.#popupId = popup.id;
			Dom.addClass(popup, '--no-footer');
			Dom.attr(popup, 'aria-label', title);
			Dom.attr(popup, 'data-testid', 'note-templates-dialog');
			const close = popup.querySelector<HTMLElement>('.ui-system-dialog__header-close-btn');
			if (close)
			{
				Dom.attr(close, { type: 'button', 'aria-label': getMessage('NOTE_TEMPLATES_CLOSE_ARIA') });
			}

			if (nativeHeader)
			{
				Dom.addClass(popup, '--native-header');
			}

			if (this.#options.phone)
			{
				this.#followViewport(popup);
				this.#takeFocusFromField(popup);
			}
		}

		this.#options.layers?.openLayer(TEMPLATES_DIALOG_LAYER, () => this.close());

		// Heard before the viewer itself, which closes and leaves on this very keydown.
		Event.bind(window, 'keydown', this.#onEscapeOverLayer, true);
		const headerSlot = nativeHeader ? null : popup?.querySelector<HTMLElement>('.ui-system-dialog__header-left');
		this.#mount(container, headerSlot ?? null);
		void this.#load(this.#state.tab).then(() => {
			this.#popup()?.adjustPosition({ forceBindPosition: true });
		});
	}

	close(): void
	{
		if (this.#dialog)
		{
			this.#dialog.hide();

			return;
		}

		this.#dispose();
	}

	#mount(container: HTMLElement, headerSlot: HTMLElement | null): void
	{
		const app = BitrixVue.createApp(TemplatesDialogComponent, {
			state: this.#state,
			previewComponent: this.#options.previewComponent ?? null,
			onUse: (item: TemplateItem, takeSnapshot: () => Promise<TemplateSnapshot | null>) => this.#use(
				item,
				takeSnapshot,
			),
			onOpen: (item: TemplateItem) => this.#openTemplate(item, true),
			onRename: (item: TemplateItem, title: string) => renameTemplate({
				item,
				title,
				reload: () => this.#reload(),
			}),
			onDelete: (item: TemplateItem) => deleteTemplate({
				item,
				confirm: confirmTemplateDelete,
				reload: () => this.#reload(),
			}),
			onVisibility: (item: TemplateItem, isPublic: boolean) => setTemplateVisibility({
				item,
				isPublic,
				reload: () => this.#reload(),
			}),
			onCopyLink: (item: TemplateItem) => copyTemplateLink(item.id),
			onCreate: () => this.#create(),
			onTab: (tab: TemplateListScope) => this.#switchTab(tab),
			holdEscape: () => this.#holdEscape(),
			isEscapeOfLayer: (event: Event) => this.#escapesOfLayers.has(event),
			onQuery: (query: string) => this.#onQuery(query),
			onMore: () => this.#more(),
			headerSlot,
			phone: this.#options.phone === true,
			nativeHeader: this.#hasNativeHeader(),
			onPreview: (preview: TemplatesPhonePreview | null) => this.#onPreview(preview),
		});
		app.mount(container);
		this.#app = app;
	}

	/**
	 * main.popup closes the window on the keyup of Escape, caught on the document before anything in the
	 * window hears it. The Escape that takes back a name being typed must not close the window as well.
	 */
	#holdEscape(): void
	{
		const popup = this.#popup();
		if (!popup)
		{
			return;
		}

		popup.setClosingByEsc(false);
		const release = (): void => {
			Event.unbind(document, 'keyup', release);
			setTimeout(() => {
				if (!this.#disposed)
				{
					popup.setClosingByEsc(true);
				}
			});
		};
		Event.bind(document, 'keyup', release);
	}

	/**
	 * A viewer opened from the preview (a picture, a diagram) lies over the window outside main.popup, so
	 * main.popup would close the window on its Escape as well. The popups over the window close
	 * themselves first and are left to it.
	 */
	#hasLayerAbove(): boolean
	{
		const own = this.#popup()?.getPopupContainer();
		const ownZIndex = own ? ZIndexManager.getComponent(own)?.getZIndex() : undefined;
		if (!own || ownZIndex === undefined)
		{
			return false;
		}

		const components = ZIndexManager.getStack(own.parentElement as HTMLElement)?.getComponents() ?? [];

		return components.some((component): boolean => {
			const element = component.getElement();

			return element !== null
				&& component.getZIndex() > ownZIndex
				&& element.matches(VIEWER_LAYER_SELECTOR)
				&& element.isConnected
				&& element.getClientRects().length > 0
			;
		});
	}

	#onPreview(preview: TemplatesPhonePreview | null): void
	{
		const layers = this.#options.layers;
		if (preview === null)
		{
			this.#preview = null;
			layers?.closeLayer(TEMPLATES_PREVIEW_LAYER);
		}
		else
		{
			// The first preview takes the layer; another one in its place keeps it.
			const opening = this.#preview === null;
			this.#preview = preview;
			if (opening)
			{
				this.#openPreviewLayer();
			}
		}

		this.#tellPreviewHeader();
	}

	// The registry takes the layer off before it calls it: a back refused while the template is applied
	// puts the layer back, so the next back is the preview's again and not the window's.
	#openPreviewLayer(): void
	{
		this.#options.layers?.openLayer(TEMPLATES_PREVIEW_LAYER, () => {
			if (this.#state.usingId !== null && this.#preview !== null && !this.#disposed)
			{
				this.#openPreviewLayer();

				return;
			}

			this.#preview?.back();
		});
	}

	#tellPreviewHeader(): void
	{
		if (!this.#hasNativeHeader() || this.#disposed)
		{
			return;
		}

		const preview = this.#preview;
		this.#options.onPreviewHeader?.(preview === null ? null : {
			label: getMessage('NOTE_TEMPLATES_INSERT_HEADER'),
			busy: this.#state.usingId !== null,
			press: () => preview.apply(),
		});
	}

	#hasNativeHeader(): boolean
	{
		return this.#options.phone === true && this.#options.nativeHeader === true;
	}

	// The keyboard of the field the window was opened from goes away: the window takes the focus itself,
	// not its search.
	#takeFocusFromField(popup: HTMLElement): void
	{
		if (!popup.hasAttribute('tabindex'))
		{
			Dom.attr(popup, 'tabindex', '-1');
		}

		popup.focus({ preventScroll: true });
		const active = document.activeElement;
		if (active instanceof HTMLElement && active !== popup && !popup.contains(active))
		{
			active.blur();
		}
	}

	#followViewport(popup: HTMLElement): void
	{
		Dom.addClass(popup, '--phone');
		this.#popupElement = popup;
		this.#viewport = window.visualViewport ?? null;
		if (this.#viewport)
		{
			Event.bind(this.#viewport, 'resize', this.#fitToViewport);
			Event.bind(this.#viewport, 'scroll', this.#fitToViewport);
			this.#fitToViewport();
		}
	}

	#popup(): Popup | null
	{
		return this.#popupId === '' ? null : PopupManager.getPopupById(this.#popupId);
	}

	/**
	 * Reads the list from its first page and on until it holds `depth` templates or ends: a list read
	 * again after a change keeps the pages scrolled to, and the template open in the preview with them.
	 */
	async #readPages(
		tab: TemplateListScope,
		query: string,
		depth: number,
		isCurrent: () => boolean,
	): Promise<{ items: TemplateItem[], nextCursor: TemplateListCursor | null }>
	{
		let list = await this.#service.list(tab, query);
		const items = toTemplateItems(list);
		let nextCursor = list?.nextCursor ?? null;
		while (nextCursor !== null && items.length < depth && isCurrent())
		{
			// eslint-disable-next-line no-await-in-loop
			list = await this.#service.list(tab, query, nextCursor);
			const known = new Set(items.map((item: TemplateItem): number => item.id));
			items.push(...toTemplateItems(list).filter((item: TemplateItem): boolean => !known.has(item.id)));
			nextCursor = list?.nextCursor ?? null;
		}

		return { items, nextCursor };
	}

	async #load(tab: TemplateListScope, depth: number = 0): Promise<boolean>
	{
		const token = ++this.#loadToken;
		this.#state.isLoading = true;
		try
		{
			const { items, nextCursor } = await this.#readPages(
				tab,
				'',
				depth,
				() => token === this.#loadToken && !this.#disposed,
			);
			if (token !== this.#loadToken || this.#disposed)
			{
				return false;
			}

			this.#state.tabs[tab] = { items, nextCursor, loaded: true, stale: false };
			this.#state.isLoading = false;

			return true;
		}
		catch (error)
		{
			if (token !== this.#loadToken || this.#disposed)
			{
				return false;
			}

			this.#state.isLoading = false;
			this.#notifyLoadError(error, () => {
				if (this.#state.tab === tab)
				{
					void this.#load(tab).then((loaded: boolean) => {
						if (loaded)
						{
							this.#onQuery(this.#query);
						}
					});
				}
			});

			return false;
		}
	}

	// A tab is read the first time it is shown and again once a change made elsewhere left it stale.
	#switchTab(tab: TemplateListScope): void
	{
		if (this.#disposed || tab === this.#state.tab)
		{
			return;
		}

		this.#state.tab = tab;
		this.#failedMore = null;
		this.#dropSearch();
		const state = this.#state.tabs[tab];
		if (!state.loaded || state.stale)
		{
			void this.#load(tab).then((loaded: boolean) => {
				if (loaded)
				{
					this.#onQuery(this.#query);
				}
			});

			return;
		}

		this.#onQuery(this.#query);
	}

	#notifyLoadError(error: unknown, retry: () => void): void
	{
		const failure = NoteRequestError.fromRejection(error);
		notifyWithAction({
			content: failure.isRequestFailure || failure.message === ''
				? getMessage('NOTE_TEMPLATES_LOAD_ERROR')
				: Text.encode(failure.message),
			action: 'retry',
			error: true,
			onAction: () => {
				if (!this.#disposed)
				{
					retry();
				}
			},
		});
	}

	// The window holds a page of the tab only, so a search asks the server after a pause; the list is
	// narrowed by the query meanwhile.
	#onQuery(query: string): void
	{
		this.#failedMore = null;
		this.#query = String(query ?? '').trim();
		if (this.#query === '')
		{
			this.#dropSearch();

			return;
		}

		this.#cancelSearchTimer();
		this.#searchToken += 1;
		this.#state.isSearching = true;
		const search = this.#query;
		const tab = this.#state.tab;
		this.#searchTimer = setTimeout(() => {
			this.#searchTimer = null;
			void this.#search(tab, search);
		}, SEARCH_DELAY_MS);
	}

	async #search(tab: TemplateListScope, query: string, depth: number = 0): Promise<boolean>
	{
		const token = ++this.#searchToken;
		this.#state.isSearching = true;
		try
		{
			const { items, nextCursor } = await this.#readPages(
				tab,
				query,
				depth,
				() => token === this.#searchToken && !this.#disposed,
			);
			if (token !== this.#searchToken || this.#disposed)
			{
				return false;
			}

			this.#state.search = { tab, query, items, nextCursor };
			this.#state.isSearching = false;

			return true;
		}
		catch (error)
		{
			if (token !== this.#searchToken || this.#disposed)
			{
				return false;
			}

			this.#state.isSearching = false;
			this.#notifyLoadError(error, () => {
				if (this.#query === query && this.#state.tab === tab)
				{
					void this.#search(tab, query);
				}
			});

			return false;
		}
	}

	/**
	 * The next page of what the window shows - the tab, or the answer to the search typed - added under
	 * it. A list read again or a search asked anew while the page is on its way leaves the page unused.
	 * A page that failed is asked again at once by the retry of its toast (`force`), by the scroll and the
	 * arrows only after a pause: they would ask it, and toast its failure, on every move. Another tab or
	 * query lifts the pause.
	 */
	async #more(force: boolean = false): Promise<void>
	{
		const tab = this.#state.tab;
		const search = this.#state.search;
		const searching = this.#query !== '';
		if (searching && (search === null || search.tab !== tab || search.query !== this.#query))
		{
			return;
		}

		const source = searching && search !== null ? search : this.#state.tabs[tab];
		const cursor = source.nextCursor;
		if (
			cursor === null
			|| (!force && this.#isMorePaused(source))
			|| this.#disposed
			|| this.#state.isLoadingMore
			|| this.#state.isLoading
			|| this.#state.isSearching
		)
		{
			return;
		}

		const loadToken = this.#loadToken;
		const searchToken = this.#searchToken;
		const isCurrent = (): boolean => !this.#disposed
			&& loadToken === this.#loadToken
			&& searchToken === this.#searchToken
			&& tab === this.#state.tab
		;
		this.#state.isLoadingMore = true;
		try
		{
			const list = await this.#service.list(tab, searching ? this.#query : '', cursor);
			if (!isCurrent())
			{
				return;
			}

			const known = new Set(source.items.map((item: TemplateItem): number => item.id));
			const added = toTemplateItems(list).filter((item: TemplateItem): boolean => !known.has(item.id));
			source.items = [...source.items, ...added];
			source.nextCursor = list?.nextCursor ?? null;
			this.#failedMore = null;
		}
		catch (error)
		{
			if (isCurrent())
			{
				this.#failedMore = { source, at: Date.now() };
				this.#notifyLoadError(error, () => {
					void this.#more(true);
				});
			}
		}
		finally
		{
			this.#state.isLoadingMore = false;
		}
	}

	#isMorePaused(source: object): boolean
	{
		return this.#failedMore !== null
			&& this.#failedMore.source === source
			&& Date.now() - this.#failedMore.at < MORE_RETRY_PAUSE_MS
		;
	}

	// Back to the list as it came: no answer still on its way may change it.
	#dropSearch(): void
	{
		this.#cancelSearchTimer();
		this.#searchToken += 1;
		this.#state.search = null;
		this.#state.isSearching = false;
	}

	#cancelSearchTimer(): void
	{
		if (this.#searchTimer !== null)
		{
			clearTimeout(this.#searchTimer);
			this.#searchTimer = null;
		}
	}

	/**
	 * After a change the tab shown is read again as deep as it was read, and the other one is left stale: a
	 * hidden template leaves "Shared", a renamed one changes in both. A search under way is asked
	 * again: the answer it holds may be the one the change made stale.
	 */
	async #reload(): Promise<TemplateItem[]>
	{
		const tab = this.#state.tab;
		for (const other of Object.keys(this.#state.tabs) as TemplateListScope[])
		{
			if (other !== tab && this.#state.tabs[other].loaded)
			{
				this.#state.tabs[other].stale = true;
			}
		}

		const search = this.#state.search;
		const searchDepth = search !== null && search.tab === tab && search.query === this.#query
			? search.items.length
			: 0
		;
		if (this.#disposed || !await this.#load(tab, this.#state.tabs[tab].items.length))
		{
			throw new Error('note.templates: the list was not read');
		}

		if (this.#query !== '')
		{
			this.#cancelSearchTimer();
			if (!await this.#search(tab, this.#query, searchDepth))
			{
				throw new Error('note.templates: the search was not read');
			}

			return this.#state.search?.items ?? [];
		}

		return this.#state.tabs[tab].items;
	}

	/**
	 * "New template" makes an empty personal one and opens it in the editor (AC-024). A failure keeps the
	 * window for another try; a press while the first is under way does nothing.
	 */
	async #create(): Promise<void>
	{
		if (this.#state.isCreating || this.#disposed)
		{
			return;
		}

		this.#state.isCreating = true;
		let created: TemplateRef | null = null;
		try
		{
			const answer = await this.#service.create();
			created = { id: Number(answer?.id ?? 0), title: String(answer?.title ?? '') };
		}
		catch (error)
		{
			this.#state.isCreating = false;
			if (this.#disposed)
			{
				return;
			}

			const failure = NoteRequestError.fromRejection(error);
			notifyWithAction({
				content: failure.isRequestFailure || failure.message === ''
					? getMessage('NOTE_TEMPLATES_REQUEST_ERROR')
					: Text.encode(failure.message),
				action: 'retry',
				error: true,
				onAction: () => {
					void this.#create();
				},
			});

			return;
		}

		this.#state.isCreating = false;
		if (created.id <= 0 || this.#disposed)
		{
			return;
		}

		this.#openTemplate({ ...created, isTitleDefault: true }, true);
	}

	async #use(item: TemplateItem, takeSnapshot: () => Promise<TemplateSnapshot | null>): Promise<void>
	{
		if (this.#state.usingId !== null)
		{
			return;
		}

		this.#state.usingId = item.id;
		this.#tellPreviewHeader();
		try
		{
			const snapshot = await takeSnapshot();
			if (this.#disposed)
			{
				return;
			}

			await this.#options.onUse(item, snapshot);
		}
		catch
		{
			// The caller tells what went wrong; the window stays for another try.
			this.#state.usingId = null;
			this.#tellPreviewHeader();

			return;
		}

		this.#state.usingId = null;
		this.close();
	}

	#openTemplate(item: TemplateRef, edit: boolean): void
	{
		this.close();
		this.#options.onOpen?.(
			{ id: item.id, title: item.title, isTitleDefault: item.isTitleDefault === true },
			{ edit },
		);
	}

	#dispose(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		Event.unbind(window, 'keydown', this.#onEscapeOverLayer, true);
		if (this.#viewport)
		{
			Event.unbind(this.#viewport, 'resize', this.#fitToViewport);
			Event.unbind(this.#viewport, 'scroll', this.#fitToViewport);
			this.#viewport = null;
		}

		this.#popupElement = null;
		if (this.#preview !== null)
		{
			this.#preview = null;
			this.#options.layers?.closeLayer(TEMPLATES_PREVIEW_LAYER);
		}

		this.#options.layers?.closeLayer(TEMPLATES_DIALOG_LAYER);
		this.#loadToken += 1;
		this.#dropSearch();
		this.#app?.unmount();
		this.#app = null;
		this.#dialog = null;
		this.#options.onClose?.();
	}
}

export function openTemplatesDialog(options: TemplatesDialogOptions): TemplatesDialogHandle
{
	const dialog = new TemplatesDialog(options);
	dialog.open();

	return {
		close: () => dialog.close(),
	};
}
