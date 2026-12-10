import { Reflection } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { type Menu, MenuManager } from 'main.popup';
import { ActionButton, type RichTextArea, RichTextAreaComponent } from 'ui.rich-text-area';
import { type BasicEditor, Plugins } from 'ui.text-editor';
import { type Uploader, UploaderEvent, type UploaderFile } from 'ui.uploader.core';
import { type VueUploaderAdapter } from 'ui.uploader.vue';
import { type BitrixVueComponentProps, markRaw } from 'ui.vue3';

import { type AllowEditOptions, ALLOW_EDIT_FIELD, readAllowEditOptions } from '../../feature/allow-edit/allow-edit';
import { resolveAttachmentIds } from '../../feature/attachments/attachments';
import { type CommentEditorOverrides, createCommentTextEditor } from '../../feature/editor-options/editor-options';
import { type CommentEditorConfig } from '../../infrastructure/service/comment-editor-config/types';

import '../../css/comment-text-area.css';

type AttachmentId = number | string;
type ItemEvent = BaseEvent<{ item: { serverFileId?: AttachmentId | null } }>;

type CommentTextAreaInstance = {
	config: CommentEditorConfig,
	disabled: boolean,
	editorEvents: CommentEditorOverrides['events'],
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
	$el: HTMLElement,
	$refs: { richTextArea: { getRichTextArea(): RichTextArea } },
	$emit(eventName: string, ...args: unknown[]): void,
	$nextTick(callback: () => void): Promise<void>,
	focusEnd(): void,
	restoreFocus(element: Element | null): void,
	isUploading(): boolean,
	hasServerFile(file: UploaderFile | undefined): boolean,
	syncUploadState(): void,
	teardownUploader(): void,
	getAttachmentIds(): AttachmentId[],
	getUploader(): Uploader | null,
	closeOwnMenus(): void,
	collectOwnMenus(menusBefore: Set<Menu>): void,
};

const UPLOADER_CONTROLLER = 'disk.uf.integration.diskUploaderController';
// disk is optional: its component is taken at runtime, a static import would break the bundle without disk
const DISK_RICH_TEXT_AREA_CLASS = 'BX.Disk.RichTextArea.DiskRichTextAreaComponent';
const ADAPTER_ITEM_EVENTS = ['Item:onAdd', 'Item:onComplete', 'Item:onRemove'];
const FILE_MENU_BUTTON = '[data-testid="ui-tile-uploader-item-menu-btn"]';

export const CommentTextArea: BitrixVueComponentProps = {
	name: 'CrmTimelineCommentTextArea',
	components: {
		ActionButton,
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
	},
	emits: ['uploadStateChange'],
	beforeCreate(this: CommentTextAreaInstance): void
	{
		this.textEditor = markRaw(createCommentTextEditor(this.config, { events: this.editorEvents }));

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
	},
	computed: {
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

		this.syncUploadState();
	},
	beforeUnmount(this: CommentTextAreaInstance): void
	{
		this.tearingDown = true;
		this.ownMenus.clear();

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
			:class="{ '--locked': disabled }"
			:inert="disabled"
			@click.capture="onRootClickCapture"
			@click="onRootClick"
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
					<ActionButton
						icon="--mention"
						:title="$Bitrix.Loc.getMessage('TEXT_EDITOR_BTN_MENTION')"
						@click="openMentionDialog"
					/>
				</template>
			</component>
		</div>
	`,
};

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
