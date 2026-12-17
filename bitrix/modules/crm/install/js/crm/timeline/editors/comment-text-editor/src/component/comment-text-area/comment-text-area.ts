import { Dom, Event, Loc, Reflection } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { type Menu, MenuManager, type Popup } from 'main.popup';
import { CounterStyle } from 'ui.cnt';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import { ActionButton, type RichTextArea, RichTextAreaComponent } from 'ui.rich-text-area';
import { BMenu } from 'ui.system.menu.vue';
import { type BasicEditor, Plugins } from 'ui.text-editor';
import { type Uploader, UploaderEvent, type UploaderFile } from 'ui.uploader.core';
import { type VueUploaderAdapter } from 'ui.uploader.vue';
import { type BitrixVueComponentProps, markRaw } from 'ui.vue3';
import { AirButtonStyle, Button as AirButton } from 'ui.vue3.components.button';

import { type AllowEditOptions, ALLOW_EDIT_FIELD, readAllowEditOptions } from '../../feature/allow-edit/allow-edit';
import { resolveAttachmentIds } from '../../feature/attachments/attachments';
import {
	COMMENT_LAYOUT_DEFAULT,
	COMMENT_LAYOUT_MESSAGE,
	type CommentEditorOverrides,
	type CommentTextAreaLayout,
	createCommentTextEditor,
} from '../../feature/editor-options/editor-options';
import { type CommentEditorConfig } from '../../infrastructure/service/comment-editor-config/types';

import '../../css/comment-text-area.css';

type AttachmentId = number | string;
type ItemEvent = BaseEvent<{ item: { serverFileId?: AttachmentId | null } }>;
type SmileyDialogEvent = BaseEvent & { getTarget(): { getTargetNode?(): HTMLElement | null } | null };
type LinkDialog = { getPopup(): { getPopupContainer(): HTMLElement } };
type LinkDialogEvent = BaseEvent & { getTarget(): LinkDialog | null };

// the options of ui.system.menu the menu of "Add" uses
type AddMenuItem = {
	id: string,
	dataset: { testid: string },
	title: string,
	icon: string,
	counter?: { value: number, useAirDesign: boolean, style: string },
	onClick(): void,
};
type AddMenuOptions = {
	bindElement: HTMLElement | null,
	items: AddMenuItem[],
};

// the component of disk has the panel of the uploader and its buttons, the component of ui has the file button only
type RichTextAreaRef = {
	getRichTextArea(): RichTextArea,
	fileCount?: number,
	canCreateDocuments?: boolean,
	handleFileClick?(): void,
	handleCreateDocumentClick?(): void,
	$refs: { fileButton?: { $el: HTMLElement } },
};

type CommentTextAreaInstance = {
	config: CommentEditorConfig,
	disabled: boolean,
	editorEvents: CommentEditorOverrides['events'],
	layout: CommentTextAreaLayout,
	collapsed: boolean,
	isMessageLayout: boolean,
	isCollapsed: boolean,
	isAddMenuShown: boolean,
	isSmileyDialogShown: boolean,
	isRowPopupShown: boolean,
	addMenuItems: AddMenuItem[],
	smileyDialogHandlers: { [eventName: string]: (event: SmileyDialogEvent) => void },
	linkDialogShowHandler: (event: LinkDialogEvent) => void,
	textEditor: BasicEditor,
	textAreaComponent: BitrixVueComponentProps,
	isDiskTextArea: boolean,
	hiddenFieldsContainer: HTMLElement,
	uploaderAdapter: VueUploaderAdapter | null,
	richTextAreaEvents: { [eventName: string]: (event: BaseEvent) => void },
	uploaderHandlers: { [eventName: string]: (event: BaseEvent) => void },
	addedIds: AttachmentId[],
	removedIds: AttachmentId[],
	tearingDown: boolean,
	lastUploading: boolean,
	ownMenus: Set<Menu>,
	menusBeforeClick: Set<Menu> | null,
	focusBeforeLock: Element | null,
	floatingToolbarPopup: Popup | null,
	floatingToolbarFocusRequestedAt: number,
	floatingToolbarShowHandler: () => void,
	floatingToolbarKeyDownHandler: (event: KeyboardEvent) => void,
	$el: HTMLElement,
	$refs: {
		richTextArea: RichTextAreaRef,
		addButton?: { button: { getContainer(): HTMLElement } },
		smileyButton?: { button: { setProps(props: { [name: string]: string | null }): void } },
		smiley?: HTMLElement,
	},
	$emit(eventName: string, ...args: unknown[]): void,
	$nextTick(callback: () => void): Promise<void>,
	focusEnd(): void,
	openMentionDialog(): void,
	toggleFilePanel(): void,
	canAttachFiles(): boolean,
	canCreateDocuments(): boolean,
	getFileCount(): number,
	restoreFocus(element: Element | null): void,
	isUploading(): boolean,
	hasServerFile(file: UploaderFile | undefined): boolean,
	syncUploadState(): void,
	teardownUploader(): void,
	getAttachmentIds(): AttachmentId[],
	getUploader(): Uploader | null,
	closeOwnMenus(): void,
	collectOwnMenus(menusBefore: Set<Menu>): void,
	focusFloatingToolbar(): void,
	onFloatingToolbarKeyDown(event: KeyboardEvent): void,
};

