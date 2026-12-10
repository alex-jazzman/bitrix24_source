import { Dom, Event, Loc, Type } from 'main.core';
import { BIcon } from 'ui.icon-set.api.vue';
import { FocusMonitor } from 'ui.a11y';

import { ActionMenuService } from 'note.ui.action-menu';
import { isInsideMobileApp } from 'note.ui.mobile-bridge';

import { AttachmentNodeViewBaseComponent } from './attachment-base';
import { HtmlFrameCardComponent } from './html-frame-card';
import { openHtmlFrameFullscreen } from './html-frame-fullscreen';
import { canSwitchFileView, isHtmlFileName } from '../../extensions/attachments/file-view-commands';
import { ImageAlignCenterIcon, ImageAlignLeftIcon, ImageAlignRightIcon } from '../ui/icons';
import { normalizeFileSize } from '../../utils/file-size';
import { isMobileLayoutReactive } from '../../utils/mobile-layout-state';
import { endMotion, playSize, prefersReducedMotion } from '../../utils/size-motion';

// A window folded to a plaque keeps its page this long, hidden, so opening it again shows the page at once; a
// block scrolled out of sight lets it go sooner. Mutable for tests only.
export const FILE_FRAME_KEEP = { ms: 60000 };
const FRAME_RELEASE_RETRY_MS = 100;
// How long a frame let go waits for its fade to end at most: past it, it goes whatever.
const FRAME_RELEASE_WAIT_MS = 1000;

/**
 * A file: a plaque with its name and size. An HTML file shown as a page is a frame (HtmlFrameCard) with its
 * name and quiet actions in a head above it; the menu "more" of the head and of the plaque holds the view, the
 * alignment and the download. The switch keeps the block: the plaque and the frame cross
 * fade while the block takes the new height in one move.
 */
const ALIGN_ICONS = { left: ImageAlignLeftIcon, center: ImageAlignCenterIcon, right: ImageAlignRightIcon };

// The alignment of a window in its menu "more": one row of three buttons, the current one lit as in the toolbar of
// an image. Up and down move between the rows of the menu as ever, left and right - between the buttons of the
// row; a press aligns and closes the menu, as a press on any other item does.
function alignMenuRow(alignMenu: Object): Object
{
	const buttons = ['left', 'center', 'right'].map((value) => {
		const current = alignMenu.align === value;
		const className = 'note-editor-file-menu-align__btn';
		const button = Dom.create('button', {
			props: {
				type: 'button',
				className: current ? `${className} ${className}--active` : className,
				// Static markup of the icon of the editor, no user data in it. The mark is the lit box round it:
				// the cell takes the click, the mark stays as small as in the toolbar of an image.
				innerHTML: `<span class="${className}-mark">${ALIGN_ICONS[value].template}</span>`,
			},
			attrs: {
				role: 'menuitemradio',
				'aria-checked': current ? 'true' : 'false',
				'aria-label': alignMenu.titles[value],
				title: alignMenu.titles[value],
				tabindex: '-1',
				'data-testid': `note-editor-file-menu-align-${value}`,
			},
			events: {
				click: () => alignMenu.set(value),
			},
		});

		return button;
	});
	const element = Dom.create('span', {
		// The row of the menu gives the strip the side fields of the other items.
		props: { className: 'note-action-menu-row note-editor-file-menu-align' },
		attrs: { 'data-testid': 'note-editor-file-menu-align' },
		children: buttons,
	});
	Event.bind(element, 'keydown', (event: KeyboardEvent) => {
		const index = buttons.indexOf(event.target);
		if (index === -1)
		{
			return;
		}

		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
		{
			const step = event.key === 'ArrowLeft' ? -1 : 1;
			buttons[(index + step + buttons.length) % buttons.length].focus();
		}
		else if (event.key === 'Enter' || event.key === ' ')
		{
			// The button, not the row of the menu: it bubbles to the row, which closes the menu.
			buttons[index].click();
		}
		else
		{
			return;
		}

		event.preventDefault();
		event.stopPropagation();
	});

	return {
		element,
		onMount: (container: HTMLElement) => {
			container.setAttribute('role', 'group');
			container.setAttribute('aria-label', Loc.getMessage('NOTE_EDITOR_FILE_MENU_ALIGN_GROUP'));
			// The row is reached by the arrows of the menu as one item: the focus goes on to its current button.
			Event.bind(container, 'focus', () => {
				(buttons.find((button) => button.getAttribute('aria-checked') === 'true') ?? buttons[0]).focus();
			});
		},
	};
}

