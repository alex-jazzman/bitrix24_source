/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.Timeline = this.BX.Crm.Timeline || {};
(function (exports, main_core, ui_textEditor, main_core_events, main_popup, ui_cnt, ui_iconSet_api_core, ui_iconSet_outline, ui_richTextArea, ui_system_menu_vue, ui_uploader_core, ui_vue3, ui_vue3_components_button) {
	'use strict';

	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	function mapConfigDto(dto) {
		const config = {
			text: main_core.Type.isString(dto?.text) ? dto.text : '',
			attachedIds: toArray(dto?.attachedIds).map(id => Number(id)),
			files: toArray(dto?.files),
			missingAttachedIds: toArray(dto?.missingAttachedIds).map(id => Number(id)),
			missingInlineReferences: toArray(dto?.missingInlineReferences).map(reference => String(reference)),
			sizedStubInlineReferences: toArray(dto?.sizedStubInlineReferences).map(reference => String(reference)),
			mention: main_core.Type.isPlainObject(dto?.mention) ? dto.mention : {}
		};
		if (main_core.Type.isPlainObject(dto?.copilot)) {
			config.copilot = dto.copilot;
		}
		return config;
	}
	function mapConfigError(response) {
		const errors = main_core.Type.isPlainObject(response) ? response.errors : null;
		const firstError = main_core.Type.isArrayFilled(errors) ? errors[0] : null;
		if (!main_core.Type.isPlainObject(firstError) || firstError.code === NETWORK_ERROR_CODE) {
			return {
				code: '',
				message: ''
			};
		}
		return {
			code: main_core.Type.isNil(firstError.code) ? '' : String(firstError.code),
			message: main_core.Type.isNil(firstError.message) ? '' : String(firstError.message)
		};
	}
	function toArray(value) {
		return main_core.Type.isArray(value) ? value : [];
	}

	const GET_CONFIG_ACTION = 'crm.timeline.commenteditor.getConfig';
	async function fetchCommentEditorConfig(params) {
		try {
			const response = await main_core.ajax.runAction(GET_CONFIG_ACTION, {
				data: {
					ownerTypeId: params.ownerTypeId,
					ownerId: params.ownerId,
					commentId: params.commentId
				}
			});
			return mapConfigDto(response.data);
		} catch (response) {
			throw mapConfigError(response);
		}
	}

	const COMMENT_EXTRA_PLUGINS = ['Quote', 'Code', 'Table', 'Video', 'Spoiler', 'Smiley', 'InlineCode'];
	const COMMENT_MENTION_ENTITIES = ['user', 'department', 'project'];
	const COMMENT_LAYOUT_DEFAULT = 'default';
	const COMMENT_LAYOUT_MESSAGE = 'message';
	const COMMENT_TOOLBAR = ['bold', 'italic', 'underline', 'strikethrough', '|', 'bulleted-list', 'numbered-list', '|', 'link'];
	const COMMENT_FLOATING_TOOLBAR = ['bold', 'italic', 'underline', 'strikethrough', '|', 'link'];
	function buildCommentEditorOptions(config, overrides = {}) {
		const hasCopilot = main_core.Type.isPlainObject(config.copilot);
		const isMessageLayout = overrides?.layout === COMMENT_LAYOUT_MESSAGE;
		const floatingToolbar = isMessageLayout ? [...COMMENT_TOOLBAR, 'inline-code'] : [...COMMENT_FLOATING_TOOLBAR];
		if (hasCopilot) {
			floatingToolbar.push('copilot');
		}
		const options = {
			content: config.text,
			removePlugins: ['BlockToolbar'],
			maxHeight: 600,
			toolbar: [...COMMENT_TOOLBAR],
			hideToolbar: false,
			floatingToolbar,
			placeholder: main_core.Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER') ?? undefined,
			paragraphPlaceholder: 'auto',
			file: {
				mode: 'disk',
				files: config.files
			},
			mention: buildMentionOptions(config.mention),
			copilot: hasCopilot ? {
				...config.copilot,
				triggerBySpace: true
			} : {
				copilotOptions: null
			},
			extraPlugins: [...COMMENT_EXTRA_PLUGINS]
		};
		if (isMessageLayout) {
			options.toolbar = [];
			options.placeholder = getMessageLayoutPlaceholder();
			delete options.paragraphPlaceholder;
		}
		if (main_core.Type.isPlainObject(overrides?.events)) {
			options.events = overrides.events;
		}
		return options;
	}
	function getMessageLayoutPlaceholder() {
		const placeholder = main_core.Loc.getMessage('CRM_TIMELINE_COMMENT_EDITOR_PLACEHOLDER');
		if (main_core.Type.isStringFilled(placeholder)) {
			return placeholder;
		}
		return main_core.Loc.getMessage('CRM_TIMELINE_COMMENT_PLACEHOLDER') ?? undefined;
	}
	function buildMentionOptions(mention) {
		const options = main_core.Type.isPlainObject(mention) ? mention : {};
		const entities = main_core.Type.isArray(options.entities) ? options.entities : [];
		const dialogEntities = main_core.Type.isPlainObject(options.dialogOptions) && main_core.Type.isArray(options.dialogOptions.entities) ? options.dialogOptions.entities : [];
		const declaredEntities = new Set([...entities, ...dialogEntities.map(entity => main_core.Type.isPlainObject(entity) ? entity.id : null)]);
		if (COMMENT_MENTION_ENTITIES.every(entityId => declaredEntities.has(entityId))) {
			return mention;
		}
		return {
			...options,
			entities: [...new Set([...entities, ...COMMENT_MENTION_ENTITIES])]
		};
	}
	function createCommentTextEditor(config, overrides = {}) {
		return new ui_textEditor.BasicEditor(buildCommentEditorOptions(config, overrides));
	}

	function resolveAttachmentIds(attachedIds, removedIds, addedIds) {
		const removed = new Set(removedIds.map(id => String(id)));
		const seen = new Set();
		const result = [];
		[...attachedIds, ...addedIds].forEach(id => {
			const key = String(id);
			if (removed.has(key) || seen.has(key)) {
				return;
			}
			seen.add(key);
			result.push(id);
		});
		return result;
	}
	function isEditBlocked(config) {
		return config.missingAttachedIds.length > 0 || config.missingInlineReferences.length > 0 || config.sizedStubInlineReferences.length > 0;
	}

	const ALLOW_EDIT_FIELD = 'CRM_TIMELINE_DISK_ATTACHED_OBJECT_ALLOW_EDIT';
	function readAllowEditOptions(container, attachmentIds) {
		const values = new Map();
		container.querySelectorAll('input').forEach(input => {
			values.set(input.name, input.value);
		});
		const options = {};
		attachmentIds.forEach(id => {
			const value = values.get(`${ALLOW_EDIT_FIELD}[${id}]`);
			if (value !== undefined) {
				options[String(id)] = value === '1' ? '1' : '0';
			}
		});
		return options;
	}

	const UPLOADER_CONTROLLER = 'disk.uf.integration.diskUploaderController';
	const DISK_RICH_TEXT_AREA_CLASS = 'BX.Disk.RichTextArea.DiskRichTextAreaComponent';
	const ADAPTER_ITEM_EVENTS = ['Item:onAdd', 'Item:onComplete', 'Item:onRemove'];
	const FILE_MENU_BUTTON = '[data-testid="ui-tile-uploader-item-menu-btn"]';
	const SMILEY_DIALOG_EVENTS = 'BX.UI.TextEditor.SmileyDialog';
	const ADD_MENU_TEST_ID = 'crm-timeline-comment-text-editor-add';
	const FLOATING_TOOLBAR_CLASS = 'crm-timeline-comment-text-area__floating-toolbar';
	const LINK_DIALOG_SHOW_EVENT = 'BX.UI.TextEditor.LinkEditor:onShow';
	const LINK_DIALOG_CLASS = 'crm-timeline-comment-text-area__link-dialog';
	const FLOATING_TOOLBAR_KEYS = 'Alt+F10';
	const FLOATING_TOOLBAR_FOCUS_WAIT = 1500;
	const CommentTextArea = {
		name: 'CrmTimelineCommentTextArea',
		components: {
			ActionButton: ui_richTextArea.ActionButton,
			AirButton: ui_vue3_components_button.Button,
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			config: {
				type: Object,
				required: true
			},
			disabled: {
				type: Boolean,
				default: false
			},
			editorEvents: {
				type: Object,
				default: () => ({})
			},
			layout: {
				type: String,
				default: COMMENT_LAYOUT_DEFAULT,
				validator: value => value === COMMENT_LAYOUT_DEFAULT || value === COMMENT_LAYOUT_MESSAGE
			},
			collapsed: {
				type: Boolean,
				default: false
			}
		},
		emits: ['uploadStateChange', 'popupVisibilityChange'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				isAddMenuShown: false,
				isSmileyDialogShown: false
			};
		},
		beforeCreate() {
			this.textEditor = ui_vue3.markRaw(createCommentTextEditor(this.config, {
				events: this.editorEvents,
				layout: this.layout
			}));
			const diskTextArea = main_core.Reflection.getClass(DISK_RICH_TEXT_AREA_CLASS);
			this.isDiskTextArea = diskTextArea !== null;
			this.textAreaComponent = ui_vue3.markRaw(diskTextArea ?? ui_richTextArea.RichTextAreaComponent);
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
			this.floatingToolbarShowHandler = () => {
				const popup = this.floatingToolbarPopup;
				if (this.tearingDown || popup === null) {
					return;
				}
				popup.getFocusTrap()?.activate({
					initialFocus: false
				});
				const requestedAt = this.floatingToolbarFocusRequestedAt;
				this.floatingToolbarFocusRequestedAt = 0;
				if (requestedAt > 0 && Date.now() - requestedAt < FLOATING_TOOLBAR_FOCUS_WAIT && this.textEditor.hasFocus()) {
					this.focusFloatingToolbar();
				}
			};
			this.floatingToolbarKeyDownHandler = event => this.onFloatingToolbarKeyDown(event);
			this.richTextAreaEvents = {
				'Item:onComplete': event => {
					if (!this.tearingDown) {
						this.removedIds = withoutServerFileId(this.removedIds, event);
						addServerFileId(this.addedIds, event);
					}
				},
				'Item:onRemove': event => {
					if (!this.tearingDown) {
						addServerFileId(this.removedIds, event);
					}
				}
			};
			this.uploaderHandlers = {
				[ui_uploader_core.UploaderEvent.BEFORE_BROWSE]: event => {
					if (this.disabled) {
						event.preventDefault();
					}
				},
				[ui_uploader_core.UploaderEvent.FILE_BEFORE_ADD]: event => {
					if (this.disabled || this.hasServerFile(event.getData()?.file)) {
						event.preventDefault();
					}
				},
				[ui_uploader_core.UploaderEvent.FILE_STATUS_CHANGE]: () => {
					this.syncUploadState();
				},
				[ui_uploader_core.UploaderEvent.FILE_REMOVE]: () => {
					this.syncUploadState();
				}
			};
			const onSmileyDialogVisibility = (event, isShown) => {
				const targetNode = event.getTarget()?.getTargetNode?.() ?? null;
				if (!this.tearingDown && targetNode !== null && targetNode === this.$refs.smiley) {
					this.isSmileyDialogShown = isShown;
				}
			};
			this.smileyDialogHandlers = {
				[`${SMILEY_DIALOG_EVENTS}:onShow`]: event => onSmileyDialogVisibility(event, true),
				[`${SMILEY_DIALOG_EVENTS}:onClose`]: event => onSmileyDialogVisibility(event, false),
				[`${SMILEY_DIALOG_EVENTS}:onDestroy`]: event => onSmileyDialogVisibility(event, false)
			};
			this.linkDialogShowHandler = event => {
				if (this.tearingDown) {
					return;
				}
				const linkPlugin = this.textEditor.getPlugin(ui_textEditor.Plugins.Link.LinkPlugin);
				const dialog = event.getTarget();
				if (linkPlugin !== null && dialog !== null && dialog === linkPlugin.getDialog()) {
					main_core.Dom.addClass(dialog.getPopup().getPopupContainer(), LINK_DIALOG_CLASS);
				}
			};
		},
		computed: {
			isMessageLayout() {
				return this.layout === COMMENT_LAYOUT_MESSAGE;
			},
			isCollapsed() {
				return this.collapsed && this.isMessageLayout;
			},
			isRowPopupShown() {
				return this.isAddMenuShown && !this.disabled || this.isSmileyDialogShown;
			},
			addButtonText() {
				return getPhrase('CRM_TIMELINE_COMMENT_EDITOR_ADD');
			},
			addMenuItems() {
				const items = [];
				if (this.canAttachFiles()) {
					const fileCount = this.getFileCount();
					items.push({
						id: 'file',
						dataset: {
							testid: `${ADD_MENU_TEST_ID}-file`
						},
						title: getPhrase('UI_RICH_TEXT_AREA_UPLOAD_FILE'),
						icon: ui_iconSet_api_core.Outline.ATTACH,
						...(fileCount > 0 ? {
							counter: {
								value: fileCount,
								useAirDesign: true,
								style: ui_cnt.CounterStyle.FILLED_NO_ACCENT
							}
						} : {}),
						onClick: () => this.toggleFilePanel()
					});
				}
				if (this.canCreateDocuments()) {
					items.push({
						id: 'create-document',
						dataset: {
							testid: `${ADD_MENU_TEST_ID}-create-document`
						},
						title: getPhrase('UI_RICH_TEXT_AREA_CREATE_DOCUMENT'),
						icon: ui_iconSet_api_core.Outline.FILE,
						onClick: () => {
							if (!this.tearingDown) {
								this.$refs.richTextArea?.handleCreateDocumentClick?.();
							}
						}
					});
				}
				return items;
			},
			addMenuOptions() {
				return {
					bindElement: this.$refs.addButton?.button.getContainer() ?? null,
					items: this.addMenuItems
				};
			},
			uploaderOptions() {
				return {
					controller: UPLOADER_CONTROLLER,
					hiddenFieldsContainer: this.hiddenFieldsContainer
				};
			},
			widgetOptions() {
				const tileWidgetOptions = {
					readonly: this.disabled
				};
				if (!this.isDiskTextArea) {
					return {
						events: this.richTextAreaEvents,
						tileWidgetOptions
					};
				}
				return {
					insertIntoText: true,
					allowDocumentFieldName: ALLOW_EDIT_FIELD,
					tileWidgetOptions,
					richTextOptions: {
						events: this.richTextAreaEvents
					}
				};
			}
		},
		watch: {
			disabled: {
				handler(disabled) {
					this.textEditor.setEditable(!disabled);
					if (disabled) {
						this.focusBeforeLock = document.activeElement;
						this.closeOwnMenus();
						this.isAddMenuShown = false;
					} else if (this.focusBeforeLock !== null) {
						const focusBeforeLock = this.focusBeforeLock;
						this.focusBeforeLock = null;
						void this.$nextTick(() => this.restoreFocus(focusBeforeLock));
					}
				},
				immediate: true
			},
			isRowPopupShown(isShown) {
				this.$emit('popupVisibilityChange', isShown);
			}
		},
		mounted() {
			const adapter = this.$refs.richTextArea.getRichTextArea().getUploaderAdapter();
			this.uploaderAdapter = ui_vue3.markRaw(adapter);
			adapter.setRemoveFilesFromServerWhenDestroy(false);
			const uploader = adapter.getUploader();
			Object.entries(this.uploaderHandlers).forEach(([eventName, handler]) => {
				uploader.subscribe(eventName, handler);
			});
			if (this.isMessageLayout) {
				const smileyLabel = getPhrase('TEXT_EDITOR_BTN_SMILEYS');
				this.$refs.smileyButton?.button.setProps({
					'aria-label': smileyLabel === '' ? null : smileyLabel
				});
				Object.entries(this.smileyDialogHandlers).forEach(([eventName, handler]) => {
					main_core_events.EventEmitter.subscribe(eventName, handler);
				});
				main_core_events.EventEmitter.subscribe(LINK_DIALOG_SHOW_EVENT, this.linkDialogShowHandler);
				const floatingToolbar = this.textEditor.getPlugin(ui_textEditor.Plugins.FloatingToolbar.FloatingToolbarPlugin);
				if (floatingToolbar !== null) {
					const popup = floatingToolbar.getPopup();
					const popupContainer = popup.getPopupContainer();
					this.floatingToolbarPopup = ui_vue3.markRaw(popup);
					main_core.Dom.addClass(popupContainer, FLOATING_TOOLBAR_CLASS);
					main_core.Dom.attr(popupContainer.querySelector('[role="toolbar"]'), 'aria-keyshortcuts', FLOATING_TOOLBAR_KEYS);
					popup.subscribe('onAfterShow', this.floatingToolbarShowHandler);
					main_core.Event.bind(popupContainer, 'keydown', this.floatingToolbarKeyDownHandler);
				}
			}
			this.syncUploadState();
		},
		beforeUnmount() {
			this.tearingDown = true;
			this.ownMenus.clear();
			if (this.isMessageLayout) {
				Object.entries(this.smileyDialogHandlers).forEach(([eventName, handler]) => {
					main_core_events.EventEmitter.unsubscribe(eventName, handler);
				});
				main_core_events.EventEmitter.unsubscribe(LINK_DIALOG_SHOW_EVENT, this.linkDialogShowHandler);
			}
			if (this.floatingToolbarPopup !== null) {
				this.floatingToolbarPopup.unsubscribe('onAfterShow', this.floatingToolbarShowHandler);
				main_core.Event.unbind(this.floatingToolbarPopup.getPopupContainer(), 'keydown', this.floatingToolbarKeyDownHandler);
				this.floatingToolbarPopup = null;
			}
			const uploader = this.getUploader();
			if (uploader !== null) {
				Object.entries(this.uploaderHandlers).forEach(([eventName, handler]) => {
					uploader.unsubscribe(eventName, handler);
				});
				guardLateUploaderCalls(uploader);
			}
		},
		errorCaptured(error, instance) {
			if (this.tearingDown && instance?.$options?.name === 'RichTextAreaComponent') {
				return false;
			}
			return undefined;
		},
		unmounted() {
			this.teardownUploader();
		},
		methods: {
			getText() {
				return this.textEditor.getText();
			},
			focusEnd() {
				this.textEditor.focus(null, {
					defaultSelection: 'rootEnd'
				});
			},
			restoreFocus(element) {
				if (this.tearingDown) {
					return;
				}
				if (element instanceof HTMLElement && element !== document.body && element.isConnected && !this.$el.contains(element)) {
					const activeElement = document.activeElement;
					if (activeElement === null || activeElement === document.body) {
						element.focus();
					}
					return;
				}
				this.focusEnd();
			},
			openMentionDialog() {
				this.textEditor.focus(() => {
					this.textEditor.dispatchCommand(ui_textEditor.Plugins.Mention.INSERT_MENTION_DIALOG_COMMAND);
				});
			},
			hasFocus() {
				return this.textEditor.hasFocus();
			},
			isPopupShown() {
				return this.isRowPopupShown;
			},
			openAddMenu() {
				if (!this.disabled) {
					this.isAddMenuShown = true;
				}
			},
			onAddMenuClose() {
				this.isAddMenuShown = false;
			},
			openSmileyDialog() {
				const targetNode = this.$refs.smiley;
				if (this.disabled || !targetNode) {
					return;
				}
				this.textEditor.focus(() => {
					this.textEditor.dispatchCommand(ui_textEditor.Plugins.Smiley.INSERT_SMILEY_DIALOG_COMMAND, {
						targetNode
					});
				}, {
					defaultSelection: 'rootEnd'
				});
			},
			canAttachFiles() {
				return this.$refs.richTextArea?.getRichTextArea().isFilePluginEnabled() === true;
			},
			canCreateDocuments() {
				return this.isDiskTextArea && this.$refs.richTextArea?.canCreateDocuments === true;
			},
			getFileCount() {
				return this.isDiskTextArea ? Number(this.$refs.richTextArea?.fileCount ?? 0) : 0;
			},
			toggleFilePanel() {
				const richTextArea = this.tearingDown ? null : this.$refs.richTextArea ?? null;
				if (richTextArea === null) {
					return;
				}
				if (this.isDiskTextArea) {
					richTextArea.handleFileClick?.();
					return;
				}
				richTextArea.$refs.fileButton?.$el.click();
			},
			getAttachmentIds() {
				return resolveAttachmentIds(this.config.attachedIds, this.removedIds, this.addedIds);
			},
			getAllowEditOptions() {
				return readAllowEditOptions(this.hiddenFieldsContainer, this.getAttachmentIds());
			},
			isUploading() {
				const uploader = this.getUploader();
				if (uploader === null) {
					return false;
				}
				return uploader.getFiles().some(file => file.isInProgress());
			},
			hasServerFile(file) {
				const serverFileId = file?.getServerFileId() ?? null;
				const uploader = this.getUploader();
				if (serverFileId === null || uploader === null) {
					return false;
				}
				return uploader.getFiles().some(addedFile => addedFile !== file && String(addedFile.getServerFileId()) === String(serverFileId));
			},
			discardUploads() {
				this.getUploader()?.removeFiles();
			},
			getUploader() {
				return this.uploaderAdapter?.getUploader() ?? null;
			},
			syncUploadState() {
				if (this.tearingDown) {
					return;
				}
				const isUploading = this.isUploading();
				if (isUploading !== this.lastUploading) {
					this.lastUploading = isUploading;
					this.$emit('uploadStateChange', isUploading);
				}
			},
			onRootClickCapture(event) {
				const target = event.target;
				this.menusBeforeClick = target instanceof Element && target.closest(FILE_MENU_BUTTON) !== null ? new Set(main_popup.MenuManager.getMenus()) : null;
			},
			onRootClick() {
				const menusBefore = this.menusBeforeClick;
				this.menusBeforeClick = null;
				if (menusBefore !== null) {
					setTimeout(() => this.collectOwnMenus(menusBefore));
				}
				if (this.isCollapsed && !this.disabled && !this.textEditor.hasFocus()) {
					this.focusEnd();
				}
			},
			onRootKeyDown(event) {
				this.floatingToolbarFocusRequestedAt = 0;
				if (!this.isMessageLayout || this.disabled || this.floatingToolbarPopup === null || !isFloatingToolbarKeys(event) || !this.textEditor.getEditableContainer().contains(event.target)) {
					return;
				}
				event.preventDefault();
				if (this.floatingToolbarPopup.isShown()) {
					this.focusFloatingToolbar();
					return;
				}
				const selection = window.getSelection();
				if (selection === null || selection.isCollapsed) {
					return;
				}
				this.floatingToolbarFocusRequestedAt = Date.now();
				const floatingToolbar = this.textEditor.getPlugin(ui_textEditor.Plugins.FloatingToolbar.FloatingToolbarPlugin);
				this.textEditor.getEditorState().read(() => {
					floatingToolbar?.update();
				});
			},
			focusFloatingToolbar() {
				const popup = this.floatingToolbarPopup;
				if (popup !== null) {
					getFloatingToolbarButtons(popup.getPopupContainer())[0]?.focus();
				}
			},
			onFloatingToolbarKeyDown(event) {
				const popupContainer = this.floatingToolbarPopup?.getPopupContainer();
				if (this.tearingDown || !popupContainer) {
					return;
				}
				if (event.key === 'Escape') {
					event.stopPropagation();
					this.textEditor.focus();
					return;
				}
				if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) {
					return;
				}
				const buttons = getFloatingToolbarButtons(popupContainer);
				if (buttons.length === 0) {
					return;
				}
				event.preventDefault();
				const index = buttons.indexOf(document.activeElement);
				let next = event.shiftKey ? index - 1 : index + 1;
				if (index === -1) {
					next = event.shiftKey ? buttons.length - 1 : 0;
				}
				buttons[(next + buttons.length) % buttons.length].focus();
			},
			collectOwnMenus(menusBefore) {
				if (this.tearingDown) {
					return;
				}
				const menus = main_popup.MenuManager.getMenus();
				this.ownMenus.forEach(menu => {
					if (!menus.includes(menu)) {
						this.ownMenus.delete(menu);
					}
				});
				menus.forEach(menu => {
					if (!menusBefore.has(menu)) {
						this.ownMenus.add(menu);
					}
				});
				if (this.disabled) {
					this.closeOwnMenus();
				}
			},
			closeOwnMenus() {
				const menus = main_popup.MenuManager.getMenus();
				this.ownMenus.forEach(menu => {
					if (menus.includes(menu) && menu.isShown()) {
						menu.close();
					}
				});
			},
			teardownUploader() {
				const adapter = this.uploaderAdapter;
				if (adapter === null) {
					return;
				}
				this.uploaderAdapter = null;
				if (adapter.getUploader() !== null) {
					ADAPTER_ITEM_EVENTS.forEach(eventName => {
						adapter.unsubscribeAll(eventName);
					});
					adapter.destroy();
				}
			}
		},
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
	`
	};
	function getPhrase(code) {
		return main_core.Loc.hasMessage(code) ? String(main_core.Loc.getMessage(code)) : '';
	}
	function isFloatingToolbarKeys(event) {
		return event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && (event.key === 'F10' || event.code === 'F10');
	}
	function getFloatingToolbarButtons(popupContainer) {
		const buttons = [...popupContainer.querySelectorAll('[role="toolbar"] button')];
		return buttons.filter(button => !button.disabled && button.closest('[inert]') === null && button.getClientRects().length > 0);
	}
	function guardLateUploaderCalls(uploader) {
		Object.assign(uploader, {
			addFile: () => null,
			addFiles: () => [],
			getServer: () => null
		});
	}
	function withoutServerFileId(ids, event) {
		const serverFileId = event.getData()?.item?.serverFileId;
		if (serverFileId === null || serverFileId === undefined) {
			return ids;
		}
		return ids.filter(id => String(id) !== String(serverFileId));
	}
	function addServerFileId(ids, event) {
		const serverFileId = event.getData()?.item?.serverFileId;
		if (serverFileId !== null && serverFileId !== undefined) {
			ids.push(serverFileId);
		}
	}

	exports.ALLOW_EDIT_FIELD = ALLOW_EDIT_FIELD;
	exports.COMMENT_EXTRA_PLUGINS = COMMENT_EXTRA_PLUGINS;
	exports.CommentTextArea = CommentTextArea;
	exports.buildCommentEditorOptions = buildCommentEditorOptions;
	exports.createCommentTextEditor = createCommentTextEditor;
	exports.fetchCommentEditorConfig = fetchCommentEditorConfig;
	exports.isEditBlocked = isEditBlocked;
	exports.mapConfigDto = mapConfigDto;
	exports.mapConfigError = mapConfigError;
	exports.resolveAttachmentIds = resolveAttachmentIds;

})(this.BX.Crm.Timeline.Editors = this.BX.Crm.Timeline.Editors || {}, BX, BX.UI.TextEditor, BX.Event, BX.Main, BX.UI, BX.UI.IconSet, window, BX.UI.RichTextArea, BX.UI.System.Menu, BX.UI.Uploader, BX.Vue3, BX.Vue3.Components);
//# sourceMappingURL=comment-text-editor.bundle.js.map
