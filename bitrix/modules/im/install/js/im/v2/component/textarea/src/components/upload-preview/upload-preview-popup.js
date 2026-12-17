import { Event } from 'main.core';
import { type Popup } from 'main.popup';
import { FocusTrap } from 'ui.a11y';
import { type UploaderFile } from 'ui.uploader.core';
import { mapState } from 'ui.vue3.vuex';

import { Spinner } from 'im.v2.component.elements.loader';
import { MessengerAirPopup } from 'im.v2.component.elements.air-popup';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelFile } from 'im.v2.model';
import { UploadingService } from 'im.v2.provider.service.uploading';

import { UploadPreviewContent } from './upload-preview-content';

import '../../css/upload-preview/upload-preview-popup.css';

const POPUP_ID = 'im-chat-upload-preview-popup';
const POPUP_WIDTH = 400;

// @vue/component
export const UploadPreviewPopup = {
	name: 'UploadPreviewPopup',
	components: { MessengerAirPopup, UploadPreviewContent, Spinner },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		sessionId: {
			type: String,
			required: true,
		},
		textareaValue: {
			type: String,
			required: false,
			default: '',
		},
		// Where the focus trap puts focus when it lets go: the composer owns the answer.
		restoreFocusTarget: {
			type: Function,
			default: null,
		},
		draftKey: {
			type: String,
			required: true,
		},
		mentionReplacementMap: {
			/** @type MentionReplacementMap | null */
			type: Object,
			default: null,
		},
		withCopilot: {
			type: Boolean,
			default: true,
		},
		withSmileSelector: {
			type: Boolean,
			default: true,
		},
		// the message whose attachments are being edited; without it the batch is a new message
		editedMessageId: {
			type: [Number, null],
			default: null,
		},
		// the save of the composition is under way: the batch has been taken and cannot be changed
		isSaving: {
			type: Boolean,
			default: false,
		},
		// a file leaving the batch takes the copy it got in the chat folder with it - unless the composition
		// of this batch has reached the server already, and the message may be carrying that copy now
		canRemoveFilesFromServer: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['close', 'sendFiles', 'saveFiles'],
	data()
	{
		return {
			isContentReady: false,
			batchFilesCount: null,
			// a shared DOM id would collide the teleport targets of two mounted textareas
			popupId: `${POPUP_ID}-${Utils.text.getUuidV4()}`,
			isEmotePanelOpen: false,
		};
	},
	computed:
	{
		POPUP_ID: () => POPUP_ID,
		POPUP_WIDTH: () => POPUP_WIDTH,
		// the session keeps its files outside Vue reactivity, so the store keys are what makes the batch
		// reactive: a file joining it adds a key here
		...mapState({
			storeFileIds: (state) => Object.keys(state.files.collection),
		}),
		files(): Array<ImModelFile>
		{
			const knownFileIds: Set<string> = new Set(this.storeFileIds);

			return this.getUploadingService().getPreviewSessionFiles(this.sessionId)
				.filter((file: UploaderFile) => knownFileIds.has(file.getId()))
				.map((file: UploaderFile) => this.$store.getters['files/get'](file.getId()));
		},
		isEditMode(): boolean
		{
			return this.editedMessageId !== null;
		},
		// the count belongs to the send alone: an edit names the message it changes, and the composition
		// of that message is what the window itself shows
		title(): string
		{
			if (this.isEditMode)
			{
				return this.$Bitrix.Loc.getMessage('IM_TEXTAREA_UPLOAD_PREVIEW_POPUP_EDIT_TITLE');
			}

			return this.$Bitrix.Loc.getMessage(
				'IM_TEXTAREA_UPLOAD_PREVIEW_POPUP_COMPUTED_TITLE',
				{ '#COUNT#': this.titleFilesCount },
			);
		},
		// the batch is composed in the content: the session alone knows only what has just been added
		titleFilesCount(): number
		{
			return this.batchFilesCount ?? this.files.length;
		},
		// only the files of the session are waited for: a preview the server never sent would keep the spinner
		// forever, as isContentReady latches on the first true and is never taken back
		isReady(): boolean
		{
			return this.files.every((file: ImModelFile) => {
				return file.image !== null;
			});
		},
	},
	watch:
	{
		isReady(isReady: boolean)
		{
			if (isReady)
			{
				this.isContentReady = true;
			}
		},
		// the emoji panel is a layer nested in the window: while it is open, a click on the overlay is left
		// to the auto hide of the panel and must not take the window down with it
		isEmotePanelOpen(isOpen: boolean)
		{
			this.$refs.airPopup?.getPopup()?.setAutoHide(!isOpen);
		},
	},
	created()
	{
		// once shown, the content stays: a file joining later must not swap it back to the spinner and
		// lose the caption being edited
		this.isContentReady = this.isReady;
		// a class with private fields: Vue's reactive proxy would break them
		this.focusTrap = null;
		this.windowContainer = null;
		this.windowSizeObserver = null;
	},
	mounted()
	{
		// the wrapper owns the markup of the popup and builds it while being created, so its getPopup
		// already has the popup to hand over here
		const popup = this.$refs.airPopup?.getPopup?.();
		if (!popup)
		{
			return;
		}

		this.markAsModalDialog(popup.getPopupContainer());
		this.holdFocusInside(popup);
		this.bindEmotePanelListeners(popup.getPopupContainer());
	},
	beforeUnmount()
	{
		this.destroyFocusTrap();
		this.unbindEmotePanelListeners();
	},
	methods:
	{
		onSendFiles(event)
		{
			this.$emit('sendFiles', event);
			this.onClose();
		},
		// every way out of the dialog comes through here, and the trap has to let go while the popup is
		// still in the document: the wrapper destroys it right after the close, and the trap drops the
		// isolation of the page by walking the ancestors of the container - a detached one has none
		onClose()
		{
			this.destroyFocusTrap();
			this.$emit('close');
		},
		markAsModalDialog(container: HTMLElement)
		{
			// main.popup already gives its containers the dialog role and marks an overlay popup modal: this
			// states both on the container of this dialog instead of leaning on those defaults
			container.setAttribute('role', 'dialog');
			container.setAttribute('aria-modal', 'true');
		},
		// main.popup builds a focus trap of its own once the accessibility setting is on. Two traps over one
		// container fight over the isolation: the second leaves inert where the first put it, and its
		// restore then finds its own target inert and gives up. So an existing trap is handed the target.
		holdFocusInside(popup: Popup)
		{
			const popupFocusTrap = popup.getFocusTrap();
			if (popupFocusTrap)
			{
				popupFocusTrap.setRestoreFocus(this.restoreFocusTarget);

				return;
			}

			this.focusTrap = new FocusTrap(popup.getPopupContainer(), {
				// real modality: everything outside goes under inert
				isolateOutside: true,
				looped: true,
				restoreFocus: this.restoreFocusTarget,
				// the content puts the caret in the caption field itself, and it mounts only once the files
				// are ready
				initialFocus: false,
			});
			this.focusTrap.activate();
		},
		// Files dragged in from the OS bring no click for the auto hide of the emoji panel to catch. The size
		// observer of the wrapper is created earlier, so the panel is placed against the window already moved.
		bindEmotePanelListeners(container: HTMLElement)
		{
			this.windowContainer = container;
			Event.bind(container, 'dragenter', this.onWindowDragEnter, { capture: true });
			Event.bind(container, 'click', this.onWindowClickCapture, { capture: true });

			this.windowSizeObserver = new ResizeObserver(this.onWindowResize);
			this.windowSizeObserver.observe(container);
		},
		unbindEmotePanelListeners()
		{
			Event.unbind(this.windowContainer, 'dragenter', this.onWindowDragEnter, { capture: true });
			Event.unbind(this.windowContainer, 'click', this.onWindowClickCapture, { capture: true });
			this.windowContainer = null;

			this.windowSizeObserver?.disconnect();
			this.windowSizeObserver = null;
		},
		onWindowDragEnter()
		{
			this.$refs.content?.closeEmotePanel();
		},
		// the close button of the dialog closes the window right away, so with the panel open its click is
		// caught on the way down and closes the panel instead
		onWindowClickCapture(event: MouseEvent)
		{
			if (!this.isEmotePanelOpen)
			{
				return;
			}

			const closeButton = this.$refs.airPopup?.getCloseButtonNode();
			if (!closeButton?.contains(event.target))
			{
				return;
			}

			event.stopImmediatePropagation();
			event.preventDefault();
			this.$refs.content?.closeEmotePanel();
		},
		onWindowResize()
		{
			this.$refs.content?.adjustEmotePanelPosition();
		},
		destroyFocusTrap()
		{
			this.focusTrap?.destroy();
			this.focusTrap = null;
		},
		getUploadingService(): UploadingService
		{
			return UploadingService.getInstance();
		},
	},
	template: `
		<MessengerAirPopup
			ref="airPopup"
			:id="popupId"
			:testId="POPUP_ID"
			:title="title"
			:width="POPUP_WIDTH"
			className="bx-im-upload-preview__scope"
			hasOverlay
			:hasHorizontalPadding="false"
			:hasVerticalPadding="false"
			:closeByEsc="true"
			@close="onClose"
		>
			<UploadPreviewContent
				v-if="isContentReady"
				ref="content"
				:dialogId="dialogId"
				:sessionId="sessionId"
				:textareaValue="textareaValue"
				:draftKey="draftKey"
				:mentionReplacementMap="mentionReplacementMap"
				:withCopilot="withCopilot"
				:withSmileSelector="withSmileSelector"
				:editedMessageId="editedMessageId"
				:isSaving="isSaving"
				:canRemoveFilesFromServer="canRemoveFilesFromServer"
				@update:filesCount="batchFilesCount = $event"
				@emotePanelToggle="isEmotePanelOpen = $event"
				@close="onClose"
				@sendFiles="onSendFiles"
				@saveFiles="$emit('saveFiles', $event)"
			/>
			<div v-else class="bx-im-upload-preview-popup-preparing" data-testid="im-upload-preview-preparing">
				<Spinner></Spinner>
			</div>
		</MessengerAirPopup>
	`,
};