export const FileAttachmentNodeViewComponent = {
	components: {
		BIcon,
		HtmlFrameCard: HtmlFrameCardComponent,
	},
	extends: AttachmentNodeViewBaseComponent,
	props: {
		// The largest HTML file the Disk viewer shows; 0 - no viewer, every file is a plaque.
		htmlViewerMaxSize: {
			type: Number,
			default: 0,
		},
		// Shared by the frames of one editor (see HtmlFrameContext); only a file node gets it.
		frameContext: {
			type: Object,
			default: null,
		},
		// Told whether the block is drawn as a frame: the plaque it falls back to takes no frame layout.
		onFrameShown: {
			type: Function,
			default: null,
		},
		// (view: 'full' | null) => void; null - the block has no plaque / frame switch.
		onSetFileView: {
			type: Function,
			default: null,
		},
	},
	data(): Object
	{
		return {
			// What the frame reported when the page could not be shown: the block is a plaque again.
			frameFallback: null,
			// The body moves only when the author switches the view: a page that fails or arrives just is.
			bodyMotion: false,
			// The height of the block before a switch, the start of its move.
			stageFrom: 0,
			// The frame of a folded window, still in the page and hidden (see FILE_FRAME_KEEP).
			keptFrame: false,
			// The frame fades out now: one let go meanwhile waits for the fade to end.
			frameLeaving: false,
		};
	},
	computed: {
		inApp(): boolean
		{
			return isInsideMobileApp() || this.nativeShell;
		},
		isHtmlFile(): boolean
		{
			return isHtmlFileName(this.attrs.name);
		},
		// Only an author switches the view, and only of a page of this document the viewer takes. A phone
		// browser keeps the stored view without a switch panel; the app keeps the attributes but shows a plaque.
		canSwitchView(): boolean
		{
			return Boolean(this.onSetFileView)
				&& this.editable
				&& canSwitchFileView(this.attrs, this.htmlViewerMaxSize)
				&& !this.isResolving
				&& !this.isDeleted
				&& !this.isUploadError
				&& !this.isUnavailable
				&& !this.nativeShell
				&& !isMobileLayoutReactive()
				&& !globalThis.BXNativeBridge
			;
		},
		// The view the item of the menu switches to: the other one, as the item of the block menu.
		viewTarget(): 'full' | null
		{
			return this.attrs.view === 'full' ? null : 'full';
		},
		viewTitle(): string
		{
			return Loc.getMessage(this.viewTarget === 'full'
				? 'NOTE_EDITOR_FILE_VIEW_FULL'
				: 'NOTE_EDITOR_FILE_VIEW_COMPACT');
		},
		viewIcon(): string
		{
			return this.viewTarget === 'full' ? 'o-top-bottom-expand-l' : 'o-bottom-top-collapse-l';
		},
		moreTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_DOCUMENT_MORE');
		},
		fullscreenTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_HTML_FRAME_FULLSCREEN');
		},
		// The file is given to every reader the plaque would give it to.
		showDownload(): boolean
		{
			return Boolean(this.downloadUrl);
		},
		downloadTitle(): string
		{
			return Loc.getMessage('NOTE_EDITOR_FILE_DOWNLOAD');
		},
		// The plaque and the frame cross fade only when the author switches the view.
		swapMotion(): boolean
		{
			return this.bodyMotion && !prefersReducedMotion();
		},
		// A page the viewer refuses by its size: the frame is not even tried.
		isFrameTooLarge(): boolean
		{
			return this.attrs.view === 'full'
				&& this.htmlViewerMaxSize > 0
				&& this.isHtmlFile
				&& Number(this.attrs.size) > this.htmlViewerMaxSize
			;
		},
		// A block still resolving is held as a frame too: its name and size are not known yet, and a plaque
		// replaced by a frame a moment later would push the whole text below it down.
		showFrame(): boolean
		{
			if (this.inApp)
			{
				return false;
			}

			if (this.attrs.view !== 'full' || this.htmlViewerMaxSize <= 0 || this.frameFallback !== null)
			{
				return false;
			}

			if (this.isDeleted || this.isUploadError || this.isUnavailable)
			{
				return false;
			}

			return this.isResolving || (this.isHtmlFile && !this.isFrameTooLarge);
		},
		plaqueNotice(): string
		{
			if (this.isFrameTooLarge || this.frameFallback === 'too_large')
			{
				return Loc.getMessage('NOTE_EDITOR_HTML_FRAME_TOO_LARGE', {
					'#SIZE#': normalizeFileSize(this.htmlViewerMaxSize),
				});
			}

			if (this.frameFallback === 'unavailable')
			{
				return Loc.getMessage('NOTE_EDITOR_HTML_FRAME_UNAVAILABLE');
			}

			return '';
		},
		// The card takes the props of the block; the view switch stays with the block.
		frameCardProps(): Object
		{
			return Object.fromEntries(
				Object.entries(this.$props).filter(([name]) => name !== 'onFrameShown' && name !== 'onSetFileView'),
			);
		},
		fileUrl(): string
		{
			return this.showUrl || this.downloadUrl;
		},
		fileViewerAttrs(): Object
		{
			// Inside the native shell the marks of the web viewer are not put on the node at all: the
			// viewer would rise as a full-screen layer inside the web view and end up underneath the
			// back button of the shell.
			const attrs = this.nativeShell ? {} : this.buildWebViewerAttrs();

			attrs.href = this.fileUrl || '#';
			attrs.target = '_blank';
			attrs.rel = 'noopener noreferrer';

			return attrs;
		},
	},
	watch: {
		'attrs.fileId': function(): void {
			this.frameFallback = null;
		},
		'attrs.view': function(): void {
			this.bodyMotion = true;
			// A switch that changes nothing drawn (a page refused already stays a plaque) plays no transition, and
			// nothing would end the motion it asked for.
			const shown = this.showFrame;
			this.$nextTick(() => {
				if (this.showFrame === shown)
				{
					this.bodyMotion = false;
				}
			});
		},
		showFrame: {
			// Before the switch is laid out: the height of the block is still the one of what is about to leave.
			handler(shown: boolean): void
			{
				this.stageFrom = this.$refs.stage?.offsetHeight ?? 0;
				this.onFrameShown?.(shown);
				if (shown)
				{
					this.keptFrame = true;
					this.stopFrameRelease();
				}
				else if (this.inApp)
				{
					this.stopFrameRelease();
					this.keptFrame = false;
				}
				else
				{
					this.releaseFrameLater();
				}
			},
			immediate: true,
		},
	},
	beforeUnmount(): void
	{
		this.stopFrameRelease();
		this.moreMenu?.destroy();
		this.moreMenu = null;
	},
	methods: {
		releaseFrameLater(): void
		{
			this.stopFrameRelease();
			if (!this.keptFrame || this.frameFallback !== null)
			{
				this.keptFrame = false;

				return;
			}

			this.releaseTimer = setTimeout(() => this.releaseFrame(), FILE_FRAME_KEEP.ms);
			const stage = this.$refs.stage;
			if (stage && typeof IntersectionObserver === 'function')
			{
				this.releaseObserver = new IntersectionObserver((entries) => {
					if (!entries.some((entry) => entry.isIntersecting))
					{
						this.releaseFrame();
					}
				});
				this.releaseObserver.observe(stage);
			}
		},
		releaseFrame(waited: number = 0): void
		{
			this.stopFrameRelease();
			// A frame let go while it still fades out would be left in the page for good: it goes after its fade.
			if (this.frameLeaving && !this.showFrame && waited < FRAME_RELEASE_WAIT_MS)
			{
				this.releaseTimer = setTimeout(
					() => this.releaseFrame(waited + FRAME_RELEASE_RETRY_MS),
					FRAME_RELEASE_RETRY_MS,
				);

				return;
			}

			this.keptFrame = this.showFrame;
		},
		stopFrameRelease(): void
		{
			clearTimeout(this.releaseTimer);
			this.releaseTimer = null;
			this.releaseObserver?.disconnect();
			this.releaseObserver = null;
		},
		// A page refused is not kept for the plaque either, whether it is shown now or folded already.
		handleFrameFallback(status: string): void
		{
			this.frameFallback = status;
			this.stopFrameRelease();
			this.keptFrame = false;
		},
		holdFrame(leaving: HTMLElement): void
		{
			this.frameLeaving = true;
			this.holdStageHeight(leaving);
		},
		letFrameGo(leaving: HTMLElement): void
		{
			this.frameLeaving = false;
			this.letLeavingGo(leaving);
		},
		buildWebViewerAttrs(): Object
		{
			// Component-owned attributes go last so node data can never override them.
			const attrs = { ...this.viewerDataAttrs };

			attrs['data-viewer'] = true;
			// What the viewer READS, as opposed to where the block points. For a file of ours the two
			// coincide; for a file on Disk the link is Disk's own HTML page, and a viewer told to read a
			// page shows the page's markup instead of the file — a `.md` opens as portal page source,
			// because Disk types it as `code` and the code viewer fetches this very url.
			const sourceUrl = this.mediaUrl || this.fileUrl;
			if (sourceUrl)
			{
				attrs['data-src'] = sourceUrl;
			}

			if (Type.isStringFilled(this.fileName))
			{
				attrs['data-title'] = this.fileName;
			}

			return attrs;
		},
		// The window itself goes over the whole screen, its page as it is (see openHtmlFrameFullscreen).
		openFullscreen(src: string, opener: HTMLElement): void
		{
			if (!this.showFrame)
			{
				return;
			}

			openHtmlFrameFullscreen({
				frame: opener.closest('.note-editor-html-frame')?.querySelector('.note-editor-html-frame__frame') ?? null,
				src,
				name: this.fileName,
				downloadUrl: this.downloadUrl,
				returnFocusTo: opener,
			});
		},
		switchView(keepFocus: ?boolean = null, view: 'full' | null = this.viewTarget): void
		{
			this.onSetFileView?.(view, { keepFocus });
		},
		// The items of the menu "more": the author switches the view and aligns a window on a wide screen,
		// everyone downloads the file.
		moreMenuItems(alignMenu: ?Object, keepFocus: boolean = false): Array<Object>
		{
			const groups = [];
			if (this.canSwitchView)
			{
				// The item is named by where it leads and does so even when the view changes under the open menu
				// (a co-author): the view is taken as the menu opens.
				const view = this.viewTarget;
				groups.push([{
					text: this.viewTitle,
					iconModifier: this.viewIcon,
					testId: 'note-editor-file-menu-view',
					onClick: () => this.switchView(keepFocus, view),
				}]);
			}

			if (alignMenu)
			{
				groups.push([alignMenuRow(alignMenu)]);
			}

			if (this.showDownload)
			{
				groups.push([{
					text: this.downloadTitle,
					iconModifier: 'o-download',
					testId: 'note-editor-file-menu-download',
					onClick: () => this.downloadFile(),
				}]);
			}

			return groups.flatMap((group, index) => (index === 0 ? group : [{ separator: true }, ...group]));
		},
		hasMoreMenu(alignMenu: ?Object): boolean
		{
			return this.moreMenuItems(alignMenu).length > 0;
		},
		openMoreMenu(button: HTMLElement, alignMenu: ?Object): void
		{
			this.moreMenu ??= new ActionMenuService();
			// The menu opened from the keyboard, or from the button holding the focus, gives the focus back to the
			// menu "more" of the new view after a switch (see restoreFileViewFocus).
			const keyboard = FocusMonitor.Instance.getLastInputModality() === 'keyboard';
			const keepFocus = keyboard || document.activeElement === button;
			const options = {
				key: 'note-editor-file-more',
				ariaLabel: this.moreTitle,
				onClose: () => this.unbindMoreMenuViewport(),
			};

			// From the keyboard the focus goes into the menu, as from the handle of the block.
			if (keyboard)
			{
				options.focusTrap = { initialFocus: 'container' };
			}

			this.moreMenu.open(this.moreMenuItems(alignMenu, keepFocus), button, options);
			if (this.moreMenu.isOpen())
			{
				this.bindMoreMenuViewport();
			}
		},
		// The menu hangs in the page, not in the scrolled column: as the menu of the block handle, it closes on a
		// scroll or a resize instead of being left behind its button.
		bindMoreMenuViewport(): void
		{
			this.unbindMoreMenuViewport();
			this.closeMoreMenuOnViewportChange = () => this.moreMenu?.close();
			Event.bind(window, 'scroll', this.closeMoreMenuOnViewportChange, { passive: true, capture: true });
			Event.bind(window, 'resize', this.closeMoreMenuOnViewportChange, { passive: true });
		},
		unbindMoreMenuViewport(): void
		{
			const handler = this.closeMoreMenuOnViewportChange;
			this.closeMoreMenuOnViewportChange = null;
			if (handler)
			{
				Event.unbind(window, 'scroll', handler, true);
				Event.unbind(window, 'resize', handler);
			}
		},
		downloadFile(): void
		{
			if (this.openInNativeShell({ preventDefault: () => {} }) || !this.downloadUrl)
			{
				return;
			}

			const link = document.createElement('a');
			link.href = this.downloadUrl;
			link.download = this.fileName || '';
			link.target = '_blank';
			link.rel = 'noopener noreferrer';
			link.click();
		},
		// Only the block draws a frame through the move: the one leaving fills it (see the styles) and what it
		// shows - the page of a window, the row of a plaque - keeps its width at the edge it is aligned to, the
		// left one for a centred block too, and is cut by the block. Laid out anew in a block that changes its
		// width, it would reflow under the eye; held at its centre, it would hang as a box of its own in the block.
		// A kept frame let go is hidden already.
		holdStageHeight(leaving: HTMLElement): void
		{
			if (!this.swapMotion || !leaving || leaving.getClientRects().length === 0)
			{
				return;
			}

			const toRight = this.attrs.align === 'right';
			const page = leaving.querySelector?.('.note-editor-html-frame__iframe');
			if (page)
			{
				Dom.style(page, { width: `${page.offsetWidth}px`, marginLeft: toRight ? 'auto' : null });

				return;
			}

			Dom.style(leaving, {
				width: `${leaving.offsetWidth}px`,
				left: toRight ? 'auto' : '0',
				right: toRight ? '0' : 'auto',
			});
		},
		// A kept frame comes back laid out by the block again, not at the place it was held at as it left.
		letLeavingGo(leaving: HTMLElement): void
		{
			Dom.style(leaving, { width: null, left: null, right: null });
			const page = leaving?.querySelector?.('.note-editor-html-frame__iframe');
			if (page)
			{
				Dom.style(page, { width: null, marginLeft: null });
			}
		},
		// The one leaving is out of the flow by now (see the styles): the stage measures the one coming and
		// moves its own height there in one transition, the frame inside is of its full height from the start.
		moveStage(coming: HTMLElement): void
		{
			const stage = this.$refs.stage;
			if (!this.swapMotion || !stage)
			{
				return;
			}

			// A switch back before the last one has ended: that move is let go first, so the natural height of the
			// one coming is measured, not the height the stage was held at on the way.
			endMotion(stage);
			const to = this.comingHeight(stage, coming);
			playSize(stage, 'height', this.stageFrom, to, 'note-editor-file-attachment-stage--moving');
		},
		// The height the one coming takes in the block once the block has moved to its end width (the node-view
		// tells it, see #playViewSwitch): the block starts at the width it had, and a plaque laid out in a narrow
		// window would wrap its name to many lines and leave the stage tall.
		comingHeight(stage: HTMLElement, coming: ?HTMLElement): number
		{
			const width = Number(stage.parentElement?.dataset?.switchWidth);
			if (!coming || !(width > 0) || Math.abs(width - stage.offsetWidth) < 1)
			{
				return stage.offsetHeight;
			}

			Dom.style(coming, 'width', `${width}px`);
			const height = stage.offsetHeight;
			Dom.style(coming, 'width', null);

			return height;
		},
		endSwap(): void
		{
			this.bodyMotion = false;
		},
		handleClick(event: Event): void
		{
			if (this.openInNativeShell(event))
			{
				return;
			}

			if (!this.fileUrl)
			{
				event.preventDefault();
			}
		},
	},
	// language=Vue
	template: `
		<div v-if="isDeleted" class="note-editor-file-attachment-inner note-editor-attachment--deleted">
			<div class="note-editor-file-attachment-icon" aria-hidden="true">
				<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
			</div>
			<div class="note-editor-file-attachment-text">
				<div class="note-editor-file-attachment-name">{{ deletedMessage }}</div>
				<div v-if="restoreUrl" class="note-editor-file-attachment-extra">
					<a class="note-editor-file-attachment-restore" :href="restoreUrl" target="_blank" rel="noopener noreferrer">{{ restoreMessage }}</a>
				</div>
			</div>
		</div>
		<div
			v-else-if="isUploadError"
			class="note-editor-file-attachment-inner"
			role="alert"
			data-testid="note-editor-upload-error"
		>
			<div class="note-editor-upload-asset-error">{{ uploadErrorMessage }}</div>
		</div>
		<div v-else ref="stage" class="note-editor-file-attachment-stage">
			<Transition
				name="note-editor-file-swap"
				:css="swapMotion"
				@before-leave="holdFrame"
				@after-leave="letFrameGo"
				@leave-cancelled="letFrameGo"
				@enter="moveStage"
				@after-enter="endSwap"
			>
				<HtmlFrameCard
					v-if="keptFrame || showFrame"
					v-show="showFrame"
					key="frame"
					v-bind="frameCardProps"
					:alignable="canSwitchView"
					@fallback="handleFrameFallback"
				>
					<template #actions="{ frameSrc, alignMenu }">
						<button
							type="button"
							class="note-editor-html-frame__head-btn note-editor-html-frame-fullscreen-open"
							:disabled="!frameSrc"
							:title="fullscreenTitle"
							:aria-label="fullscreenTitle"
							data-testid="note-editor-html-frame-fullscreen-open"
							@mousedown.prevent
							@click.prevent="openFullscreen(frameSrc, $event.currentTarget)"
						>
							<BIcon name="expand-l" :size="20" aria-hidden="true"/>
						</button>
						<button
							v-if="hasMoreMenu(alignMenu)"
							type="button"
							class="note-editor-html-frame__head-btn note-editor-file-more"
							:title="moreTitle"
							:aria-label="moreTitle"
							aria-haspopup="menu"
							aria-expanded="false"
							data-testid="note-editor-file-more"
							data-view="full"
							@mousedown.prevent
							@click.prevent="openMoreMenu($event.currentTarget, alignMenu)"
						>
							<BIcon name="more-l" :size="20" aria-hidden="true"/>
						</button>
					</template>
				</HtmlFrameCard>
			</Transition>
			<Transition
				name="note-editor-file-swap"
				:css="swapMotion"
				@before-leave="holdStageHeight"
				@after-leave="letLeavingGo"
				@leave-cancelled="letLeavingGo"
				@enter="moveStage"
				@after-enter="endSwap"
			>
				<div v-if="!showFrame" key="plaque" class="note-editor-file-attachment-plaque">
					<a
						class="note-editor-file-attachment-inner note-editor-file-attachment-link"
						:class="{ 'note-editor-attachment--unavailable': isUnavailable }"
						v-bind="fileViewerAttrs"
						:draggable="false"
						@click="handleClick"
					>
						<div class="note-editor-file-attachment-icon" aria-hidden="true">
							<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
						</div>
						<div class="note-editor-file-attachment-text">
							<div class="note-editor-file-attachment-name">
								<span v-if="isResolving" class="note-editor-attachment-skeleton note-editor-attachment-skeleton--line" aria-hidden="true"></span>
								<template v-else>{{ isUnavailable ? unavailableMessage : fileName }}</template>
							</div>
							<!-- Size only: the mime type says nothing the file name does not, and for an office
							document it is a line of vendor gibberish wider than the block itself. -->
							<div v-if="!isUnavailable && !isResolving" class="note-editor-file-attachment-extra">{{ fileSize }}</div>
							<div
								v-if="plaqueNotice && !isUnavailable"
								class="note-editor-file-attachment-extra note-editor-file-attachment-notice"
								data-testid="note-editor-html-frame-notice"
							>{{ plaqueNotice }}</div>
						</div>
					</a>
					<!-- The author's menu of a plaque the article can show as a window; a reader opens the file. -->
					<button
						v-if="canSwitchView"
						type="button"
						class="note-editor-file-attachment-more note-editor-file-attachment-actions note-editor-file-more"
						contenteditable="false"
						:title="moreTitle"
						:aria-label="moreTitle"
						aria-haspopup="menu"
						aria-expanded="false"
						data-testid="note-editor-file-more"
						data-view="compact"
						@mousedown.prevent
						@click.prevent.stop="openMoreMenu($event.currentTarget, null)"
					>
						<BIcon name="more-l" :size="20" aria-hidden="true"/>
					</button>
				</div>
			</Transition>
		</div>
	`,
};
