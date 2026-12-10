/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.Timeline = this.BX.Crm.Timeline || {};
(function (exports, main_core, ui_textEditor, main_popup, ui_richTextArea, ui_uploader_core, ui_vue3) {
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
	function buildCommentEditorOptions(config, overrides = {}) {
		const hasCopilot = main_core.Type.isPlainObject(config.copilot);
		const floatingToolbar = ['bold', 'italic', 'underline', 'strikethrough', '|', 'link'];
		if (hasCopilot) {
			floatingToolbar.push('copilot');
		}
		const options = {
			content: config.text,
			removePlugins: ['BlockToolbar'],
			maxHeight: 600,
			toolbar: ['bold', 'italic', 'underline', 'strikethrough', '|', 'bulleted-list', 'numbered-list', '|', 'link'],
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
		if (main_core.Type.isPlainObject(overrides?.events)) {
			options.events = overrides.events;
		}
		return options;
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
	const CommentTextArea = {
		name: 'CrmTimelineCommentTextArea',
		components: {
			ActionButton: ui_richTextArea.ActionButton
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
			}
		},
		emits: ['uploadStateChange'],
		beforeCreate() {
			this.textEditor = ui_vue3.markRaw(createCommentTextEditor(this.config, {
				events: this.editorEvents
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
		},
		computed: {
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
					} else if (this.focusBeforeLock !== null) {
						const focusBeforeLock = this.focusBeforeLock;
						this.focusBeforeLock = null;
						void this.$nextTick(() => this.restoreFocus(focusBeforeLock));
					}
				},
				immediate: true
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
			this.syncUploadState();
		},
		beforeUnmount() {
			this.tearingDown = true;
			this.ownMenus.clear();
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
	`
	};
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
	exports.resolveAttachmentIds = resolveAttachmentIds;

})(this.BX.Crm.Timeline.Editors = this.BX.Crm.Timeline.Editors || {}, BX, BX.UI.TextEditor, BX.Main, BX.UI.RichTextArea, BX.UI.Uploader, BX.Vue3);
//# sourceMappingURL=comment-text-editor.bundle.js.map