const UPLOADER_CONTROLLER = 'disk.uf.integration.diskUploaderController';
// disk is optional: its component is taken at runtime, a static import would break the bundle without disk
const DISK_RICH_TEXT_AREA_CLASS = 'BX.Disk.RichTextArea.DiskRichTextAreaComponent';
const ADAPTER_ITEM_EVENTS = ['Item:onAdd', 'Item:onComplete', 'Item:onRemove'];
const FILE_MENU_BUTTON = '[data-testid="ui-tile-uploader-item-menu-btn"]';
// the dialog of ui.text-editor republishes the events of its popup under this namespace
const SMILEY_DIALOG_EVENTS = 'BX.UI.TextEditor.SmileyDialog';
const ADD_MENU_TEST_ID = 'crm-timeline-comment-text-editor-add';
// the floating toolbar is a popup in the body: the mark gives the one of the message layout (the add form and
// the comment edited in the feed) the view of the chat panel, the toolbar of the todo tab stays as it is,
// see css/comment-text-area.css
const FLOATING_TOOLBAR_CLASS = 'crm-timeline-comment-text-area__floating-toolbar';
// the link dialog of the message layout takes the view of the link input of the chat by the same kind of mark. The link
// plugin creates the dialog anew on every opening, its popup is built when it is shown and destroyed when it is closed,
// so the mark is put on every show instead of on mounting
const LINK_DIALOG_SHOW_EVENT = 'BX.UI.TextEditor.LinkEditor:onShow';
const LINK_DIALOG_CLASS = 'crm-timeline-comment-text-area__link-dialog';
// the floating toolbar of the message layout is the only place of its formats and has no place in the tab order:
// Alt+F10 takes the focus from the text to it, as in the editors of the web (TinyMCE, CKEditor). The toolbar names
// the key in aria-keyshortcuts
const FLOATING_TOOLBAR_KEYS = 'Alt+F10';
// the toolbar is shown 700 ms after the last change of the selection, Alt+F10 pressed before that waits for it this long
const FLOATING_TOOLBAR_FOCUS_WAIT = 1500;

