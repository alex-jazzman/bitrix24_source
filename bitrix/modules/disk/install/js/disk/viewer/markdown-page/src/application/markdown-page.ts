import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Loader } from 'ui.loader';

import { type EditModeState, type MountContext } from 'disk.document-header';
import { ErrorKind, type ErrorKindValue } from '../const/error-code';
import { chooseDocumentModel } from '../feature/document-model/document-model';
import { loadDocument } from '../feature/load-document/load-document';
import { type DocumentAnchor } from '../feature/edit-anchor/edit-anchor';
import { pageNewVersionNotice } from '../feature/new-version-notice/new-version-notice';
import { subscribeToContentUpdated } from '../infrastructure/pull/content-updated/content-updated';
import { subscribeToEditReleased } from '../infrastructure/pull/edit-released/edit-released';
import { type PreviewData } from '../infrastructure/service/markdown-editor/types';
import { type Measurement } from '../lib/measure-copy/measure-copy';
import { browserScheduler, type Scheduler } from '../lib/scheduler/scheduler';
import {
	createPageState,
	enterEdit,
	getErrorKind,
	leaveEdit,
	markFailed,
	markReady,
	normalizeDocumentState,
	withDocument,
} from '../model/page-state/page-state';
import { type DocumentState, type PageState } from '../model/page-state/types';
import { DocumentArea } from './document-area/document-area';
import { EditModeController, type EditModeDeps, type EditorPanel } from './edit-mode/edit-mode';
import { EditTransition, type TransitionLayout } from './edit-transition/edit-transition';
import { headerMount } from './header-mount';
import { SplitPreviewMediaQuery } from './split-preview/split-preview';

/** TPL-01: the options the template of `bitrix:disk.file.viewer-markdown` encodes for the page. */
export type MarkdownPageOptions = {
	name: string,
	contentUrl: string,
	downloadUrl: string,
	portalUrl: string,
	// the description of the header for this opening; null - the page has no header at all
	composition: unknown | null,
	document: DocumentState,
	mode: 'view',
	// the theme of the portal of the user; the shell of the page is always light
	theme?: 'light' | 'dark',
};

/** @internal What the tests of the page replace in the editing mode; the page fills in the view itself. */
export type MarkdownPageDeps = Omit<EditModeDeps, 'view' | 'onDocument'>;

const HeaderContainerSelector = '.disk-document-header-container';
const PullTagPattern = /^object_(\d+)$/;
const ContentSelector = '[data-testid="disk-md-viewer-content"]';
const DocumentRegionPhrase = 'DISK_MARKDOWN_PAGE_DOCUMENT_REGION_ARIA';
// a quick editor shows no loader: it would only flash (AC-006)
export const EditorLoaderDelayMs = 300;
// a quick first open shows no loader either (AC-016)
export const DocumentLoaderDelayMs = EditorLoaderDelayMs;
const DocumentLoadingModifier = 'disk-md-viewer-page__content--document-loading';

type FirstOpen = { timer: number | null, layer: { container: HTMLElement, loader: Loader } | null };

const ErrorMessages: Record<ErrorKindValue, string> = Object.freeze({
	[ErrorKind.SizeLimit]: 'DISK_MARKDOWN_PAGE_ERROR_SIZE_LIMIT',
	[ErrorKind.Unavailable]: 'DISK_MARKDOWN_PAGE_ERROR_UNAVAILABLE',
	[ErrorKind.Generic]: 'DISK_MARKDOWN_PAGE_ERROR_GENERIC',
});

/**
 * The page of a Markdown file opened in a tab of its own: the header of documents on top and, under
 * it, the area which shows the loading, the document in its sandboxed frame or the failure with a way
 * to download the same revision. The document itself never becomes a part of this page.
 */
