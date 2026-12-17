import { Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { FocusNavigator } from 'ui.a11y';
import { type Component, defineAsyncComponent, defineComponent, markRaw, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm, TextXs } from 'ui.system.typography.vue';
import { type UploaderFile } from 'ui.uploader.core';
import { type VueUploaderAdapter } from 'ui.uploader.vue';

import {
	type MailboxAvatarRefreshOutcome,
	type MailboxAvatarSelection,
	type MailboxAvatarSource,
	type MailboxAvatarState,
	type ProviderAvatarSource,
} from '../types';
import { isMailboxAvatarProviderPortraitOutdated } from '../state';
import { loc } from '../utils/loc';
import { loadRadioButton } from '../utils/radio-button';
import { loadUploaderStack, type UploaderStack } from '../utils/uploader-stack';

type FocusRestoreRequest = { mailboxId: number | null; requestId: number };
type UploaderInstance = InstanceType<UploaderStack['Uploader']>;
type LoadState = 'idle' | 'pending' | 'ready' | 'failed';

const REFRESH_NOTICE_PHRASES: Record<MailboxAvatarRefreshOutcome, string> = {
	updated: 'MAIL_CONFIG_FORM_AVATAR_REFRESH_UPDATED',
	unchanged: 'MAIL_CONFIG_FORM_AVATAR_REFRESH_UNCHANGED',
	removed: 'MAIL_CONFIG_FORM_AVATAR_REFRESH_REMOVED',
};

// The widget renders only next to a ready adapter, so its loader answers from the finished stack request.
const TileWidgetComponent = defineAsyncComponent({
	loader: () => loadUploaderStack().then((stack: UploaderStack) => stack.TileWidgetComponent),
});

function createPixelFilter(stack: UploaderStack, uploader: UploaderInstance): InstanceType<UploaderStack['Filter']>
{
	const { Filter, UploaderError } = stack;

	class AvatarPixelFilter extends Filter
	{
		apply(file: UploaderFile): Promise<void>
		{
			if ((file.getWidth() ?? 0) * (file.getHeight() ?? 0) > 4_194_304)
			{
				return Promise.reject(new UploaderError('MAIL_AVATAR_LIMIT_EXCEEDED', loc('MAIL_CONFIG_FORM_AVATAR_LIMIT_ERROR')));
			}

			return Promise.resolve();
		}
	}

	return new AvatarPixelFilter(uploader);
}

// @vue/component
export const MailboxAvatar = defineComponent({
	name: 'MailConfigMailboxAvatar',
	components: { UiButton, TextSm, TextXs, TileWidgetComponent },
	props: {
		avatar: { type: Object as PropType<MailboxAvatarState>, required: true },
		providerSource: {
			type: Object as PropType<ProviderAvatarSource>,
			default: (): ProviderAvatarSource => ({ available: false, title: '', pictureUrl: '', account: '' }),
		},
		// The portal lets the mailbox choose where its image comes from, whether or not a portrait is at hand.
		sourceChoiceAvailable: { type: Boolean, default: false },
		disabled: { type: Boolean, default: false },
		// The stored account picture can be checked against the account right away, outside the save.
		canRefresh: { type: Boolean, default: false },
	},
	emits: ['selection-change', 'source-change', 'delete', 'reset', 'retry', 'image-error', 'refresh'],
	setup()
	{
		return { loc, AirButtonStyle, ButtonSize };
	},
	data()
	{
		return {
			adapter: null as VueUploaderAdapter | null,
			uploaderStack: null as UploaderStack | null,
			editorState: 'idle' as LoadState,
			radioButton: null as Component | null,
			radioButtonState: 'idle' as LoadState,
			activeFileId: '',
			disposed: false,
			focusRestoreRequest: null as FocusRestoreRequest | null,
			refreshFocusMailboxId: null as number | null,
			refreshFocusAfterRead: false,
			browseNode: null as HTMLElement | null,
			failedPortraitUrl: '',
			widgetOptions: {
				compact: true,
				autoCollapse: false,
				readonly: this.disabled,
				hideDropArea: this.disabled,
				forceDisableSelection: this.disabled,
				enableDropzone: !this.disabled,
				removeFromServer: true,
			},
		};
	},
	computed: {
		canEdit(): boolean
		{
			return this.avatar.confirmed?.supported === true && this.avatar.confirmed.canEdit === true;
		},
		hasPendingSelection(): boolean
		{
			return Boolean(this.avatar.selection);
		},
		showSourceSwitch(): boolean
		{
			// A chosen import names the account, not the picture, so a mailbox reread that leaves the
			// portrait unknown for a moment must not hide the choice the save still carries.
			return this.canEdit && (
				this.providerSource.available
				|| this.avatar.intent?.operation === 'provider'
				// A stored account picture can always be detached, even with no portrait to import.
				|| (this.sourceChoiceAvailable && this.storedFromProvider)
			);
		},
		storedFromProvider(): boolean
		{
			return this.avatar.confirmed?.hasAvatar === true && this.avatar.confirmed.source === 'provider';
		},
		providerOptionDisabled(): boolean
		{
			return this.controlsDisabled || !this.providerSource.available;
		},
		showRefreshButton(): boolean
		{
			// A running refresh keeps its button in place, so the answer can bring the focus back to it.
			return this.canRefresh || this.avatar.refreshing;
		},
		showRefreshHint(): boolean
		{
			return this.sourceChoiceAvailable && this.storedFromProvider && !this.avatar.intent;
		},
		showReadError(): boolean
		{
			return Boolean(this.avatar.error) || this.imageUnavailable;
		},
		sourceSwitchShown(): boolean
		{
			return this.showSourceSwitch && Boolean(this.radioButton);
		},
		// The file selection and the source switch come with extensions loaded on demand.
		sourceControlPending(): boolean
		{
			return this.canEdit
				&& (this.editorState === 'pending' || (this.showSourceSwitch && this.radioButtonState === 'pending'));
		},
		providerChosen(): boolean
		{
			// Without the switch the block falls back to the own image, as it does while the import is off.
			return this.showSourceSwitch && this.radioButtonState !== 'failed' && this.avatar.source === 'provider';
		},
		providerPortraitOutdated(): boolean
		{
			return isMailboxAvatarProviderPortraitOutdated(this.avatar);
		},
		providerPortraitUrl(): string
		{
			// After a refresh the stored copy is newer than the portrait the form read, so the copy is shown.
			const url = this.providerSource.available && !this.providerPortraitOutdated
				? this.providerSource.pictureUrl
				: '';

			return url === this.failedPortraitUrl ? '' : url;
		},
		providerOptionTitle(): string
		{
			// A connection without a service name leaves the placeholder empty.
			return loc('MAIL_CONFIG_FORM_AVATAR_SOURCE_PROVIDER', { '#PROVIDER#': this.providerSource.title }).trim();
		},
		refreshHintId(): string
		{
			return `mail-config-form-avatar-refresh-hint-${this.avatar.mailboxId ?? 0}`;
		},
		sourceGroupName(): string
		{
			return `mail-config-form-avatar-source-${this.avatar.mailboxId ?? 0}`;
		},
		showSavedImage(): boolean
		{
			return this.avatar.confirmed?.hasAvatar === true
				&& Boolean(this.avatar.confirmed?.url)
				// Detaching keeps the very image that is already stored, so it stays on screen.
				&& (!this.avatar.intent || this.avatar.intent.operation === 'detach')
				&& !this.avatar.selection
				&& !this.avatar.imageErrorUrl
			;
		},
		showProviderCopy(): boolean
		{
			if (this.showSavedImage && !this.avatar.intent)
			{
				return true;
			}

			// A refreshed copy is the current account photo, so choosing the account again shows it too.
			return this.providerPortraitOutdated
				&& this.avatar.intent?.operation === 'provider'
				&& this.storedFromProvider
				&& Boolean(this.avatar.confirmed?.url)
				&& !this.avatar.selection
				&& !this.avatar.imageErrorUrl
			;
		},
		showProviderEmpty(): boolean
		{
			// Until the account is read again after a refresh, the form does not know whether it has a photo.
			return !this.providerPortraitOutdated;
		},
		imageUnavailable(): boolean
		{
			// A fresh account portrait stands in for the copy that failed, so that failure is not reported.
			const imageFailed = Boolean(this.avatar.imageErrorUrl) && !(this.providerChosen && this.providerPortraitUrl);

			return imageFailed
				|| (this.avatar.confirmed?.hasAvatar === true && !this.avatar.confirmed.url && !this.avatar.intent)
			;
		},
		controlsDisabled(): boolean
		{
			return this.disabled || this.avatar.loading || this.avatar.needsRefresh || Boolean(this.avatar.error)
				// The image must not be edited while the account answer may still move its revision.
				|| this.avatar.refreshing;
		},
		statusMessage(): string
		{
			if (this.avatar.error && !this.avatar.confirmed)
			{
				return '';
			}

			if (this.avatar.loading)
			{
				return loc('MAIL_CONFIG_FORM_AVATAR_LOADING');
			}

			if (this.avatar.refreshing)
			{
				return loc('MAIL_CONFIG_FORM_AVATAR_REFRESH_PROGRESS');
			}

			if (this.avatar.intent?.operation === 'delete')
			{
				return loc('MAIL_CONFIG_FORM_AVATAR_DELETE_PENDING');
			}

			if (this.avatar.intent?.operation === 'detach')
			{
				return loc('MAIL_CONFIG_FORM_AVATAR_SOURCE_DETACH_PENDING');
			}

			if (this.avatar.selection?.status === 'loading')
			{
				return loc('MAIL_CONFIG_FORM_AVATAR_UPLOADING');
			}

			if (this.avatar.intent)
			{
				return loc('MAIL_CONFIG_FORM_AVATAR_UNSAVED');
			}

			if (this.avatar.refreshNotice)
			{
				return loc(REFRESH_NOTICE_PHRASES[this.avatar.refreshNotice]);
			}

			return loc(this.avatar.confirmed?.hasAvatar
				? 'MAIL_CONFIG_FORM_AVATAR_SAVED'
				: 'MAIL_CONFIG_FORM_AVATAR_EMPTY');
		},
	},
	watch: {
		disabled(disabled: boolean): void
		{
			if (disabled)
			{
				this.cancelFocusRestore();
				this.cancelRefreshFocus();
			}
		},
		'avatar.mailboxId': function(): void {
			this.cancelFocusRestore();
			this.cancelRefreshFocus();
		},
		'avatar.refreshing': function(refreshing: boolean): void {
			if (!refreshing)
			{
				// A refused refresh rereads the image at once, and the focus waits for that read to end.
				this.refreshFocusAfterRead = this.avatar.loading;
				void this.$nextTick(this.restoreRefreshFocus);
			}
		},
		'avatar.requestId': function(requestId: number): void {
			if (this.focusRestoreRequest?.requestId !== requestId)
			{
				this.cancelFocusRestore();
			}
		},
		'avatar.loading': function(loading: boolean): void {
			if (!loading)
			{
				this.refreshFocusAfterRead = false;
				void this.$nextTick(() => {
					this.restoreFocus();
					this.restoreRefreshFocus();
				});
			}
		},
		sourceControlPending(pending: boolean): void
		{
			if (!pending)
			{
				void this.$nextTick(this.restoreRefreshFocus);
			}
		},
		controlsDisabled: {
			immediate: true,
			handler(disabled: boolean): void
			{
				Object.assign(this.widgetOptions, {
					readonly: disabled,
					hideDropArea: disabled || this.hasPendingSelection,
					forceDisableSelection: disabled,
					enableDropzone: !disabled,
				});
			},
		},
		hasPendingSelection(pending: boolean): void
		{
			this.widgetOptions.hideDropArea = this.controlsDisabled || pending;
		},
		'providerSource.pictureUrl': function(): void {
			this.failedPortraitUrl = '';
		},
		'avatar.resetKey': function(): void {
			if (!this.avatar.selection)
			{
				this.clearSelection();
			}
		},
		showSourceSwitch: {
			immediate: true,
			handler(shown: boolean): void
			{
				if (shown)
				{
					void this.loadSourceSwitch();
				}
			},
		},
		canEdit: {
			immediate: true,
			handler(canEdit: boolean): void
			{
				if (canEdit && !this.adapter)
				{
					void this.createUploader();
				}
			},
		},
	},
	mounted(): void
	{
		this.bindBrowseButton();
		this.describeRefreshButton();
	},
	updated(): void
	{
		this.bindBrowseButton();
		this.describeRefreshButton();
	},
	beforeUnmount(): void
	{
		this.disposed = true;
		this.cancelFocusRestore();
	},
	unmounted(): void
	{
		this.clearSelection();
		this.unbindBrowseButton();
		this.adapter?.destroy();
		this.adapter = null;
	},
	methods: {
		holdFocus(): void
		{
			this.cancelFocusRestore();
			const root = this.$refs.avatar as HTMLElement | undefined;
			if (root?.contains(FocusNavigator.getActiveElement(root)))
			{
				FocusNavigator.focusContainer(root, { preventScroll: true });
				this.focusRestoreRequest = { mailboxId: this.avatar.mailboxId, requestId: this.avatar.requestId };
			}
		},
		cancelFocusRestore(): void
		{
			this.focusRestoreRequest = null;
		},
		cancelRefreshFocus(): void
		{
			this.refreshFocusMailboxId = null;
			this.refreshFocusAfterRead = false;
		},
		onRootFocusOut(event: FocusEvent): void
		{
			if (event.target === event.currentTarget)
			{
				this.cancelFocusRestore();
				this.cancelRefreshFocus();
			}
		},
		handleRefresh(): void
		{
			if (this.disabled || !this.canRefresh || this.avatar.refreshing)
			{
				return;
			}

			// The button is disabled while the account is asked, so the named block holds the focus meanwhile.
			const root = this.$refs.avatar as HTMLElement | undefined;
			if (root?.contains(FocusNavigator.getActiveElement(root)))
			{
				FocusNavigator.focusContainer(root, { preventScroll: true });
				this.refreshFocusMailboxId = this.avatar.mailboxId;
			}
			this.$emit('refresh');
		},
		restoreRefreshFocus(): void
		{
			const mailboxId = this.refreshFocusMailboxId;
			const root = this.$refs.avatar as HTMLElement | undefined;
			if (mailboxId === null || this.avatar.refreshing || this.refreshFocusAfterRead)
			{
				return;
			}

			// The answer may come before the controls that choose a new image, and the named block holds
			// the focus until they render; leaving the block cancels the wait.
			if (this.avatar.refreshNotice === 'removed' && this.sourceControlPending)
			{
				return;
			}

			this.cancelRefreshFocus();
			if (this.disposed || this.disabled || mailboxId !== this.avatar.mailboxId || !root?.isConnected
				|| FocusNavigator.getActiveElement(root) !== root)
			{
				return;
			}

			const target = this.avatar.refreshNotice === 'removed'
				? this.findSourceControl()
				: (this.$refs.refreshButton as HTMLElement | undefined)?.querySelector('button');
			if (target && !(target as HTMLButtonElement).disabled)
			{
				target.focus({ preventScroll: true });

				return;
			}

			const actions = this.$refs.actions as HTMLElement | undefined;
			FocusNavigator.focusFirst(actions?.querySelector('button') ? actions : root, { preventScroll: true });
		},
		// UiButton passes no aria attributes, so the weekly hint is tied to the button it renders.
		describeRefreshButton(): void
		{
			const button = (this.$refs.refreshButton as HTMLElement | undefined)?.querySelector('button');
			if (!button)
			{
				return;
			}

			if (this.$refs.refreshHint)
			{
				button.setAttribute('aria-describedby', this.refreshHintId);
			}
			else
			{
				button.removeAttribute('aria-describedby');
			}
		},
		// With the image gone the user is taken to where a new one is chosen.
		findSourceControl(): HTMLElement | null
		{
			const root = this.$refs.avatar as HTMLElement | undefined;

			return root?.querySelector<HTMLElement>('[data-testid="mail-avatar-source"] input:checked:not(:disabled)')
				?? (this.$refs.selectButton as HTMLElement | undefined)?.querySelector<HTMLElement>('button')
				?? null;
		},
		isFocusRestoreCurrent(request: FocusRestoreRequest): boolean
		{
			return !this.disposed && !this.disabled
				&& request.mailboxId === this.avatar.mailboxId && request.requestId === this.avatar.requestId;
		},
		restoreFocus(): void
		{
			const request = this.focusRestoreRequest;
			if (!request || this.avatar.loading)
			{
				return;
			}

			this.cancelFocusRestore();
			const root = this.$refs.avatar as HTMLElement | undefined;
			if (this.isFocusRestoreCurrent(request) && root?.isConnected && FocusNavigator.getActiveElement(root) === root)
			{
				// The row of avatar actions keeps the user on the control they were using, while the first
				// focusable of the whole block is the file selection that no action of theirs asked for.
				const actions = this.$refs.actions as HTMLElement | undefined;
				const scope = actions?.querySelector('button') ? actions : root;
				FocusNavigator.focusFirst(scope, { preventScroll: true });
			}
		},
		async createUploader(): Promise<void>
		{
			if (this.editorState !== 'idle' || !this.avatar.mailboxId)
			{
				return;
			}

			this.editorState = 'pending';

			const stack = await loadUploaderStack().catch((): null => null);
			if (!stack)
			{
				// The editor never appears, and the rest of the form keeps saving without it.
				this.editorState = 'failed';

				return;
			}

			if (this.disposed || !this.canEdit || !this.avatar.mailboxId)
			{
				this.editorState = 'idle';

				return;
			}

			const uploader = new stack.Uploader({
				controller: 'mail.fileUploader.mailboxAvatarUploaderController',
				controllerOptions: { mailboxId: this.avatar.mailboxId },
				multiple: false,
				allowReplaceSingle: true,
				acceptedFileTypes: ['image/jpeg', 'image/png'],
				acceptOnlyImages: true,
				maxFileSize: 5 * 1024 * 1024,
				imageMaxFileSize: 5 * 1024 * 1024,
				imageMaxWidth: 4096,
				imageMaxHeight: 4096,
				imagePreviewWidth: 300,
				imagePreviewHeight: 300,
				imagePreviewUpscale: false,
				events: {
					[stack.UploaderEvent.BEFORE_FILES_ADD]: this.handleBeforeFilesAdd,
					[stack.UploaderEvent.FILE_ADD_START]: this.handleFileAdd,
					[stack.UploaderEvent.FILE_STATE_CHANGE]: this.handleFileChange,
					[stack.UploaderEvent.FILE_COMPLETE]: this.handleFileChange,
					[stack.UploaderEvent.FILE_ERROR]: this.handleFileChange,
					[stack.UploaderEvent.FILE_REMOVE]: this.handleFileRemove,
					[stack.UploaderEvent.BEFORE_BROWSE]: this.handleBeforeBrowse,
					[stack.UploaderEvent.ERROR]: this.handleUploaderError,
				},
			});
			uploader.addFilter(stack.FilterType.VALIDATION, createPixelFilter(stack, uploader));
			this.uploaderStack = markRaw(stack);
			this.adapter = markRaw(new stack.VueUploaderAdapter(uploader));
			this.editorState = 'ready';
		},
		async loadSourceSwitch(): Promise<void>
		{
			if (this.radioButtonState !== 'idle')
			{
				return;
			}

			this.radioButtonState = 'pending';
			const component = await loadRadioButton().catch((): null => null);
			if (this.disposed)
			{
				return;
			}

			if (component)
			{
				this.radioButton = markRaw(component);
			}
			this.radioButtonState = component ? 'ready' : 'failed';
		},
		bindBrowseButton(): void
		{
			const node = this.$refs.selectButton as HTMLElement | undefined;
			if (!node || !this.adapter || this.browseNode === node)
			{
				return;
			}

			this.unbindBrowseButton();
			this.adapter.getUploader().assignBrowse(node);
			this.browseNode = markRaw(node);
		},
		unbindBrowseButton(): void
		{
			if (this.browseNode)
			{
				this.adapter?.getUploader().unassignBrowse(this.browseNode);
				this.browseNode = null;
			}
		},
		// The browse node is a wrapper, so a click on its padding would open the dialog past the disabled button.
		handleBeforeBrowse(event: BaseEvent): void
		{
			if (this.controlsDisabled || !this.canEdit || this.disposed)
			{
				event.preventDefault();
			}
		},
		onPreviewError(event: Event): void
		{
			const url = (event.target as HTMLImageElement | null)?.src ?? '';
			if (!this.disposed && url)
			{
				this.$emit('image-error', url);
			}
		},
		sourceOptionId(source: MailboxAvatarSource): string
		{
			return `${this.sourceGroupName}-${source}`;
		},
		chooseSource(source: MailboxAvatarSource): void
		{
			if (source === 'provider' && !this.providerSource.available)
			{
				return;
			}

			if (!this.controlsDisabled && this.avatar.source !== source)
			{
				this.$emit('source-change', source);
			}
		},
		onProviderPortraitError(event: Event): void
		{
			if (!this.disposed)
			{
				this.failedPortraitUrl = (event.target as HTMLImageElement | null)?.getAttribute('src') ?? '';
			}
		},
		handleBeforeFilesAdd(event: BaseEvent): void
		{
			if (this.controlsDisabled || !this.canEdit || this.disposed)
			{
				event.preventDefault();
			}
		},
		handleFileAdd(event: BaseEvent): void
		{
			this.activeFileId = event.getData().file.getId();
			this.handleFileChange(event);
		},
		handleFileChange(event: BaseEvent): void
		{
			const stack = this.uploaderStack;
			const file: UploaderFile = event.getData().file;
			if (this.disposed || !stack || file.getId() !== this.activeFileId)
			{
				return;
			}

			const status = file.getStatus();
			const failed = status === stack.FileStatus.LOAD_FAILED || status === stack.FileStatus.UPLOAD_FAILED;
			const token = file.getServerFileId();
			const selection: MailboxAvatarSelection = {
				id: file.getId(),
				status: failed ? 'error' : 'loading',
				previewUrl: failed ? '' : file.getPreviewUrl() || '',
				uploadToken: null,
				error: file.getError()?.getMessage() || '',
			};
			if (status === stack.FileStatus.COMPLETE && Type.isStringFilled(token))
			{
				selection.status = 'complete';
				selection.uploadToken = String(token);
			}

			this.$emit('selection-change', selection);
		},
		handleFileRemove(event: BaseEvent): void
		{
			const file: UploaderFile = event.getData().file;
			// The uploader keeps the object URL of a removed local preview alive until the document dies.
			file.revokeClientPreviewUrl();

			if (!this.disposed && file.getId() === this.activeFileId)
			{
				this.activeFileId = '';
				this.$emit('reset');
			}
		},
		handleUploaderError(event: BaseEvent): void
		{
			if (!this.disposed)
			{
				this.$emit('selection-change', {
					id: this.activeFileId,
					status: 'error',
					previewUrl: '',
					uploadToken: null,
					error: event.getData().error.getMessage(),
				});
			}
		},
		clearSelection(): void
		{
			this.activeFileId = '';
			if (!this.adapter)
			{
				return;
			}

			const uploader = this.adapter.getUploader();
			// A pending or lost Save response may still be preparing this file on the server.
			uploader.getFiles().forEach((file: UploaderFile): void => {
				uploader.removeFile(file, { removeFromServer: file.getId() !== this.avatar.preservedUploadId });
			});
		},
		handleReset(): void
		{
			if (!this.disabled)
			{
				this.holdFocus();
				this.clearSelection();
				this.$emit('reset');
				void this.$nextTick(this.restoreFocus);
			}
		},
		handleDelete(): void
		{
			if (!this.controlsDisabled)
			{
				this.holdFocus();
				this.clearSelection();
				this.$emit('delete');
				void this.$nextTick(this.restoreFocus);
			}
		},
		handleRetry(): void
		{
			if (this.disabled || this.avatar.loading)
			{
				return;
			}

			this.holdFocus();
			this.$emit('retry');
			if (this.focusRestoreRequest)
			{
				this.focusRestoreRequest.requestId = this.avatar.requestId;
			}
			void this.$nextTick(this.restoreFocus);
		},
	},
	template: `
		<div
			v-if="avatar.loading || avatar.error || canEdit"
			ref="avatar"
			class="mail-config-form__mailbox-avatar"
			role="group"
			:aria-label="loc('MAIL_CONFIG_FORM_AVATAR_TITLE')"
			data-testid="mail-avatar"
			@focusout="onRootFocusOut"
		>
			<TextSm>{{ loc('MAIL_CONFIG_FORM_AVATAR_TITLE') }}</TextSm>
			<div v-if="statusMessage" role="status" aria-live="polite" data-testid="mail-avatar-status">
				<TextXs>{{ statusMessage }}</TextXs>
			</div>
			<div v-if="showReadError || avatar.refreshError" role="alert" data-testid="mail-avatar-error">
				<TextXs v-if="avatar.refreshError" className="mail-config-form__mailbox-avatar-error">
					{{ avatar.refreshError }}
				</TextXs>
				<template v-if="showReadError">
					<TextXs className="mail-config-form__mailbox-avatar-error">
						{{ avatar.error || loc('MAIL_CONFIG_FORM_AVATAR_IMAGE_ERROR') }}
					</TextXs>
					<UiButton
						:dataset="{ testid: 'mail-avatar-retry' }"
						:text="loc('MAIL_CONFIG_FORM_AVATAR_RETRY')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.SMALL"
						:disabled="disabled || avatar.loading"
						@click="handleRetry"
					/>
				</template>
			</div>
			<template v-if="canEdit">
				<div
					v-if="sourceSwitchShown"
					class="mail-config-form__mailbox-avatar-source"
					role="radiogroup"
					:aria-label="loc('MAIL_CONFIG_FORM_AVATAR_TITLE')"
					data-testid="mail-avatar-source"
				>
					<div class="mail-config-form__mailbox-avatar-source-option">
						<component
							:is="radioButton"
							:id="sourceOptionId('manual')"
							:group="sourceGroupName"
							:modelValue="avatar.source === 'manual'"
							:disabled="controlsDisabled"
							data-testid="mail-avatar-source-manual"
							@update:modelValue="chooseSource('manual')"
						/>
						<label :for="sourceOptionId('manual')" class="mail-config-form__mailbox-avatar-source-label">
							<TextSm>{{ loc('MAIL_CONFIG_FORM_AVATAR_SOURCE_MANUAL') }}</TextSm>
						</label>
					</div>
					<div class="mail-config-form__mailbox-avatar-source-option">
						<component
							:is="radioButton"
							:id="sourceOptionId('provider')"
							:group="sourceGroupName"
							:modelValue="avatar.source === 'provider'"
							:disabled="providerOptionDisabled"
							data-testid="mail-avatar-source-provider"
							@update:modelValue="chooseSource('provider')"
						/>
						<label :for="sourceOptionId('provider')" class="mail-config-form__mailbox-avatar-source-label">
							<TextSm>{{ providerOptionTitle }}</TextSm>
						</label>
					</div>
				</div>
				<template v-if="providerChosen">
					<img
						v-if="providerPortraitUrl"
						:key="providerPortraitUrl"
						class="mail-config-form__mailbox-avatar-image"
						:src="providerPortraitUrl"
						alt=""
						data-testid="mail-avatar-provider-image"
						@error="onProviderPortraitError"
					>
					<img
						v-else-if="showProviderCopy"
						:key="avatar.confirmed.url"
						class="mail-config-form__mailbox-avatar-image"
						:src="avatar.confirmed.url"
						alt=""
						data-testid="mail-avatar-image"
						@error="onPreviewError"
					>
					<TextXs v-else-if="showProviderEmpty" className="mail-config-form__mailbox-avatar-hint">
						{{ loc('MAIL_CONFIG_FORM_AVATAR_SOURCE_PROVIDER_EMPTY') }}
					</TextXs>
					<TextXs className="mail-config-form__mailbox-avatar-hint">
						{{ loc('MAIL_CONFIG_FORM_AVATAR_SOURCE_PROVIDER_HINT') }}
					</TextXs>
					<div
						v-if="showRefreshHint"
						:id="refreshHintId"
						ref="refreshHint"
						data-testid="mail-avatar-refresh-hint"
					>
						<TextXs className="mail-config-form__mailbox-avatar-hint">
							{{ loc('MAIL_CONFIG_FORM_AVATAR_REFRESH_HINT') }}
						</TextXs>
					</div>
				</template>
				<div v-else-if="editorState === 'failed'" role="alert" data-testid="mail-avatar-editor-error">
					<TextXs className="mail-config-form__mailbox-avatar-error">
						{{ loc('MAIL_CONFIG_FORM_ERROR_AJAX') }}
					</TextXs>
				</div>
				<template v-else-if="adapter">
					<img
						v-if="showSavedImage"
						:key="avatar.confirmed.url"
						class="mail-config-form__mailbox-avatar-image"
						:src="avatar.confirmed.url"
						alt=""
						data-testid="mail-avatar-image"
						@error="onPreviewError"
					>
					<div
						v-if="showSavedImage && showRefreshHint"
						:id="refreshHintId"
						ref="refreshHint"
						data-testid="mail-avatar-refresh-hint"
					>
						<TextXs className="mail-config-form__mailbox-avatar-hint">
							{{ loc('MAIL_CONFIG_FORM_AVATAR_REFRESH_HINT') }}
						</TextXs>
					</div>
					<template v-if="!showSavedImage">
						<TextXs className="mail-config-form__mailbox-avatar-hint">
							{{ loc('MAIL_CONFIG_FORM_AVATAR_HINT') }}
						</TextXs>
						<TileWidgetComponent :uploaderAdapter="adapter" :widgetOptions="widgetOptions"/>
					</template>
					<div ref="selectButton" class="mail-config-form__mailbox-avatar-select">
						<UiButton
							:dataset="{ testid: 'mail-avatar-select' }"
							:text="loc('MAIL_CONFIG_FORM_AVATAR_SELECT')"
							:style="AirButtonStyle.PLAIN"
							:size="ButtonSize.SMALL"
							:disabled="controlsDisabled"
						/>
					</div>
				</template>
				<div v-if="avatar.selection?.error" role="alert" data-testid="mail-avatar-selection-error">
					<TextXs className="mail-config-form__mailbox-avatar-error">{{ avatar.selection.error }}</TextXs>
				</div>
				<div
					ref="actions"
					class="mail-config-form__mailbox-avatar-actions"
					data-testid="mail-avatar-actions"
				>
					<span v-if="showRefreshButton" ref="refreshButton">
						<UiButton
							:dataset="{ testid: 'mail-avatar-refresh' }"
							:text="loc('MAIL_CONFIG_FORM_AVATAR_REFRESH')"
							:style="AirButtonStyle.PLAIN"
							:size="ButtonSize.SMALL"
							:disabled="disabled || avatar.refreshing"
							:loading="avatar.refreshing"
							@click="handleRefresh"
						/>
					</span>
					<UiButton
						v-if="avatar.confirmed.hasAvatar && avatar.intent?.operation !== 'delete'"
						:dataset="{ testid: 'mail-avatar-delete' }"
						:text="loc('MAIL_CONFIG_FORM_AVATAR_DELETE')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.SMALL"
						:disabled="controlsDisabled"
						@click="handleDelete"
					/>
					<UiButton
						v-if="avatar.intent"
						:dataset="{ testid: 'mail-avatar-reset' }"
						:text="loc('MAIL_CONFIG_FORM_AVATAR_RESET')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.SMALL"
						:disabled="disabled"
						@click="handleReset"
					/>
				</div>
			</template>
		</div>
	`,
});