export const CommentTextArea: BitrixVueComponentProps = {
	name: 'CrmTimelineCommentTextArea',
	components: {
		ActionButton,
		AirButton,
		BMenu,
	},
	props: {
		config: {
			type: Object,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		editorEvents: {
			type: Object,
			default: () => ({}),
		},
		// 'message' is the add form of the menu bar and the comment edited in the feed, 'default' is the former view
		// of the field, the value by default
		layout: {
			type: String,
			default: COMMENT_LAYOUT_DEFAULT,
			validator: (value: string): boolean => value === COMMENT_LAYOUT_DEFAULT || value === COMMENT_LAYOUT_MESSAGE,
		},
		// the message layout as one row of the empty text with its hint, as the collapsed field of the todo tab,
		// without the row under the text; the form that owns the field expands it
		collapsed: {
			type: Boolean,
			default: false,
		},
	},
	// popupVisibilityChange: the menu of "Add" or the smiley popup of the message layout is shown or closed
	emits: ['uploadStateChange', 'popupVisibilityChange'],
	setup(): Object
	{
		return {
			AirButtonStyle,
			Outline,
		};
	},
	data(): Object
	{
		return {
			isAddMenuShown: false,
			isSmileyDialogShown: false,
		};
	},
	beforeCreate(this: CommentTextAreaInstance): void
	{
		this.textEditor = markRaw(createCommentTextEditor(this.config, {
			events: this.editorEvents,
			layout: this.layout,
		}));

		const diskTextArea = Reflection.getClass(DISK_RICH_TEXT_AREA_CLASS) as BitrixVueComponentProps | null;
		this.isDiskTextArea = diskTextArea !== null;
		this.textAreaComponent = markRaw(diskTextArea ?? RichTextAreaComponent);
		// the uploader and the disk widget read the container in their constructors, so it exists before render
		this.hiddenFieldsContainer = document.createElement('div');
		this.uploaderAdapter = null;
		this.addedIds = [];
		this.removedIds = [];
		this.tearingDown = false;
		this.lastUploading = false;
		this.ownMenus = new Set();
		this.menusBeforeClick = null;
		this.focusBeforeLock = null;
		this.floatingToolbarPopup = null;
		this.floatingToolbarFocusRequestedAt = 0;

		this.floatingToolbarShowHandler = (): void => {
			const popup: Popup | null = this.floatingToolbarPopup;
			if (this.tearingDown || popup === null)
			{
				return;
			}

			// the popup is created on mounting, out of the text, so main.popup gives it the focus trap of a dialog where
			// ui.a11y asks for one, and the trap would take the focus from the text on every show. The toolbar is no
			// dialog, it comes over the selection while the user types: the trap is switched on before the popup does it,
			// without moving the focus, as the toolbar created in the text has no trap at all
			popup.getFocusTrap()?.activate({ initialFocus: false });

			const requestedAt: number = this.floatingToolbarFocusRequestedAt;
			this.floatingToolbarFocusRequestedAt = 0;
			if (requestedAt > 0 && Date.now() - requestedAt < FLOATING_TOOLBAR_FOCUS_WAIT && this.textEditor.hasFocus())
			{
				this.focusFloatingToolbar();
			}
		};
		this.floatingToolbarKeyDownHandler = (event: KeyboardEvent): void => this.onFloatingToolbarKeyDown(event);

		this.richTextAreaEvents = {
			'Item:onComplete': (event: ItemEvent): void => {
				if (!this.tearingDown)
				{
					// a disk object selected again gets the id of its removed tile
					this.removedIds = withoutServerFileId(this.removedIds, event);
					addServerFileId(this.addedIds, event);
				}
			},
			'Item:onRemove': (event: ItemEvent): void => {
				if (!this.tearingDown)
				{
					addServerFileId(this.removedIds, event);
				}
			},
		};

		this.uploaderHandlers = {
			[UploaderEvent.BEFORE_BROWSE]: (event: BaseEvent): void => {
				if (this.disabled)
				{
					event.preventDefault();
				}
			},
			[UploaderEvent.FILE_BEFORE_ADD]: (event: BaseEvent<{ file: UploaderFile }>): void => {
				// a second tile of the same disk object would drop the attachment and its allow-edit field on removal
				if (this.disabled || this.hasServerFile(event.getData()?.file))
				{
					event.preventDefault();
				}
			},
			[UploaderEvent.FILE_STATUS_CHANGE]: (): void => {
				this.syncUploadState();
			},
			[UploaderEvent.FILE_REMOVE]: (): void => {
				this.syncUploadState();
			},
		};

		// the smiley popup is the one of ui.text-editor, the own one is told from the others by the node it is bound to
		const onSmileyDialogVisibility = (event: SmileyDialogEvent, isShown: boolean): void => {
			const targetNode: HTMLElement | null = event.getTarget()?.getTargetNode?.() ?? null;
			if (!this.tearingDown && targetNode !== null && targetNode === this.$refs.smiley)
			{
				this.isSmileyDialogShown = isShown;
			}
		};
		this.smileyDialogHandlers = {
			[`${SMILEY_DIALOG_EVENTS}:onShow`]: (event: SmileyDialogEvent): void => onSmileyDialogVisibility(event, true),
			[`${SMILEY_DIALOG_EVENTS}:onClose`]: (event: SmileyDialogEvent): void => onSmileyDialogVisibility(event, false),
			[`${SMILEY_DIALOG_EVENTS}:onDestroy`]: (event: SmileyDialogEvent): void => onSmileyDialogVisibility(event, false),
		};

		// every link dialog of the page is heard, the own one is the current dialog of the link plugin of this editor
		this.linkDialogShowHandler = (event: LinkDialogEvent): void => {
			if (this.tearingDown)
			{
				return;
			}

			const linkPlugin: InstanceType<typeof Plugins.Link.LinkPlugin> | null = (
				this.textEditor.getPlugin(Plugins.Link.LinkPlugin)
			);
			const dialog: LinkDialog | null = event.getTarget();
			if (linkPlugin !== null && dialog !== null && dialog === linkPlugin.getDialog())
			{
				Dom.addClass(dialog.getPopup().getPopupContainer(), LINK_DIALOG_CLASS);
			}
		};
	},
	computed: {
		isMessageLayout(this: CommentTextAreaInstance): boolean
		{
			return this.layout === COMMENT_LAYOUT_MESSAGE;
		},
		// the default layout has no collapsed row
		isCollapsed(this: CommentTextAreaInstance): boolean
		{
			return this.collapsed && this.isMessageLayout;
		},
		isRowPopupShown(this: CommentTextAreaInstance): boolean
		{
			return (this.isAddMenuShown && !this.disabled) || this.isSmileyDialogShown;
		},
		addButtonText(): string
		{
			// the phrase is in ru only until it is translated, without it the button is the plus icon
			return getPhrase('CRM_TIMELINE_COMMENT_EDITOR_ADD');
		},
		// the former file buttons of the row in their order; a mention is typed in the text, by "@" or "+"
		addMenuItems(this: CommentTextAreaInstance): AddMenuItem[]
		{
			const items: AddMenuItem[] = [];
			if (this.canAttachFiles())
			{
				const fileCount: number = this.getFileCount();
				items.push({
					id: 'file',
					dataset: { testid: `${ADD_MENU_TEST_ID}-file` },
					title: getPhrase('UI_RICH_TEXT_AREA_UPLOAD_FILE'),
					icon: Outline.ATTACH,
					// the panel may be hidden with files in it, the counter of the former button tells about them,
					// gray as the counters of the AIR menu
					...(
						fileCount > 0
							? { counter: { value: fileCount, useAirDesign: true, style: CounterStyle.FILLED_NO_ACCENT } }
							: {}
					),
					onClick: (): void => this.toggleFilePanel(),
				});
			}

			if (this.canCreateDocuments())
			{
				items.push({
					id: 'create-document',
					dataset: { testid: `${ADD_MENU_TEST_ID}-create-document` },
					title: getPhrase('UI_RICH_TEXT_AREA_CREATE_DOCUMENT'),
					icon: Outline.FILE,
					onClick: (): void => {
						if (!this.tearingDown)
						{
							this.$refs.richTextArea?.handleCreateDocumentClick?.();
						}
					},
				});
			}

			return items;
		},
		addMenuOptions(this: CommentTextAreaInstance): AddMenuOptions
		{
			return {
				// ui.system.menu wants the button itself: it marks it expanded and gives the focus back to it
				bindElement: this.$refs.addButton?.button.getContainer() ?? null,
				items: this.addMenuItems,
			};
		},
		uploaderOptions(this: CommentTextAreaInstance): Object
		{
			return {
				controller: UPLOADER_CONTROLLER,
				hiddenFieldsContainer: this.hiddenFieldsContainer,
			};
		},
		widgetOptions(this: CommentTextAreaInstance): Object
		{
			const tileWidgetOptions = {
				readonly: this.disabled,
			};

			if (!this.isDiskTextArea)
			{
				return {
					events: this.richTextAreaEvents,
					tileWidgetOptions,
				};
			}

			return {
				insertIntoText: true,
				allowDocumentFieldName: ALLOW_EDIT_FIELD,
				tileWidgetOptions,
				richTextOptions: {
					events: this.richTextAreaEvents,
				},
			};
		},
	},
	watch: {
		disabled: {
			handler(this: CommentTextAreaInstance, disabled: boolean): void
			{
				this.textEditor.setEditable(!disabled);
				if (disabled)
				{
					// inert of the lock takes the focus from the editor, it is given back on unlock
					this.focusBeforeLock = document.activeElement;
					this.closeOwnMenus();
					// the menu of "Add" closes for the lock and is not shown again on unlock,
					// the smiley popup is closed by setEditable() above
					this.isAddMenuShown = false;
				}
				else if (this.focusBeforeLock !== null)
				{
					const focusBeforeLock: Element = this.focusBeforeLock;
					this.focusBeforeLock = null;
					void this.$nextTick(() => this.restoreFocus(focusBeforeLock));
				}
			},
			immediate: true,
		},
		isRowPopupShown(this: CommentTextAreaInstance, isShown: boolean): void
		{
			this.$emit('popupVisibilityChange', isShown);
		},
	},
	mounted(this: CommentTextAreaInstance): void
	{
		const adapter: VueUploaderAdapter = this.$refs.richTextArea.getRichTextArea().getUploaderAdapter();
		this.uploaderAdapter = markRaw(adapter);
		adapter.setRemoveFilesFromServerWhenDestroy(false);

		const uploader: Uploader = adapter.getUploader();
		Object.entries(this.uploaderHandlers).forEach(([eventName, handler]) => {
			uploader.subscribe(eventName, handler);
		});

		if (this.isMessageLayout)
		{
			// the attributes of the vue button go to its placeholder, the name is given to the button itself
			const smileyLabel: string = getPhrase('TEXT_EDITOR_BTN_SMILEYS');
			this.$refs.smileyButton?.button.setProps({ 'aria-label': smileyLabel === '' ? null : smileyLabel });

			Object.entries(this.smileyDialogHandlers).forEach(([eventName, handler]) => {
				EventEmitter.subscribe(eventName, handler);
			});
			// subscribed before the link plugin binds a new dialog to the selection on the same event,
			// so the dialog is placed with the sizes it has by the mark
			EventEmitter.subscribe(LINK_DIALOG_SHOW_EVENT, this.linkDialogShowHandler);

			// the popup is created now instead of on the first selection, it is destroyed with the editor
			const floatingToolbar: InstanceType<typeof Plugins.FloatingToolbar.FloatingToolbarPlugin> | null = (
				this.textEditor.getPlugin(Plugins.FloatingToolbar.FloatingToolbarPlugin)
			);
			if (floatingToolbar !== null)
			{
				const popup: Popup = floatingToolbar.getPopup();
				const popupContainer: HTMLElement = popup.getPopupContainer();
				this.floatingToolbarPopup = markRaw(popup);
				Dom.addClass(popupContainer, FLOATING_TOOLBAR_CLASS);
				Dom.attr(
					popupContainer.querySelector<HTMLElement>('[role="toolbar"]'),
					'aria-keyshortcuts',
					FLOATING_TOOLBAR_KEYS,
				);
				popup.subscribe('onAfterShow', this.floatingToolbarShowHandler);
				Event.bind(popupContainer, 'keydown', this.floatingToolbarKeyDownHandler);
			}
		}

		this.syncUploadState();
	},
	beforeUnmount(this: CommentTextAreaInstance): void
	{
		this.tearingDown = true;
		this.ownMenus.clear();
		if (this.isMessageLayout)
		{
			Object.entries(this.smileyDialogHandlers).forEach(([eventName, handler]) => {
				EventEmitter.unsubscribe(eventName, handler);
			});
			EventEmitter.unsubscribe(LINK_DIALOG_SHOW_EVENT, this.linkDialogShowHandler);
		}

		if (this.floatingToolbarPopup !== null)
		{
			this.floatingToolbarPopup.unsubscribe('onAfterShow', this.floatingToolbarShowHandler);
			Event.unbind(this.floatingToolbarPopup.getPopupContainer(), 'keydown', this.floatingToolbarKeyDownHandler);
			this.floatingToolbarPopup = null;
		}

		// after Uploader.destroy() the uploader has no prototype, unsubscribing then would throw
		const uploader: Uploader | null = this.getUploader();
		if (uploader !== null)
		{
			Object.entries(this.uploaderHandlers).forEach(([eventName, handler]) => {
				uploader.unsubscribe(eventName, handler);
			});

			guardLateUploaderCalls(uploader);
		}
	},
	errorCaptured(
		this: CommentTextAreaInstance,
		error: unknown,
		instance: { $options?: { name?: string } } | null,
	): boolean | void
	{
		// RichTextArea.destroy() of ui without the fix throws after it has destroyed the editor
		if (this.tearingDown && instance?.$options?.name === 'RichTextAreaComponent')
		{
			return false;
		}

		return undefined;
	},
	unmounted(this: CommentTextAreaInstance): void
	{
		this.teardownUploader();
	},
	methods: {
		getText(this: CommentTextAreaInstance): string
		{
			return this.textEditor.getText();
		},
		focusEnd(this: CommentTextAreaInstance): void
		{
			this.textEditor.focus(null, { defaultSelection: 'rootEnd' });
		},
		restoreFocus(this: CommentTextAreaInstance, element: Element | null): void
		{
			if (this.tearingDown)
			{
				return;
			}

			// the user was outside the text area, e.g. on a send button that is still in the document
			if (
				element instanceof HTMLElement
				&& element !== document.body
				&& element.isConnected
				&& !this.$el.contains(element)
			)
			{
				const activeElement: Element | null = document.activeElement;
				if (activeElement === null || activeElement === document.body)
				{
					element.focus();
				}

				return;
			}

			// ui.a11y may have moved the focus lost under inert to another element, the editor takes it back anyway
			this.focusEnd();
		},
		openMentionDialog(this: CommentTextAreaInstance): void
		{
			this.textEditor.focus(() => {
				this.textEditor.dispatchCommand(Plugins.Mention.INSERT_MENTION_DIALOG_COMMAND);
			});
		},
		hasFocus(this: CommentTextAreaInstance): boolean
		{
			return this.textEditor.hasFocus();
		},
		isPopupShown(this: CommentTextAreaInstance): boolean
		{
			return this.isRowPopupShown;
		},
		openAddMenu(this: CommentTextAreaInstance): void
		{
			if (!this.disabled)
			{
				this.isAddMenuShown = true;
			}
		},
		onAddMenuClose(this: CommentTextAreaInstance): void
		{
			this.isAddMenuShown = false;
		},
		// a fresh field has no caret, the emoji of the popup would be lost without it: the caret goes to the end first
		openSmileyDialog(this: CommentTextAreaInstance): void
		{
			const targetNode: HTMLElement | undefined = this.$refs.smiley;
			if (this.disabled || !targetNode)
			{
				return;
			}

			this.textEditor.focus(
				() => {
					this.textEditor.dispatchCommand(Plugins.Smiley.INSERT_SMILEY_DIALOG_COMMAND, { targetNode });
				},
				{ defaultSelection: 'rootEnd' },
			);
		},
		canAttachFiles(this: CommentTextAreaInstance): boolean
		{
			return this.$refs.richTextArea?.getRichTextArea().isFilePluginEnabled() === true;
		},
		canCreateDocuments(this: CommentTextAreaInstance): boolean
		{
			// the condition of the button of disk
			return this.isDiskTextArea && this.$refs.richTextArea?.canCreateDocuments === true;
		},
		getFileCount(this: CommentTextAreaInstance): number
		{
			return this.isDiskTextArea ? Number(this.$refs.richTextArea?.fileCount ?? 0) : 0;
		},
		// the former "File": the panel of disk is toggled, without disk the file is chosen by the hidden button
		// of the uploader, the click of the menu item still carries the user activation the file dialog needs
		toggleFilePanel(this: CommentTextAreaInstance): void
		{
			// a menu closing with its animation outlives the field
			const richTextArea: RichTextAreaRef | null = this.tearingDown ? null : (this.$refs.richTextArea ?? null);
			if (richTextArea === null)
			{
				return;
			}

			if (this.isDiskTextArea)
			{
				richTextArea.handleFileClick?.();

				return;
			}

			richTextArea.$refs.fileButton?.$el.click();
		},
		getAttachmentIds(this: CommentTextAreaInstance): AttachmentId[]
		{
			return resolveAttachmentIds(this.config.attachedIds, this.removedIds, this.addedIds);
		},
		getAllowEditOptions(this: CommentTextAreaInstance): AllowEditOptions
		{
			return readAllowEditOptions(this.hiddenFieldsContainer, this.getAttachmentIds());
		},
		isUploading(this: CommentTextAreaInstance): boolean
		{
			const uploader: Uploader | null = this.getUploader();
			if (uploader === null)
			{
				return false;
			}

			return uploader.getFiles().some((file: UploaderFile) => file.isInProgress());
		},
		hasServerFile(this: CommentTextAreaInstance, file: UploaderFile | undefined): boolean
		{
			const serverFileId: AttachmentId | null = file?.getServerFileId() ?? null;
			const uploader: Uploader | null = this.getUploader();
			if (serverFileId === null || uploader === null)
			{
				return false;
			}

			return uploader.getFiles().some((addedFile: UploaderFile) => (
				addedFile !== file && String(addedFile.getServerFileId()) === String(serverFileId)
			));
		},
		discardUploads(this: CommentTextAreaInstance): void
		{
			// files uploaded in this session are removed from the server, the saved ones only from the list
			this.getUploader()?.removeFiles();
		},
		getUploader(this: CommentTextAreaInstance): Uploader | null
		{
			return this.uploaderAdapter?.getUploader() ?? null;
		},
		syncUploadState(this: CommentTextAreaInstance): void
		{
			if (this.tearingDown)
			{
				return;
			}

			const isUploading: boolean = this.isUploading();
			if (isUploading !== this.lastUploading)
			{
				this.lastUploading = isUploading;
				this.$emit('uploadStateChange', isUploading);
			}
		},
		onRootClickCapture(this: CommentTextAreaInstance, event: MouseEvent): void
		{
			const target: EventTarget | null = event.target;
			this.menusBeforeClick = (
				target instanceof Element && target.closest(FILE_MENU_BUTTON) !== null
					? new Set(MenuManager.getMenus())
					: null
			);
		},
		onRootClick(this: CommentTextAreaInstance): void
		{
			const menusBefore: Set<Menu> | null = this.menusBeforeClick;
			this.menusBeforeClick = null;
			if (menusBefore !== null)
			{
				// the tile creates its menu in a timeout of the click handler, this one runs after it
				setTimeout(() => this.collectOwnMenus(menusBefore));
			}

			// the collapsed row is the field as a whole: a click beside the text puts the caret in it
			if (this.isCollapsed && !this.disabled && !this.textEditor.hasFocus())
			{
				this.focusEnd();
			}
		},
		onRootKeyDown(this: CommentTextAreaInstance, event: KeyboardEvent): void
		{
			// a key pressed after Alt+F10 goes on in the text: the toolbar coming later leaves the focus there
			this.floatingToolbarFocusRequestedAt = 0;
			if (
				!this.isMessageLayout
				|| this.disabled
				|| this.floatingToolbarPopup === null
				|| !isFloatingToolbarKeys(event)
				|| !this.textEditor.getEditableContainer().contains(event.target as Node)
			)
			{
				return;
			}

			event.preventDefault();
			if (this.floatingToolbarPopup.isShown())
			{
				this.focusFloatingToolbar();

				return;
			}

			// the toolbar comes over a selected text only (T10, T15), without one the key does nothing
			const selection: Selection | null = window.getSelection();
			if (selection === null || selection.isCollapsed)
			{
				return;
			}

			// the toolbar is on its way, or it was closed by Esc and comes back only with the next change
			// of the selection: it is asked for now and takes the focus once it is shown
			this.floatingToolbarFocusRequestedAt = Date.now();
			const floatingToolbar: InstanceType<typeof Plugins.FloatingToolbar.FloatingToolbarPlugin> | null = (
				this.textEditor.getPlugin(Plugins.FloatingToolbar.FloatingToolbarPlugin)
			);
			this.textEditor.getEditorState().read((): void => {
				floatingToolbar?.update();
			});
		},
		focusFloatingToolbar(this: CommentTextAreaInstance): void
		{
			const popup: Popup | null = this.floatingToolbarPopup;
			if (popup !== null)
			{
				getFloatingToolbarButtons(popup.getPopupContainer())[0]?.focus();
			}
		},
		onFloatingToolbarKeyDown(this: CommentTextAreaInstance, event: KeyboardEvent): void
		{
			const popupContainer: HTMLElement | undefined = this.floatingToolbarPopup?.getPopupContainer();
			if (this.tearingDown || !popupContainer)
			{
				return;
			}

			if (event.key === 'Escape')
			{
				// the text takes the focus back with its selection, the popup closes by its own Esc;
				// Esc does not reach the card, which listens to it on document
				event.stopPropagation();
				this.textEditor.focus();

				return;
			}

			if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey)
			{
				return;
			}

			// the arrows of ui.text-editor go over the buttons; the toolbar lives at the end of the body,
			// so Tab goes round them as well instead of leaving to the end of the page
			const buttons: HTMLElement[] = getFloatingToolbarButtons(popupContainer);
			if (buttons.length === 0)
			{
				return;
			}

			event.preventDefault();
			const index: number = buttons.indexOf(document.activeElement as HTMLElement);
			let next: number = event.shiftKey ? index - 1 : index + 1;
			if (index === -1)
			{
				next = event.shiftKey ? buttons.length - 1 : 0;
			}

			buttons[(next + buttons.length) % buttons.length].focus();
		},
		collectOwnMenus(this: CommentTextAreaInstance, menusBefore: Set<Menu>): void
		{
			if (this.tearingDown)
			{
				return;
			}

			const menus: Menu[] = MenuManager.getMenus();
			this.ownMenus.forEach((menu: Menu) => {
				if (!menus.includes(menu))
				{
					this.ownMenus.delete(menu);
				}
			});

			menus.forEach((menu: Menu) => {
				if (!menusBefore.has(menu))
				{
					this.ownMenus.add(menu);
				}
			});

			if (this.disabled)
			{
				this.closeOwnMenus();
			}
		},
		closeOwnMenus(this: CommentTextAreaInstance): void
		{
			const menus: Menu[] = MenuManager.getMenus();
			this.ownMenus.forEach((menu: Menu) => {
				if (menus.includes(menu) && menu.isShown())
				{
					menu.close();
				}
			});
		},
		teardownUploader(this: CommentTextAreaInstance): void
		{
			const adapter: VueUploaderAdapter | null = this.uploaderAdapter;
			if (adapter === null)
			{
				return;
			}

			this.uploaderAdapter = null;

			// RichTextArea of ui without the fix leaves the uploader alive and still subscribed to the adapter
			// with handlers that reach the destroyed editor
			if (adapter.getUploader() !== null)
			{
				ADAPTER_ITEM_EVENTS.forEach((eventName: string) => {
					adapter.unsubscribeAll(eventName);
				});
				adapter.destroy();
			}
		},
	},
	// language=Vue
	template: `
		<div
			class="crm-timeline-comment-text-area"
			:class="{ '--locked': disabled, '--layout-message': layout === 'message', '--collapsed': isCollapsed }"
			:inert="disabled"
			@click.capture="onRootClickCapture"
			@click="onRootClick"
			@keydown="onRootKeyDown"
		>
			<component
				:is="textAreaComponent"
				ref="richTextArea"
				:editor-instance="textEditor"
				:files="config.files"
				:uploader-options="uploaderOptions"
				:widget-options="widgetOptions"
			>
				<template #after-buttons>
					<template v-if="isMessageLayout">
						<div class="crm-timeline-comment-text-area__row-start">
							<AirButton
								ref="addButton"
								:text="addButtonText"
								:style="AirButtonStyle.PLAIN"
								:left-icon="Outline.PLUS_M"
								:disabled="disabled"
								:dataset="{ testid: 'crm-timeline-comment-text-editor-add' }"
								@click="openAddMenu"
							/>
							<BMenu
								v-if="isAddMenuShown && !disabled"
								:options="addMenuOptions"
								@close="onAddMenuClose"
							/>
						</div>
						<div ref="smiley" class="crm-timeline-comment-text-area__row-end">
							<AirButton
								ref="smileyButton"
								:style="AirButtonStyle.PLAIN"
								:left-icon="Outline.SMILE"
								:disabled="disabled"
								:dataset="{ testid: 'crm-timeline-comment-text-editor-smile' }"
								@click="openSmileyDialog"
							/>
						</div>
					</template>
					<ActionButton
						v-else
						icon="--mention"
						:title="$Bitrix.Loc.getMessage('TEXT_EDITOR_BTN_MENTION')"
						@click="openMentionDialog"
					/>
				</template>
			</component>
		</div>
	`,
};