export class MarkdownPage
{
	#root: HTMLElement;
	#options: MarkdownPageOptions;
	#state: PageState;
	#content: HTMLElement | null = null;
	// the area of the document: made once, it lives in the content as long as the page does
	#area: DocumentArea | null = null;
	// what the content shows beside the area: the loading or the failure
	#transient: HTMLElement | null = null;
	#isMounted: boolean = false;
	#deps: MarkdownPageDeps;
	#editMode: EditModeController | null = null;
	#editorLoading: HTMLElement | null = null;
	#isEditorLoading: boolean = false;
	#previewHost: HTMLElement | null = null;
	// the panel of the editor and its way in and out; null - the panel is closed or closing
	#panel: HTMLElement | null = null;
	// the host of the field of the editor in the panel
	#field: HTMLElement | null = null;
	#transition: EditTransition | null = null;
	// the measurement of the document at the width of the column, made while the session is being taken
	#premeasuring: Promise<void> | null = null;
	// the width of the window told while the panel is out: the split and the overlay change without the slide
	#media: MediaQueryList | null = null;
	#loaderTimer: number | null = null;
	#loader: { container: HTMLElement, loader: Loader } | null = null;
	// the wait of the first open of the document until its first render is shown; null - none is waited for
	#firstOpen: FirstOpen | null = null;
	// what the area showed when the panel opened: the initial render of the editing
	#enteredFrame: HTMLIFrameElement | null = null;
	#enteredRender: PreviewData | null = null;
	#loadId: number = 0;
	// the render of the server behind the document shown; null - none shown, or it is on its way
	#shownRender: PreviewData | null = null;

	constructor(root: HTMLElement, options: MarkdownPageOptions, deps: MarkdownPageDeps = {})
	{
		if (!Type.isElementNode(root))
		{
			throw new TypeError('BX.Disk.Viewer.MarkdownPage: the root is not an element');
		}

		this.#root = root;
		this.#options = normalizeOptions(options);
		this.#state = createPageState(this.#options.document);
		this.#deps = deps;
	}

	#getScheduler(): Scheduler
	{
		return this.#deps.scheduler ?? browserScheduler;
	}

