/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
this.BX.Mail.Client = this.BX.Mail.Client || {};
(function (exports, main_core, ui_vue3) {
	'use strict';

	function createDialogStackLoader(loadExtensions = (...extensions) => {
		return main_core.Runtime.loadExtension(...extensions);
	}) {
		let stackPromise = null;
		return () => {
			if (!stackPromise) {
				const loading = loadExtensions('ui.vue3.components.button', 'ui.system.typography.vue');
				loading.catch(() => {
					if (stackPromise === loading) {
						stackPromise = null;
					}
				});
				stackPromise = loading;
			}
			return stackPromise;
		};
	}
	const loadDialogStack = createDialogStackLoader();

	function createUploaderStackLoader(loadExtensions = (...extensions) => {
		return main_core.Runtime.loadExtension(...extensions);
	}) {
		let stackPromise = null;
		return () => {
			stackPromise ??= loadExtensions('ui.uploader.core', 'ui.uploader.vue', 'ui.uploader.tile-widget');
			return stackPromise;
		};
	}
	const loadUploaderStack = createUploaderStackLoader();

	const TileWidgetComponent = ui_vue3.defineAsyncComponent({
		loader: () => loadUploaderStack().then(stack => stack.TileWidgetComponent)
	});
	const SenderAvatarEditor = {
		name: 'MailSenderAvatarEditor',
		components: {
			TileWidgetComponent
		},
		props: {
			avatar: {
				type: Object,
				required: true
			},
			labels: {
				type: Object,
				required: true
			},
			disabled: {
				type: Boolean,
				default: false
			},
			beginEditing: {
				type: Function,
				required: true
			},
			uploaderLoader: {
				type: Function,
				default: loadUploaderStack
			},
			dialogLoader: {
				type: Function,
				default: loadDialogStack
			}
		},
		emits: {
			select: selection => Boolean(selection?.id),
			confirm: () => true,
			delete: () => true,
			cancel: () => true,
			retry: () => true,
			'image-error': url => main_core.Type.isStringFilled(url),
			toggle: open => main_core.Type.isBoolean(open)
		},
		data() {
			return {
				isOpen: false,
				opening: false,
				dialogStack: null,
				uploaderState: 'idle',
				uploaderStack: null,
				adapter: null,
				focusTrap: null,
				activeFileId: '',
				pendingOperation: null,
				uploaderGeneration: 0,
				disposed: false,
				widgetOptions: {
					compact: true,
					autoCollapse: false,
					readonly: false,
					hideDropArea: false,
					forceDisableSelection: false,
					enableDropzone: true,
					removeFromServer: true
				}
			};
		},
		computed: {
			canOpen() {
				return !this.disabled && this.avatar.confirmed?.canManage === true && Boolean(this.avatar.confirmed.uploader);
			},
			isBusy() {
				return this.avatar.status === 'saving' || this.avatar.status === 'loading' || this.avatar.status === 'refreshing';
			},
			controlsDisabled() {
				return this.disabled || this.isBusy;
			},
			hasPendingChange() {
				return Boolean(this.avatar.intent || this.pendingOperation);
			},
			hasConfirmableChange() {
				const intent = this.avatar.intent;
				if (intent?.operation === 'delete') {
					return true;
				}
				const selection = this.avatar.selection;
				return intent?.operation === 'replace' && selection?.status === 'complete' && main_core.Type.isStringFilled(selection.uploadToken) && intent.uploadToken === selection.uploadToken;
			},
			statusText() {
				if (this.avatar.status === 'saving' || this.avatar.status === 'refreshing') {
					return this.labels.saving;
				}
				if (this.uploaderState === 'loading' || this.avatar.status === 'loading') {
					return this.labels.loading;
				}
				const operation = this.avatar.intent?.operation ?? this.pendingOperation;
				if (operation === 'delete') {
					return this.labels.deletePending;
				}
				return operation === 'replace' ? this.labels.replacePending : '';
			},
			showsUploadedFile() {
				return Boolean(this.adapter && this.activeFileId);
			},
			showConfirmedImage() {
				return Boolean(this.avatar.confirmed?.url) && !this.showsUploadedFile && this.avatar.intent?.operation !== 'delete';
			},
			showSelectionImage() {
				return Boolean(this.avatar.selection?.previewUrl) && !this.showsUploadedFile;
			},
			showUploaderTile() {
				return Boolean(this.adapter) && !this.showConfirmedImage && !this.showSelectionImage;
			},
			selectLabel() {
				return this.avatar.confirmed?.hasAvatar ? this.labels.replace : this.labels.select;
			}
		},
		watch: {
			isOpen(open) {
				this.$emit('toggle', open);
			},
			showsUploadedFile(shows) {
				this.widgetOptions.hideDropArea = this.controlsDisabled || shows;
			},
			controlsDisabled(disabled) {
				Object.assign(this.widgetOptions, {
					readonly: disabled,
					hideDropArea: disabled || this.showsUploadedFile,
					forceDisableSelection: disabled,
					enableDropzone: !disabled
				});
			},
			'avatar.status': function (status, previousStatus) {
				if (status === 'refreshing') {
					this.pendingOperation = null;
					this.destroyUploader({
						keepServerFiles: true
					});
					void this.focusDialog();
				}
				if (status === 'idle' && previousStatus === 'saving') {
					this.closeEditor();
				}
				if (status === 'editing' && previousStatus === 'refreshing' && this.isOpen) {
					void this.createUploader();
					void this.focusDialog();
				}
			}
		},
		beforeUnmount() {
			this.disposed = true;
			this.destroyFocusTrap();
			this.destroyUploader();
			if (this.isOpen) {
				this.$emit('toggle', false);
			}
		},
		methods: {
			async openEditor() {
				if (!this.canOpen || this.isOpen || this.opening) {
					return;
				}
				if (!this.dialogStack) {
					this.opening = true;
					const stack = await this.dialogLoader().catch(() => null);
					this.opening = false;
					if (!stack || this.disposed) {
						return;
					}
					this.dialogStack = ui_vue3.markRaw(stack);
					if (!this.canOpen || this.isOpen) {
						return;
					}
				}
				if (this.avatar.status === 'idle' && !this.beginEditing()) {
					return;
				}
				this.isOpen = true;
				this.pendingOperation = this.avatar.intent?.operation ?? null;
				await this.$nextTick();
				this.$refs.dialog?.querySelector('button:not(:disabled)')?.focus({
					preventScroll: true
				});
				void this.activateFocusTrap();
				if (!this.avatar.intent) {
					void this.createUploader();
				}
			},
			closeEditor() {
				if (!this.isOpen) {
					return;
				}
				this.isOpen = false;
				this.pendingOperation = null;
				this.destroyUploader();
				this.destroyFocusTrap();
				void this.$nextTick(() => {
					const trigger = this.$refs.trigger;
					if (trigger && !trigger.disabled) {
						trigger.focus({
							preventScroll: true
						});
					}
				});
			},
			async focusDialog() {
				await this.$nextTick();
				if (this.isOpen) {
					this.$refs.dialog?.focus({
						preventScroll: true
					});
				}
			},
			destroyUploader(options = {}) {
				this.uploaderGeneration += 1;
				this.activeFileId = '';
				if (options.keepServerFiles) {
					this.adapter?.setRemoveFilesFromServerWhenDestroy(false);
				}
				this.adapter?.destroy();
				this.adapter = null;
				this.uploaderStack = null;
				this.uploaderState = 'idle';
			},
			async activateFocusTrap() {
				const a11y = await main_core.Runtime.loadExtension('ui.a11y');
				if (this.disposed || !this.isOpen || this.focusTrap) {
					return;
				}
				const dialog = this.$refs.dialog;
				const trigger = this.$refs.trigger;
				if (!dialog || !trigger) {
					return;
				}
				this.focusTrap = ui_vue3.markRaw(new a11y.FocusTrap(dialog, {
					initialFocus: 'first-tabbable',
					restoreFocus: trigger,
					looped: true,
					isolateOutside: false,
					preventScroll: true
				}));
				this.focusTrap.activate();
			},
			destroyFocusTrap() {
				if (!this.focusTrap) {
					return;
				}
				this.focusTrap.deactivate();
				this.focusTrap.destroy();
				this.focusTrap = null;
			},
			async createUploader() {
				if (this.uploaderState !== 'idle' || !this.avatar.confirmed?.uploader) {
					return;
				}
				const generation = this.uploaderGeneration + 1;
				this.uploaderGeneration = generation;
				this.uploaderState = 'loading';
				const stack = await this.uploaderLoader().catch(() => null);
				if (generation !== this.uploaderGeneration) {
					return;
				}
				if (!stack?.Uploader || !stack.UploaderEvent || !stack.VueUploaderAdapter) {
					this.uploaderState = 'failed';
					return;
				}
				if (this.disposed || !this.isOpen || !this.avatar.confirmed?.uploader) {
					this.uploaderState = 'idle';
					return;
				}
				const uploader = this.avatar.confirmed.uploader;
				const instance = new stack.Uploader({
					controller: uploader.controller,
					controllerOptions: {
						...uploader.controllerOptions
					},
					multiple: false,
					allowReplaceSingle: true,
					acceptOnlyImages: true,
					acceptedFileTypes: ['image/jpeg', 'image/png'],
					events: {
						[stack.UploaderEvent.FILE_ADD_START]: event => this.handleFileAdd(event, generation),
						[stack.UploaderEvent.FILE_STATE_CHANGE]: event => this.handleFileChange(event, generation),
						[stack.UploaderEvent.FILE_COMPLETE]: event => this.handleFileChange(event, generation),
						[stack.UploaderEvent.FILE_ERROR]: event => this.handleFileChange(event, generation),
						[stack.UploaderEvent.ERROR]: event => this.handleUploaderError(event, generation)
					}
				});
				this.uploaderStack = ui_vue3.markRaw(stack);
				this.adapter = ui_vue3.markRaw(new stack.VueUploaderAdapter(instance));
				this.uploaderState = 'ready';
				await this.$nextTick();
				if (generation !== this.uploaderGeneration || !this.isOpen) {
					return;
				}
				const browse = this.$refs.selectButton;
				if (browse) {
					instance.assignBrowse(browse);
				}
			},
			handleFileAdd(event, generation) {
				if (generation !== this.uploaderGeneration || !this.isOpen || this.disposed) {
					return;
				}
				this.activeFileId = event.getData().file.getId();
				this.handleFileChange(event, generation);
			},
			handleFileChange(event, generation) {
				if (generation !== this.uploaderGeneration || !this.isOpen || this.disposed) {
					return;
				}
				const file = event.getData().file;
				const stack = this.uploaderStack;
				if (!stack || file.getId() !== this.activeFileId) {
					return;
				}
				const status = file.getStatus();
				const failed = status === stack.FileStatus.LOAD_FAILED || status === stack.FileStatus.UPLOAD_FAILED;
				const token = file.getServerFileId();
				const selection = {
					id: file.getId(),
					status: failed ? 'error' : 'loading',
					previewUrl: file.getPreviewUrl() || '',
					uploadToken: null,
					error: file.getError()?.getMessage() || ''
				};
				if (status === stack.FileStatus.COMPLETE && main_core.Type.isStringFilled(token)) {
					selection.status = 'complete';
					selection.uploadToken = String(token);
				}
				this.pendingOperation = 'replace';
				this.$emit('select', selection);
			},
			handleUploaderError(event, generation) {
				if (generation !== this.uploaderGeneration || !this.isOpen || this.disposed) {
					return;
				}
				this.pendingOperation = 'replace';
				this.$emit('select', {
					id: this.activeFileId || 'uploader-error',
					status: 'error',
					previewUrl: '',
					uploadToken: null,
					error: event.getData().error?.getMessage?.() || this.labels.uploaderError
				});
			},
			handleDelete() {
				if (this.controlsDisabled) {
					return;
				}
				this.pendingOperation = 'delete';
				this.$emit('delete');
			},
			handleConfirm() {
				if (!this.controlsDisabled && this.hasConfirmableChange) {
					this.$emit('confirm');
				}
			},
			handleCancel() {
				if (this.isBusy) {
					return;
				}
				this.$emit('cancel');
				this.closeEditor();
			},
			handleRetry() {
				if (!this.isBusy) {
					this.$emit('retry');
				}
			},
			handleImageError(event) {
				const url = event.target?.src;
				if (url) {
					this.$emit('image-error', url);
				}
			},
			handleDialogKeydown(event) {
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					if (this.isBusy) {
						return;
					}
					this.handleCancel();
				}
			}
		},
		template: `
		<div class="mail-sender-avatar-editor">
			<button
				ref="trigger"
				type="button"
				class="mail-sender-avatar-editor__trigger"
				data-testid="mail-sender-avatar-trigger"
				:aria-label="labels.open"
				aria-haspopup="dialog"
				:aria-expanded="isOpen ? 'true' : 'false'"
				:disabled="disabled"
				@click="openEditor"
			>
				<slot>
					<img
						v-if="avatar.confirmed?.url"
						class="mail-sender-avatar-editor__trigger-image"
						:src="avatar.confirmed.url"
						alt=""
						@error="handleImageError"
					>
				</slot>
			</button>
			<div
				v-if="isOpen && dialogStack"
				ref="dialog"
				class="mail-sender-avatar-editor__dialog"
				data-testid="mail-sender-avatar-dialog"
				role="dialog"
				tabindex="-1"
				:aria-label="labels.title"
				:aria-busy="isBusy ? 'true' : 'false'"
				@keydown="handleDialogKeydown"
			>
				<component :is="dialogStack.TextSm">{{ labels.title }}</component>
				<div
					v-if="statusText"
					class="mail-sender-avatar-editor__status"
					data-testid="mail-sender-avatar-status"
					role="status"
				><component :is="dialogStack.TextXs">{{ statusText }}</component></div>
				<div
					v-if="avatar.error || avatar.selection?.error || uploaderState === 'failed'"
					class="mail-sender-avatar-editor__error"
					data-testid="mail-sender-avatar-error"
					role="alert"
				>{{ avatar.error || avatar.selection?.error || labels.uploaderError }}</div>
				<div
					v-if="showConfirmedImage || showSelectionImage"
					class="mail-sender-avatar-editor__preview-row"
				>
					<img
						v-if="showConfirmedImage"
						class="mail-sender-avatar-editor__confirmed-image"
						data-testid="mail-sender-avatar-confirmed-image"
						:src="avatar.confirmed.url"
						alt=""
						@error="handleImageError"
					>
					<img
						v-if="showSelectionImage"
						class="mail-sender-avatar-editor__selection-image"
						data-testid="mail-sender-avatar-selection-image"
						:src="avatar.selection.previewUrl"
						alt=""
					>
				</div>
				<TileWidgetComponent
					v-if="showUploaderTile"
					:uploaderAdapter="adapter"
					:widgetOptions="widgetOptions"
				/>
				<div class="mail-sender-avatar-editor__links">
					<div ref="selectButton" class="mail-sender-avatar-editor__select-wrapper">
						<component
							:is="dialogStack.Button"
							:dataset="{ testid: 'mail-sender-avatar-select' }"
							:text="selectLabel"
							:style="dialogStack.AirButtonStyle.PLAIN"
							:size="dialogStack.ButtonSize.SMALL"
							:disabled="controlsDisabled || uploaderState !== 'ready'"
						/>
					</div>
					<component
						v-if="avatar.confirmed?.hasAvatar && avatar.intent?.operation !== 'delete'"
						:is="dialogStack.Button"
						:dataset="{ testid: 'mail-sender-avatar-delete' }"
						:text="labels.delete"
						:style="dialogStack.AirButtonStyle.PLAIN"
						:size="dialogStack.ButtonSize.SMALL"
						:disabled="controlsDisabled"
						@click="handleDelete"
					/>
				</div>
				<div class="mail-sender-avatar-editor__actions">
					<component
						v-if="hasConfirmableChange"
						:is="dialogStack.Button"
						:dataset="{ testid: 'mail-sender-avatar-confirm' }"
						:text="labels.confirm"
						:style="dialogStack.AirButtonStyle.FILLED"
						:size="dialogStack.ButtonSize.SMALL"
						:disabled="controlsDisabled"
						@click="handleConfirm"
					/>
					<component
						v-if="avatar.error && avatar.status === 'failed'"
						:is="dialogStack.Button"
						:dataset="{ testid: 'mail-sender-avatar-retry' }"
						:text="labels.retry"
						:style="dialogStack.AirButtonStyle.OUTLINE"
						:size="dialogStack.ButtonSize.SMALL"
						:disabled="isBusy"
						@click="handleRetry"
					/>
					<component
						:is="dialogStack.Button"
						:dataset="{ testid: 'mail-sender-avatar-cancel' }"
						:text="labels.cancel"
						:style="dialogStack.AirButtonStyle.OUTLINE"
						:size="dialogStack.ButtonSize.SMALL"
						:disabled="isBusy"
						@click="handleCancel"
					/>
				</div>
			</div>
		</div>
	`
	};

	exports.SenderAvatarEditor = SenderAvatarEditor;

})(this.BX.Mail.Client.MessageView = this.BX.Mail.Client.MessageView || {}, BX, BX.Vue3);
//# sourceMappingURL=sender-avatar-editor.bundle.js.map