function getPhrase(code: string): string
{
	return Loc.hasMessage(code) ? String(Loc.getMessage(code)) : '';
}

function isFloatingToolbarKeys(event: KeyboardEvent): boolean
{
	return (
		event.altKey
		&& !event.ctrlKey
		&& !event.metaKey
		&& !event.shiftKey
		&& (event.key === 'F10' || event.code === 'F10')
	);
}

// the buttons of the floating toolbar the keyboard reaches, in their order: without the disabled ones, the ones a narrow
// toolbar clips (inert) and the hidden "More"
function getFloatingToolbarButtons(popupContainer: HTMLElement): HTMLElement[]
{
	const buttons: HTMLButtonElement[] = [...popupContainer.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')];

	return buttons.filter((button: HTMLButtonElement): boolean => (
		!button.disabled
		&& button.closest('[inert]') === null
		&& button.getClientRects().length > 0
	));
}

// disk callbacks of document creation and cloud selection keep the uploader and may run after
// Uploader.destroy() has dropped its prototype, own no-op methods survive it
function guardLateUploaderCalls(uploader: Uploader): void
{
	Object.assign(uploader, {
		addFile: (): null => null,
		addFiles: (): [] => [],
		getServer: (): null => null,
	});
}

function withoutServerFileId(ids: AttachmentId[], event: ItemEvent): AttachmentId[]
{
	const serverFileId: AttachmentId | null | undefined = event.getData()?.item?.serverFileId;
	if (serverFileId === null || serverFileId === undefined)
	{
		return ids;
	}

	return ids.filter((id: AttachmentId) => String(id) !== String(serverFileId));
}

function addServerFileId(ids: AttachmentId[], event: ItemEvent): void
{
	const serverFileId: AttachmentId | null | undefined = event.getData()?.item?.serverFileId;
	if (serverFileId !== null && serverFileId !== undefined)
	{
		ids.push(serverFileId);
	}
}