	mount(): void
	{
		if (this.#isMounted)
		{
			return;
		}

		this.#isMounted = true;
		this.#content = this.#findContent();
		this.#createArea();
		this.#createEditMode();
		this.#mountHeader();
		this.#watchNewVersions();
		this.#showDocument(this.#options.contentUrl);
		void this.#editMode?.start();
	}

	/**
	 * @internal Not a part of the page contract; exposed for the tests of the extension.
	 */
	getState(): PageState
	{
		return this.#state;
	}

	/**
	 * @internal Not a part of the page contract; exposed for the tests of the extension.
	 */
	getEditMode(): EditModeController | null
	{
		return this.#editMode;
	}

	#createArea(): void
	{
		this.#area = new DocumentArea({
			win: window,
			name: this.#options.name,
			label: getMessage(DocumentRegionPhrase),
		});
		Dom.clean(this.#content);
		Dom.append(this.#area.getElement(), this.#content);
	}

	/** The editing in place exists only where the server offers it (DTO-02 `edit`): else the page is a viewer. */
	#createEditMode(): void
	{
		const edit = this.#state.document.edit;
		if (edit === null)
		{
			return;
		}

		this.#editMode = new EditModeController(
			{
				edit,
				document: this.#state.document,
				contentUrl: this.#options.contentUrl,
				name: this.#options.name,
				theme: this.#options.theme,
			},
			{
				...this.#deps,
				view: {
					setEditorLoading: (isLoading: boolean): void => this.#setEditorLoading(isLoading),
					prepareEditorPanel: (layout: TransitionLayout): void => this.#prepareEditorPanel(layout),
					openEditorPanel: (layout: TransitionLayout): EditorPanel => this.#openEditorPanel(layout),
					closeEditorPanel: (): Promise<void> => this.#closeEditorPanel(),
					showDocument: (contentUrl: string): void => {
						void this.#loadDocument(contentUrl);
					},
					isInitialRenderShown: (): boolean => this.#isInitialRenderShown(),
					readDocumentAnchor: (): DocumentAnchor | null => this.#area?.readAnchor() ?? null,
					applyDocumentAnchor: (anchor: DocumentAnchor): void => this.#area?.applyAnchor(anchor),
					getDocumentMeasurement: (): Measurement | null => this.#area?.getMeasurement() ?? null,
					mountPreview: (content: (host: HTMLElement) => void): void => this.#mountPreview(content),
					revealEditor: (): void => this.#revealEditor(),
					unmountPreview: (): void => this.#unmountPreview(),
					getShownRender: (): PreviewData | null => this.#shownRender,
					getDocumentArea: (): DocumentArea | null => this.#area,
					setDocumentAreaVisible: (isVisible: boolean): void => this.#setDocumentAreaVisible(isVisible),
				},
				onDocument: (document: DocumentState): void => {
					this.#state = withDocument(this.#state, document);
				},
			},
		);
		this.#editMode.subscribeToState((state: EditModeState) => {
			this.#state = state.isActive ? enterEdit(this.#state) : leaveEdit(this.#state);
		});
	}

	#watchNewVersions(): void
	{
		const { pullTag } = this.#state.document;
		const match = Type.isStringFilled(pullTag) ? PullTagPattern.exec(pullTag) : null;
		if (match === null)
		{
			return;
		}

		subscribeToContentUpdated();
		subscribeToEditReleased();
		pageNewVersionNotice.watch({
			objectId: Number(match[1]),
			pullTag,
			onShow: (notice: HTMLElement): void => {
				Dom.insertBefore(notice, this.#content);
			},
		});
	}

	#mountHeader(): void
	{
		const container = this.#root.querySelector(HeaderContainerSelector);
		// The header is drawn from the description and from nothing else: none described - none drawn.
		if (this.#options.composition === null || !Type.isElementNode(container))
		{
			return;
		}

		const context: MountContext = {
			// A page without the editing writes nothing, but the header asks for an adapter all the same.
			adapter: this.#editMode?.editorAdapter ?? {
				subscribeToSaveStatus: (): (() => void) => () => {},
				retrySave: (): Promise<void> => Promise.resolve(),
				canRetrySave: (): boolean => false,
			},
			boostContainerId: `disk-md-viewer-boost-${Text.getRandom(8)}`,
			logoUrl: this.#options.portalUrl,
			// The editing, where there is any, happens right on the page and never leads away from it.
			editUrl: '',
			sessionBoost: null,
			shouldShowPromoImmediately: false,
			shouldRenderNameAsPageHeading: true,
			composition: this.#options.composition,
		};
		if (this.#editMode !== null)
		{
			context.editModeAdapter = this.#editMode;
		}

		headerMount.create(container as HTMLElement, context);
	}

	#showDocument(contentUrl: string): void
	{
		this.#renderLoading();
		this.#startFirstOpen();
		void this.#loadDocument(contentUrl);
	}

	/** A slow first open shows the loader over the area after a while; a quick one shows nothing (AC-016). */
	#startFirstOpen(): void
	{
		this.#endFirstOpen();
		const wait: FirstOpen = { timer: null, layer: null };
		this.#firstOpen = wait;
		Dom.addClass(this.#content, DocumentLoadingModifier);
		wait.timer = this.#getScheduler().setTimeout((): void => {
			wait.timer = null;
			if (this.#firstOpen === wait)
			{
				wait.layer = this.#showDocumentLoader();
			}
		}, DocumentLoaderDelayMs);
	}

	#showDocumentLoader(): FirstOpen['layer']
	{
		const container: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__document-loader" data-testid="disk-md-viewer-loader"></div>
		`;
		Dom.append(container, this.#content);
		const loader = new Loader({ target: container, type: 'BULLET' });
		loader.render();
		loader.show();

		return { container, loader };
	}

	#endFirstOpen(): void
	{
		const wait = this.#firstOpen;
		if (wait === null)
		{
			return;
		}

		this.#firstOpen = null;
		if (wait.timer !== null)
		{
			this.#getScheduler().clearTimeout(wait.timer);
		}

		if (wait.layer !== null)
		{
			wait.layer.loader.hide();
			wait.layer.container.remove();
		}

		Dom.removeClass(this.#content, DocumentLoadingModifier);
	}

	async #loadDocument(contentUrl: string): Promise<void>
	{
		this.#loadId += 1;
		const loadId = this.#loadId;
		this.#shownRender = null;
		const result = await loadDocument(contentUrl);
		if (loadId !== this.#loadId)
		{
			// the editor or another revision took the area while the document was on its way
			return;
		}

		if (result.success)
		{
			this.#state = markReady(this.#state);
			this.#shownRender = { html: result.render.html, diagrams: result.render.diagrams };
			this.#renderDocument(result.render.html, result.blocks);

			return;
		}

		this.#state = markFailed(this.#state, result.errorCode);
		this.#renderError();
	}

	#findContent(): HTMLElement
	{
		const content = this.#root.querySelector(ContentSelector);
		if (Type.isElementNode(content))
		{
			return content as HTMLElement;
		}

		// A root without the area of the template still gets one, so the page has a place to speak in.
		const created: HTMLElement = Tag.render`
			<main class="disk-md-viewer-page__content" data-testid="disk-md-viewer-content"></main>
		`;
		Dom.append(created, this.#root);

		return created;
	}

	#renderLoading(): void
	{
		const status: HTMLElement = Tag.render`
			<p class="disk-md-viewer-page__loading" data-testid="disk-md-viewer-loading"></p>
		`;
		status.textContent = getMessage('DISK_MARKDOWN_PAGE_LOADING_ARIA');

		this.#area?.clear();
		this.#area?.setHidden(false);
		this.#replaceContent(status);
		Dom.attr(this.#content, 'aria-busy', 'true');
	}

	/** The area shows the document by itself: on the load of its frame and, in the area model, its measurement. */
	#renderDocument(html: string, blocks: string[]): void
	{
		this.#replaceContent(null);
		this.#area?.setHidden(false);
		const model = chooseDocumentModel(this.#state.document.edit, html);
		const wait = this.#firstOpen;
		if (wait === null)
		{
			void this.#area?.show({ html, blocks }, model);

			return;
		}

		// the first open stays busy until the area shows its first render; a cancelled show does not end it
		Dom.attr(this.#content, 'aria-busy', 'true');
		void this.#area?.show({ html, blocks }, model).then((isShown: boolean): void => {
			if (isShown && this.#firstOpen === wait)
			{
				this.#endFirstOpen();
				Dom.attr(this.#content, 'aria-busy', null);
			}
		});
	}

	/** From the press of "Edit" to the ready editor, or to the refusal: the area says it is busy (AC-006). */
	#setEditorLoading(isLoading: boolean): void
	{
		this.#isEditorLoading = isLoading;
		this.#editorLoading?.remove();
		this.#editorLoading = null;
		if (!isLoading)
		{
			// a loader already shown stays until the field is revealed or the panel closes
			this.#clearLoaderTimer();
			Dom.attr(this.#content, 'aria-busy', null);

			return;
		}

		const status: HTMLElement = Tag.render`
			<p class="disk-md-viewer-page__loading" data-testid="disk-md-editor-loading"></p>
		`;
		status.textContent = getMessage('DISK_MARKDOWN_PAGE_EDITOR_LOADING_ARIA');
		this.#editorLoading = status;
		Dom.append(status, this.#content);
		Dom.attr(this.#content, 'aria-busy', 'true');
	}

	/** The split of the area model: the copy measures the document at the width of the column ahead of the slide. */
	#prepareEditorPanel(layout: TransitionLayout): void
	{
		this.#premeasuring = null;
		const area = this.#area;
		const content = this.#content;
		if (layout !== 'split' || area === null || content === null || area.getModel() !== 'area')
		{
			return;
		}

		const element = area.getElement();
		// the column is half of the content; what the region takes for its scrollbar is not a part of the document
		const width = Math.round(content.clientWidth / 2) - (element.offsetWidth - element.clientWidth);
		this.#premeasuring = area.premeasure(width).catch(() => {});
	}

	/** The panel slides in at once; the measurement made ahead is waited for a frame at most, else it comes after. */
	#openEditorPanel(layout: TransitionLayout): EditorPanel
	{
		// a document still on its way does not take the area from the editing; the busy state is the editor's now
		this.#loadId += 1;
		this.#endFirstOpen();
		this.#transient?.remove();
		this.#transient = null;
		this.#enteredFrame = this.#area?.getFrame() ?? null;
		this.#enteredRender = this.#shownRender;

		const panel: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__editor" data-testid="disk-md-editor"></div>
		`;
		const field: HTMLElement = Tag.render`
			<div
				class="disk-md-viewer-page__editor-field disk-md-viewer-page__editor-field--pending"
				data-testid="disk-md-editor-field"
			></div>
		`;
		Dom.append(field, panel);
		const transition = new EditTransition({
			win: window,
			panel,
			area: this.#area as DocumentArea,
			content: this.#content as HTMLElement,
		});
		this.#panel = panel;
		this.#field = field;
		this.#transition = transition;
		this.#watchWidth();

		return { host: field, opened: this.#slideIn(panel, transition, layout) };
	}

	/** Only the editing that offers the preview splits in a wide window: else the layout is the same at any width. */
	#watchWidth(): void
	{
		this.#unwatchWidth();
		const win = (this.#deps.win ?? window) as Partial<Window>;
		if (this.#state.document.edit?.preview !== true || !Type.isFunction(win.matchMedia))
		{
			return;
		}

		this.#media = win.matchMedia(SplitPreviewMediaQuery);
		Event.bind(this.#media, 'change', this.#onWidthChange);
	}

	#unwatchWidth(): void
	{
		if (this.#media !== null)
		{
			Event.unbind(this.#media, 'change', this.#onWidthChange);
			this.#media = null;
		}
	}

	/** Across the threshold the layout changes at once: a running slide is brought to its end first (AC-010). */
	#onWidthChange = (): void => {
		this.#transition?.setLayout(this.#media?.matches === true ? 'split' : 'overlay');
	};

	/** The message of the preview: the area goes or comes back, the layout is set at once. */
	#setDocumentAreaVisible(isVisible: boolean): void
	{
		this.#area?.setHidden(!isVisible);
		const transition = this.#transition;
		const layout = transition?.getLayout() ?? null;
		if (transition !== null && layout !== null)
		{
			transition.setLayout(layout);
		}
	}

	async #slideIn(panel: HTMLElement, transition: EditTransition, layout: TransitionLayout): Promise<void>
	{
		const premeasuring = this.#premeasuring;
		this.#premeasuring = null;
		if (premeasuring !== null)
		{
			await Promise.race([premeasuring, nextFrame()]);
		}

		if (this.#panel !== panel)
		{
			return;
		}

		Dom.append(panel, this.#content);
		await transition.enter(layout);
		if (this.#panel === panel && this.#isEditorLoading)
		{
			this.#scheduleLoader(panel);
		}
	}

	/** The panel slides back; the layout of the view comes back in its last frame. */
	async #closeEditorPanel(): Promise<void>
	{
		const panel = this.#panel;
		const transition = this.#transition;
		this.#panel = null;
		this.#field = null;
		this.#transition = null;
		this.#unwatchWidth();
		this.#hideLoader();
		if (panel === null || transition === null)
		{
			return;
		}

		await transition.leave();
		panel.remove();
	}

	/**
	 * The area shows the render taken at the entry, in the model the page would choose for it: a frame of another
	 * model (AC-002) is not the initial render, the document is loaded over it.
	 */
	#isInitialRenderShown(): boolean
	{
		const area = this.#area;
		const frame = this.#enteredFrame;
		const render = this.#enteredRender;
		if (area === null || frame === null || render === null || area.getFrame() !== frame)
		{
			return false;
		}

		return area.getModel() === chooseDocumentModel(this.#state.document.edit, render.html);
	}

	/** The editor is still waited for in the panel that is out: after a while the loader says so. */
	#scheduleLoader(panel: HTMLElement): void
	{
		this.#hideLoader();
		this.#loaderTimer = this.#getScheduler().setTimeout((): void => {
			this.#loaderTimer = null;
			if (this.#panel === panel && this.#isEditorLoading)
			{
				this.#showLoader(panel);
			}
		}, EditorLoaderDelayMs);
	}

	#showLoader(panel: HTMLElement): void
	{
		const container: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__editor-loader" data-testid="disk-md-editor-loader"></div>
		`;
		Dom.append(container, panel);
		const loader = new Loader({ target: container, type: 'BULLET' });
		loader.render();
		loader.show();
		this.#loader = { container, loader };
	}

	/** The field is ready: the loader goes, the field fades in (AC-015). */
	#revealEditor(): void
	{
		const field = this.#field;
		this.#hideLoader();
		if (field === null)
		{
			return;
		}

		Dom.removeClass(field, 'disk-md-viewer-page__editor-field--pending');
		void this.#transition?.reveal(field);
	}

	#clearLoaderTimer(): void
	{
		if (this.#loaderTimer !== null)
		{
			this.#getScheduler().clearTimeout(this.#loaderTimer);
			this.#loaderTimer = null;
		}
	}

	#hideLoader(): void
	{
		this.#clearLoaderTimer();
		if (this.#loader !== null)
		{
			this.#loader.loader.hide();
			this.#loader.container.remove();
			this.#loader = null;
		}
	}

	/** The area is split: the editor on the left, the place of the preview beside it. */
	#mountPreview(content: (host: HTMLElement) => void): void
	{
		this.#unmountPreview();
		const host: HTMLElement = Tag.render`<div class="disk-md-viewer-page__preview-host"></div>`;
		this.#previewHost = host;
		Dom.append(host, this.#content);
		content(host);
	}

	#unmountPreview(): void
	{
		this.#previewHost?.remove();
		this.#previewHost = null;
	}

	#renderError(): void
	{
		const message: HTMLElement = Tag.render`<p class="disk-md-viewer-page__error-message"></p>`;
		message.textContent = getMessage(ErrorMessages[getErrorKind(this.#state)]);

		const error: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__error" role="alert" data-testid="disk-md-viewer-error">
				${message}
			</div>
		`;

		if (Type.isStringFilled(this.#options.downloadUrl))
		{
			Dom.append(this.#createDownloadButton(), error);
		}

		this.#endFirstOpen();
		this.#area?.clear();
		this.#area?.setHidden(true);
		this.#replaceContent(error);
	}

	#createDownloadButton(): HTMLElement
	{
		return new Button({
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.MEDIUM,
			// The button is here for its text - but ui.buttons asks for the icon anyway.
			collapsedIcon: '',
			text: getMessage('DISK_MARKDOWN_PAGE_DOWNLOAD'),
			link: this.#options.downloadUrl,
			props: { download: '' },
			className: 'disk-md-viewer-page__download',
			dataset: { testid: 'disk-md-viewer-error-download' },
		}).render();
	}

	/** The area of the document stays: only what is shown beside it is replaced. */
	#replaceContent(node: HTMLElement | null): void
	{
		this.#unmountPreview();
		this.#transient?.remove();
		this.#transient = node;
		Dom.attr(this.#content, 'aria-busy', null);
		if (node !== null)
		{
			Dom.append(node, this.#content);
		}
	}
}

function nextFrame(): Promise<void>
{
	return new Promise((resolve: () => void): void => {
		requestAnimationFrame((): void => resolve());
	});
}

function normalizeOptions(options: MarkdownPageOptions): MarkdownPageOptions
{
	const raw: Record<string, unknown> = Type.isPlainObject(options) ? options : {};

	return {
		name: Type.isString(raw.name) ? raw.name : '',
		contentUrl: Type.isString(raw.contentUrl) ? raw.contentUrl : '',
		downloadUrl: Type.isString(raw.downloadUrl) ? raw.downloadUrl : '',
		portalUrl: Type.isString(raw.portalUrl) ? raw.portalUrl : '',
		composition: Type.isNil(raw.composition) ? null : raw.composition,
		document: normalizeDocumentState(raw.document),
		mode: 'view',
		theme: raw.theme === 'dark' ? 'dark' : 'light',
	};
}

function getMessage(code: string): string
{
	const message = Loc.getMessage(code);

	return Type.isStringFilled(message) ? message : '';
}
