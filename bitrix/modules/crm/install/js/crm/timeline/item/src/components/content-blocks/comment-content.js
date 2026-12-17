import { Runtime, Text, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { UI } from 'ui.notification';
import { BitrixVue, markRaw } from 'ui.vue3';
import { CommentEditor } from 'crm.timeline.editors.comment-editor';
import { BCircle, BLine } from 'ui.system.skeleton.vue';

import { Action } from '../../action';
import { EditableDescription } from './editable-description';
import { ButtonState } from '../enums/button-state';
import 'main.lazyload';

const TYPE_LOAD_FILES_BLOCK = 1;
const TYPE_LOAD_TEXT_CONTENT = 2;

const TEXT_EDITOR_EXTENSION = 'crm.timeline.editors.comment-text-editor';
const COMMENT_SAVED_EVENT = 'BX.Crm.Timeline.Comment:onSaved';
const TEXT_EDITOR_SKELETON_DELAY = 200;

/**
 * @extends EditableDescription
 */
export default BitrixVue.cloneComponent(EditableDescription, {
	components: {
		BCircle,
		BLine,
	},

	props: {
		filesCount: {
			type: Number,
			required: false,
			default: 0,
		},
		filesKey: {
			type: String,
			required: false,
			default: '',
		},
		hasInlineFiles: {
			type: Boolean,
			required: false,
			default: false,
		},
		loadAction: {
			type: Object,
			required: false,
			default: () => ({}),
		},
	},

	inject: ['commentTextEditorEnabled'],

	data(): Object {
		return {
			...this.parentData(),
			value: this.text,
			oldValue: this.text,
			isTextLoaded: false,
			isTextChanged: false,
			isMoving: false,
			isFilesBlockDisplayed: this.filesCount > 0,
			filesHtmlBlock: null,
			viewerGroupPrefix: Text.getRandom(16),
			textEditorConfig: null,
			textEditorComponent: null,
			isTextEditorLoading: false,
			isTextEditorSkeletonVisible: false,
			isTextEditorUploading: false,
		};
	},

	computed: {
		isTextEditorMode(): boolean
		{
			return this.commentTextEditorEnabled === true;
		},

		textEditorEvents(): Object
		{
			return {
				onMetaEnter: () => {
					this.saveContent();
				},
				onEmptyContentToggle: (event: BaseEvent) => {
					this.isContentEmpty = event.getData().isEmpty;
				},
			};
		},

		textWrapperClassName(): Array
		{
			return [
				'crm-timeline__editable-text_content',
				{
					'--is-editor-loaded': this.isEdit && !this.isTextEditorMode,
				},
			];
		},

		// the text editor draws its own frame, so the card block drops its frame and paddings
		hasTextEditorFrame(): boolean
		{
			return this.isTextEditorMode && (this.isEdit || this.isTextEditorSkeletonVisible);
		},

		isTextViewVisible(): boolean
		{
			return !this.isEdit && !this.isTextEditorSkeletonVisible;
		},

		// with the text editor the pencil of a long comment stands after the text, as the one of a short comment
		hasCornerButtonPair(): boolean
		{
			return this.isLongText
				&& this.isCopied
				&& this.isEditable
				&& this.isEditButtonVisible
				&& !this.isTextEditorMode
			;
		},

		isCornerEditVisible(): boolean
		{
			return this.isLongText
				&& this.isTextViewVisible
				&& this.isEditable
				&& this.isEditButtonVisible
				&& !this.isTextEditorMode
			;
		},

		hasInlineButtons(): boolean
		{
			return this.isTextViewVisible && (!this.isLongText || this.isTextEditorMode);
		},

		// with the text editor the copy stays in the top right corner whatever the length of the text
		isCornerCopyVisible(): boolean
		{
			return this.isCopied && this.isTextViewVisible && (this.isLongText || this.isTextEditorMode);
		},

		saveTextButtonState(): string
		{
			if (this.isTextEditorUploading)
			{
				return ButtonState.DISABLED;
			}

			return this.parentSaveTextButtonState;
		},
	},

	methods: {
		startEditing(): void
		{
			if (this.isTextEditorMode)
			{
				void this.startTextEditorEditing();

				return;
			}

			this.isEdit = true;
			this.isCollapsed = true;

			this.$nextTick(() => {
				this.editor.show(this.$refs.editor);
			});

			this.emitEvent('Comment:StartEdit');
		},

		async startTextEditorEditing(): Promise<void>
		{
			if (this.isEdit || this.isTextEditorLoading)
			{
				return;
			}

			this.isTextEditorLoading = true;
			const skeletonTimeoutId = setTimeout(() => {
				this.isTextEditorSkeletonVisible = true;
			}, TEXT_EDITOR_SKELETON_DELAY);

			try
			{
				const textEditorModule = await this.loadTextEditorModule();
				if (!textEditorModule)
				{
					this.notify(this.$Bitrix.Loc.getMessage('CRM_TIMELINE_ITEM_COMMENT_EDIT_LOAD_ERROR'));

					return;
				}

				const config = await this.fetchTextEditorConfig(textEditorModule);
				if (!config)
				{
					return;
				}

				if (textEditorModule.isEditBlocked(config))
				{
					this.notify(this.$Bitrix.Loc.getMessage('CRM_TIMELINE_ITEM_COMMENT_EDIT_FILES_UNAVAILABLE'));

					return;
				}

				this.textEditorModule = textEditorModule;
				this.textEditorComponent = markRaw(textEditorModule.CommentTextArea);
				this.textEditorConfig = markRaw(config);
				this.isTextEditorUploading = false;
				this.isContentEmpty = config.text.trim() === '';
				this.isEdit = true;
				this.isCollapsed = true;

				this.$nextTick(() => {
					this.$refs.textArea?.focusEnd();
				});

				this.emitEvent('Comment:StartEdit');
			}
			finally
			{
				clearTimeout(skeletonTimeoutId);
				this.isTextEditorSkeletonVisible = false;
				this.isTextEditorLoading = false;
			}
		},

		async loadTextEditorModule(): Promise<?Object>
		{
			try
			{
				const textEditorModule = await Runtime.loadExtension(TEXT_EDITOR_EXTENSION);

				return Type.isFunction(textEditorModule?.fetchCommentEditorConfig) ? textEditorModule : null;
			}
			catch
			{
				return null;
			}
		},

		async fetchTextEditorConfig(textEditorModule: Object): Promise<?Object>
		{
			const { ownerTypeId, ownerId, commentId } = this.saveAction?.actionParams ?? {};

			try
			{
				return await textEditorModule.fetchCommentEditorConfig({ ownerTypeId, ownerId, commentId });
			}
			catch (error)
			{
				this.notify(
					Type.isStringFilled(error?.message)
						? Text.encode(error.message)
						: this.$Bitrix.Loc.getMessage('CRM_TIMELINE_ITEM_COMMENT_EDIT_LOAD_ERROR'),
				);

				return null;
			}
		},

		onEditKeyDown(event: KeyboardEvent): void
		{
			// Esc neither cancels the text editor editing nor reaches the card, which listens to it on document
			if (this.isEdit && this.isTextEditorMode && event.key === 'Escape')
			{
				event.stopPropagation();
			}
		},

		onTextEditorUploadStateChange(isUploading: boolean): void
		{
			this.isTextEditorUploading = isUploading;
		},

		notify(content: string): void
		{
			UI.Notification.Center.notify({
				content,
				autoHideDelay: 5000,
			});
		},

		cancelEditing(): void
		{
			if (!this.isEdit || this.isSaving)
			{
				return;
			}

			if (this.isTextEditorMode)
			{
				this.$refs.textArea?.discardUploads();
			}

			this.value = this.oldValue;
			this.isEdit = false;

			if (this.filesHtmlBlock)
			{
				void Runtime.html(this.$refs.files, this.filesHtmlBlock).then(() => {
					this.registerImages(this.$refs.files);
					BX.LazyLoad.showImages();

					this.emitEvent('Comment:FinishEdit');
				});
			}
			else
			{
				this.emitEvent('Comment:FinishEdit');
			}
		},

		toggleIsCollapsed(): void
		{
			this.parentToggleIsCollapsed();

			if (!this.isTextLoaded)
			{
				this.executeLoadAction(TYPE_LOAD_TEXT_CONTENT, this.$refs.text);
			}
		},

		checkIsLongText(): boolean
		{
			const textBlock = this.$refs.text;
			if (!textBlock)
			{
				return false;
			}

			const textBlockMaxHeightStyle = window.getComputedStyle(textBlock)
				.getPropertyValue('--crm-timeline__editable-text_max-height')
			;
			const textBlockMaxHeight = parseFloat(textBlockMaxHeightStyle.slice(0, -2));

			const root = this.filesCount > 0
				? this.$refs.rootElement
				: this.$refs.rootWrapperElement;

			// the inline copy button must not wrap the last line and turn a comment that fits into a long one
			const copyButton = this.$refs.copyTextBtn;
			const copyButtonDisplay = copyButton?.style.display;
			if (copyButton)
			{
				copyButton.style.display = 'none';
			}

			// the wider right padding of the corner pair must not keep a shortened comment long on re-measure
			const rootElement = this.$refs.rootElement;
			const hasCopyPairModifier = rootElement.classList.contains('--with-copy-pair');
			if (hasCopyPairModifier)
			{
				rootElement.classList.remove('--with-copy-pair');
			}

			const parentComputedStyles = window.getComputedStyle(root);
			const parentHeight = root.offsetHeight
				- parseFloat(parentComputedStyles.paddingTop)
				- parseFloat(parentComputedStyles.paddingBottom)
			;

			if (hasCopyPairModifier)
			{
				rootElement.classList.add('--with-copy-pair');
			}

			if (copyButton)
			{
				copyButton.style.display = copyButtonDisplay;
			}

			const isLongText = parentHeight > textBlockMaxHeight;

			return isLongText || this.hasInlineFiles;
		},

		saveContent(): void
		{
			if (this.isTextEditorMode)
			{
				this.saveTextEditorContent();

				return;
			}

			const isSaveDisabled = this.saveTextButtonState === ButtonState.LOADING
				|| !this.isEdit
				|| !this.saveAction
			;

			if (isSaveDisabled)
			{
				return;
			}

			const content = this.editor.getContent();
			if (!Type.isStringFilled(content))
			{
				return;
			}

			const htmlContent = this.editor.getHtmlContent();
			const attachmentList = this.editor.getAttachments();
			const attachmentAllowEditOptions = this.editor.getAttachmentsAllowEditOptions(attachmentList);
			this.isSaving = true;

			void this.executeSaveAction(content, attachmentList, attachmentAllowEditOptions).then((response) => {
				this.isEdit = false;

				if (!this.isTextChanged)
				{
					this.oldValue = htmlContent;
					this.value = htmlContent;
				}

				this.$nextTick((): void => {
					this.isLongText = this.checkIsLongText();
					if (!this.isCommentRecreated(response))
					{
						this.executeLoadAction(TYPE_LOAD_FILES_BLOCK, this.$refs.files);
					}
				});

				this.emitEvent('Comment:FinishEdit');
			}).finally(() => {
				this.isSaving = false;
			});
		},

		saveTextEditorContent(): void
		{
			const textArea = this.$refs.textArea;
			if (this.isSaving || !this.isEdit || !this.saveAction || !textArea || textArea.isUploading())
			{
				return;
			}

			const text = textArea.getText();
			if (text.trim() === '')
			{
				return;
			}

			if (this.textEditorModule.isEditBlocked(this.textEditorConfig))
			{
				this.notify(this.$Bitrix.Loc.getMessage('CRM_TIMELINE_ITEM_COMMENT_EDIT_FILES_UNAVAILABLE'));

				return;
			}

			const attachmentIds = textArea.getAttachmentIds();
			const allowEditOptions = textArea.getAllowEditOptions();
			this.isSaving = true;

			this.executeTextEditorSaveAction(text, attachmentIds, allowEditOptions)
				.then((response) => {
					this.isSaving = false;

					// Action resolves a failed request as well, its notification is already shown
					if (response?.status !== 'success')
					{
						return;
					}

					this.isEdit = false;

					this.$nextTick((): void => {
						this.isLongText = this.checkIsLongText();
						if (!this.isCommentRecreated(response))
						{
							this.executeLoadAction(TYPE_LOAD_FILES_BLOCK, this.$refs.files);
						}
					});

					this.emitEvent('Comment:FinishEdit');

					const { ownerTypeId, ownerId, commentId } = this.saveAction.actionParams ?? {};
					EventEmitter.emit(COMMENT_SAVED_EVENT, {
						ownerTypeId,
						ownerId,
						commentId,
						savedCommentId: Number(response.data) || commentId,
					});
				})
				.catch(() => {
					this.isSaving = false;
				})
			;
		},

		executeTextEditorSaveAction(
			text: string,
			attachmentIds: Array<number | string>,
			allowEditOptions: Object,
		): Promise
		{
			// to avoid unintended props mutation
			const actionDescription = Runtime.clone(this.saveAction);

			actionDescription.type = 'runAjaxJsonAction';
			actionDescription.actionParams ??= {};
			actionDescription.actionParams.id = actionDescription.actionParams.commentId;
			actionDescription.actionParams.fields = {
				COMMENT: text,
				ATTACHMENTS: attachmentIds,
			};

			if (Object.keys(allowEditOptions).length > 0)
			{
				actionDescription.actionParams[this.textEditorModule.ALLOW_EDIT_FIELD] = allowEditOptions;
			}

			const action = new Action(actionDescription);

			return action.execute(this);
		},

		// updating a comment bound to several entities recreates it with a new id,
		// and pull events replace the item, so the stale id must not be loaded again
		isCommentRecreated(response): boolean
		{
			const savedCommentId = Number(response?.data);

			return savedCommentId > 0 && savedCommentId !== this.saveAction?.actionParams?.commentId;
		},

		executeSaveAction(content: String, attachmentList: Array, attachmentAllowEditOptions: Object): Promise
		{
			// to avoid unintended props mutation
			const actionDescription = Runtime.clone(this.saveAction);

			actionDescription.actionParams ??= {};
			actionDescription.actionParams.id = actionDescription.actionParams.commentId;
			actionDescription.actionParams.fields = {
				COMMENT: content,
				ATTACHMENTS: attachmentList,
			};

			if (Object.keys(attachmentAllowEditOptions).length > 0)
			{
				actionDescription.actionParams.CRM_TIMELINE_DISK_ATTACHED_OBJECT_ALLOW_EDIT = attachmentAllowEditOptions;
			}

			const action = new Action(actionDescription);

			return action.execute(this);
		},

		executeLoadAction(type: Number, node: HTMLElement): void
		{
			if (this.filesCount === 0)
			{
				this.filesHtmlBlock = null;

				return;
			}

			if (!Type.isDomNode(node) || !this.loadAction)
			{
				return;
			}

			const actionDescription = Runtime.clone(this.loadAction);
			actionDescription.actionParams ??= {};
			actionDescription.actionParams.options = type;

			const action = new Action(actionDescription);

			this.showLoader(true);

			action.execute(this).then((response) => {
				if (type === TYPE_LOAD_FILES_BLOCK)
				{
					this.filesHtmlBlock = response.data.html;
				}
				else if (type === TYPE_LOAD_TEXT_CONTENT)
				{
					this.isTextLoaded = true;
				}

				void Runtime.html(node, response.data.html).then(() => {
					this.registerImages(node);
					BX.LazyLoad.showImages();

					this.showLoader(false);
				});
			}).catch(() => {
				if (type === TYPE_LOAD_FILES_BLOCK)
				{
					this.filesHtmlBlock = null;
				}
				else if (type === TYPE_LOAD_TEXT_CONTENT)
				{
					this.isTextLoaded = false;
				}

				this.showLoader(false);
			});
		},

		registerImages(node: HTMLElement): void
		{
			if (!Type.isDomNode(node))
			{
				return;
			}

			this.registerViewerGroups(node);

			const idsList = [];
			const commentImages = node.querySelectorAll('[data-viewer-type="image"]');
			const commentImagesLength = commentImages.length;
			if (commentImagesLength > 0)
			{
				for (let i = 0; i < commentImagesLength; ++i)
				{
					if (Type.isDomNode(commentImages[i]))
					{
						commentImages[i].id += BX.util.getRandomString(4);
						idsList.push(commentImages[i].id);
					}
				}

				if (idsList.length > 0)
				{
					BX.LazyLoad.registerImages(idsList, null, { dataSrcName: 'thumbSrc' });
				}
			}

			BX.LazyLoad.registerImages(idsList, null, { dataSrcName: 'thumbSrc' });
		},

		registerViewerGroups(node: HTMLElement): void
		{
			if (!Type.isDomNode(node))
			{
				return;
			}

			const prefix = `${this.viewerGroupPrefix}-`;
			node.querySelectorAll('[data-viewer][data-viewer-group-by]').forEach((item) => {
				const group = item.dataset.viewerGroupBy;
				if (group && !item.dataset.viewerSeparateItem && !group.startsWith(prefix))
				{
					item.setAttribute('data-viewer-group-by', `${prefix}${group}`);
				}
			});
		},

		showLoader(showLoader: boolean): void
		{
			if (showLoader)
			{
				if (!this.loader)
				{
					this.loader = new Loader({
						size: 20,
						mode: 'inline',
					});
				}

				this.loader.show(this.$refs.files);
			}
			else if (this.loader)
			{
				this.loader.hide();
			}
		},

		createEditor(): void
		{
			this.editor = new CommentEditor(this.loadAction.actionParams.commentId);
		},

		setIsMoving(flag: boolean = true): void
		{
			this.isMoving = flag;
		},

		setIsFilesBlockDisplayed(flag: boolean = true): void
		{
			this.isFilesBlockDisplayed = flag;

			if (this.filesHtmlBlock)
			{
				void Runtime.html(this.$refs.files, this.filesHtmlBlock).then(() => {
					this.registerImages(this.$refs.files);
					BX.LazyLoad.showImages();
				});
			}
		},
	},

	watch: {
		text(newValue: String): void
		{
			this.value = newValue;
			this.oldValue = newValue;
			this.isTextChanged = true;

			this.$nextTick((): void => {
				this.isLongText = this.checkIsLongText();
				this.executeLoadAction(TYPE_LOAD_FILES_BLOCK, this.$refs.files);
			});
		},

		value(newValue: String): void
		{
			if (!this.isEdit)
			{
				return;
			}

			this.value = newValue;
			this.oldValue = newValue;
		},

		filesCount(newValue: Number): void
		{
			if (this.isMoving)
			{
				return;
			}

			this.isFilesBlockDisplayed = newValue > 0;

			this.$nextTick((): void => {
				this.executeLoadAction(TYPE_LOAD_FILES_BLOCK, this.$refs.files);
			});
		},

		filesKey(): void
		{
			if (this.isMoving)
			{
				return;
			}

			this.$nextTick((): void => {
				this.executeLoadAction(TYPE_LOAD_FILES_BLOCK, this.$refs.files);
			});
		},
	},

	mounted() {
		this.registerViewerGroups(this.$refs.text);

		if (!this.isTextEditorMode)
		{
			this.createEditor();
		}

		this.$nextTick((): void => {
			this.isLongText = this.checkIsLongText();
			this.executeLoadAction(TYPE_LOAD_FILES_BLOCK, this.$refs.files);
		});
	},

	updated() {
		this.registerViewerGroups(this.$refs.text);
		this.registerViewerGroups(this.$refs.files);

		if (!this.isTextEditorMode)
		{
			this.createEditor();
		}
	},

	template: `
		<div ref="rootWrapperElement" class="crm-timeline__editable-text_wrapper --comment">
			<div
				ref="rootElement"
				:class="[
					className,
					{
						'--with-copy-pair': hasCornerButtonPair,
						'--is-text-editor': hasTextEditorFrame,
						'--is-text-editor-mode': isTextEditorMode,
					},
				]"
			>
				<button
					v-if="isCornerEditVisible"
					:disabled="isSaving"
					@click="startEditing"
					:aria-label="editButtonLabel"
					class="crm-timeline__editable-text_edit-btn"
					:class="{ '--ui-hoverable-overlay': isTextEditorMode }"
					data-testid="crm-timeline-comment-corner-edit-btn"
				>
					<span v-if="isTextEditorMode" class="ui-icon-set --edit-l" aria-hidden="true"></span>
					<i v-else class="crm-timeline__editable-text_edit-icon"></i>
				</button>
				<button
					v-if="isCornerCopyVisible"
					ref="copyTextBtn"
					type="button"
					@click="copyText"
					:aria-label="copyButtonLabel"
					class="crm-timeline__text_copy-btn"
					:class="{ '--ui-hoverable-overlay': isTextEditorMode }"
					data-testid="crm-timeline-comment-corner-copy-btn"
				>
					<span v-if="isTextEditorMode" class="ui-icon-set --o-copy" aria-hidden="true"></span>
					<i v-else class="crm-timeline__editable-text_fixed-icon --copy"></i>
				</button>
				<div class="crm-timeline__editable-text_inner" @keydown="onEditKeyDown">
					<div :class="textWrapperClassName">
						<component
							:is="textEditorComponent"
							v-if="isEdit && isTextEditorMode"
							ref="textArea"
							:config="textEditorConfig"
							:disabled="isSaving"
							:editor-events="textEditorEvents"
							layout="message"
							@upload-state-change="onTextEditorUploadStateChange"
						/>
						<div
							v-else-if="isEdit"
							ref="editor"
							:disabled="!isEdit || isSaving"
							class="crm-timeline__editable-text_editor"
						></div>
						<div
							v-else-if="isTextEditorSkeletonVisible"
							class="crm-timeline__editable-text_skeleton"
							data-testid="crm-timeline-comment-edit-skeleton"
						>
							<div class="crm-timeline__editable-text_skeleton-frame">
								<div class="crm-timeline__editable-text_skeleton-body"></div>
								<div class="crm-timeline__editable-text_skeleton-footer">
									<BLine :width="84" :height="10" :radius="8"/>
									<BCircle :size="24"/>
								</div>
							</div>
							<div class="crm-timeline__editable-text_skeleton-actions">
								<BLine :width="100" :height="34" :radius="8"/>
								<BLine :width="56" :height="10" :radius="8"/>
							</div>
						</div>
						<span 
							v-else
							ref="text"
							class="crm-timeline__editable-text_text"
							v-html="value"
						>
						</span>
						<span
							v-if="hasInlineButtons"
							class="crm-timeline__editable-text_text-buttons"
							data-testid="crm-timeline-comment-inline-buttons"
						>
							<button
								v-if="isEditable && isEditButtonVisible"
								type="button"
								@click="startEditing"
								:aria-label="editButtonLabel"
								class="crm-timeline__editable-text_text-edit-icon"
								:class="{ '--ui-hoverable-overlay': isTextEditorMode }"
								data-testid="crm-timeline-comment-inline-edit-btn"
							>
								<span v-if="isTextEditorMode" class="ui-icon-set --edit-l" aria-hidden="true"></span>
								<span v-else class="crm-timeline__editable-text_edit-icon"></span>
							</button>
							<button
								v-if="isCopied && !isTextEditorMode"
								ref="copyTextBtn"
								type="button"
								@click="copyText"
								:aria-label="copyButtonLabel"
								class="crm-timeline__editable-text_text-copy-btn"
								data-testid="crm-timeline-comment-inline-copy-btn"
							>
								<span class="crm-timeline__editable-text_fixed-icon --copy"></span>
							</button>
						</span>
					</div>
					<div
						v-if="isEdit"
						class="crm-timeline__editable-text_actions"
					>
						<div class="crm-timeline__editable-text_action">
							<Button
								v-bind="saveTextButtonProps"
								@click="saveContent"
							/>
						</div>
						<div class="crm-timeline__editable-text_action">
							<Button
								v-bind="cancelEditingButtonProps"
								@click="cancelEditing"
							/>
						</div>
					</div>
				</div>
				<button
					v-if="isLongText && isTextViewVisible"
					@click="toggleIsCollapsed"
					:aria-expanded="isCollapsed ? 'true' : 'false'"
					class="crm-timeline__editable-text_collapse-btn"
				>
					{{ expandButtonText }}
				</button>
			</div>
			<div
				v-if="!isEdit && isFilesBlockDisplayed"
				ref="files"
				class="crm-timeline__comment_files_wrapper"
				:class="{'--long-comment': isLongText}"
				v-html="filesHtmlBlock"
			>
			</div>
		</div>
	`,
});
