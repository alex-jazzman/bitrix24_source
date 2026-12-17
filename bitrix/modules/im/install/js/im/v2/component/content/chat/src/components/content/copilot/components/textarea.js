import { ChatTextarea } from 'im.v2.component.textarea';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { Utils } from 'im.v2.lib.utils';

import { ReasoningButton } from './textarea-toolbar/components/reasoning-button';
import { ToolbarButtons } from './textarea-toolbar/toolbar-buttons';

// the user and the bot, @see \Bitrix\Im\V2\Integration\AI\Dictation\DictationAvailability
const ONE_TO_ONE_USER_COUNT = 2;

// @vue/component
export const CopilotTextarea = {
	name: 'CopilotTextarea',
	components: { ChatTextarea, ToolbarButtons, ReasoningButton },
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		isFileUploadEnabled: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		withDraft: {
			/** @type boolean | { draftDialogId: string } */
			type: [Boolean, Object],
			default: true,
		},
		// pass-through only: this wrapper serves both the messenger and the embeddable widget
		withKeyboardNavigation: {
			type: Boolean,
			default: false,
		},
		deferredDialogPromise: {
			type: Object,
			default: null,
		},
		allowBeforeSendOnUninitedTemp: {
			type: Boolean,
			default: false,
		},
		heightConfig: {
			/** @type {{ storageKey?: string, minHeight?: number }} */
			type: Object,
			default: undefined,
		},
		// the dictation of the agent chat: on wherever the chat one to one with the copilot is open -
		// the messenger, the empty state of a new chat and the embeddable widget
		withDictation: {
			type: Boolean,
			default: false,
		},
	},
	computed: {
		isToolbarButtonsEnabled(): boolean
		{
			return FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available);
		},
		isTempChat(): boolean
		{
			return this.$store.getters['copilot/chats/isTempChat'](this.dialogId);
		},
		hasFileUpload(): boolean
		{
			return this.isFileUploadEnabled;
		},
		hasWithMention(): boolean
		{
			return !this.isTempChat;
		},
		hasChatForRecord(): boolean
		{
			if (this.deferredDialogPromise)
			{
				return true;
			}

			return this.dialogId !== '' && !Utils.dialog.isTempAiAssistantDialogId(this.dialogId);
		},
		hasDictation(): boolean
		{
			if (!this.withDictation || !FeatureManager.isFeatureAvailable(Feature.isCopilotDictationAvailable))
			{
				return false;
			}

			// there has to be a chat to send the record to. The empty state and the widget open on a
			// temp dialogId and hold the promise of the real one, and the record goes to the chat that
			// promise names; where no draft chat was created in advance there is no promise either, and
			// then the dictation is not offered at all
			if (!this.hasChatForRecord)
			{
				return false;
			}

			// a copilot chat holds more than the user and the bot once somebody else is invited, and
			// the dictation belongs to the one-to-one chat alone. The count is read the way the server
			// reads it: a chat whose participants have not arrived yet is left for the server to refuse
			const { userCounter } = this.$store.getters['chats/get'](this.dialogId, true);

			return userCounter <= ONE_TO_ONE_USER_COUNT;
		},
	},
	methods: {
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<ChatTextarea
			:dialogId="dialogId"
			:placeholder="loc('IM_CONTENT_COPILOT_TEXTAREA_PLACEHOLDER')"
			:withMarket="false"
			:withEdit="false"
			:withFileUpload="hasFileUpload"
			:withMention="hasWithMention"
			:withSmileSelector="false"
			:withDictation="hasDictation"
			:disabled="disabled"
			:withDraft="withDraft"
			:withKeyboardNavigation="withKeyboardNavigation"
			:deferredDialogPromise="deferredDialogPromise"
			:allowBeforeSendOnUninitedTemp="allowBeforeSendOnUninitedTemp"
			:heightConfig="heightConfig"
		>
			<template #bottom-panel-buttons="{ isLocked }">
				<ToolbarButtons
					v-if="isToolbarButtonsEnabled"
					:dialogId="dialogId"
					:isLocked="Boolean(isLocked)"
				/>
				<ReasoningButton
					v-else
					:dialogId="dialogId"
				/>
			</template>
		</ChatTextarea>
	`,
};
