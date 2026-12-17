import { Outline } from 'ui.icon-set.api.vue';
import { HeadlineMd, TextMd, TextXs } from 'ui.system.typography.vue';
import { Illustration as UiIllustration, IllustrationName } from 'ui.system.illustration.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import 'ui.icon-set.outline';

import { ChatAvatar, AvatarSize, ChatAvatarType } from 'im.v2.component.elements.avatar';
import { ChatTitle, ChatTitleType } from 'im.v2.component.elements.chat-title';

import { getReasonText } from './reasons';

export type FailedRecipient = {
	dialogId: string,
	displayReason: ?string,
	retryable: boolean,
	sending: boolean,
};

const ILLUSTRATION_SIZE = 78;

// The recipient is drawn by the same pair the recent list and the picker use, so a collab keeps its
// colors, extranet and copilot keep their badges, and the own chat keeps the Notes title.
// @vue/component
export const FailedRecipientsList = {
	name: 'ForwardFailedRecipientsList',
	components: { ChatAvatar, ChatTitle, HeadlineMd, TextMd, TextXs, UiButton, UiIllustration },
	props: {
		recipients: {
			type: Array,
			required: true,
		},
	},
	emits: ['retry'],
	computed:
	{
		AvatarSize: () => AvatarSize,
		AirButtonStyle: () => AirButtonStyle,
		ButtonSize: () => ButtonSize,
		IllustrationName: () => IllustrationName,
		Outline: () => Outline,
		illustrationSize: () => ILLUSTRATION_SIZE,
	},
	mounted()
	{
		this.labelRetryButtons();
	},
	updated()
	{
		this.labelRetryButtons();
	},
	methods:
	{
		// UiButton has no label of its own for an icon-only button, so the real node gets one.
		labelRetryButtons()
		{
			const label = this.loc('IM_NOTIFIER_MESSAGE_FORWARD_RETRY');
			this.$refs.list?.querySelectorAll('.bx-im-forward-failed-recipients__action button').forEach((button) => {
				button.setAttribute('aria-label', label);
			});
		},
		isSelfChat(dialogId: string): boolean
		{
			return this.$store.getters['chats/isSelfChat'](dialogId);
		},
		avatarType(dialogId: string): string
		{
			return this.isSelfChat(dialogId) ? ChatAvatarType.selfChat : '';
		},
		titleType(dialogId: string): string
		{
			return this.isSelfChat(dialogId) ? ChatTitleType.selfChat : '';
		},
		reasonText(recipient: FailedRecipient): string
		{
			return recipient.sending
				? this.loc('IM_NOTIFIER_MESSAGE_FORWARD_RETRY_PROGRESS')
				: getReasonText(recipient.displayReason);
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-forward-failed-recipients__header">
			<!-- The picture carries transparent margins of its own: a narrower box with the picture centered
				in it puts the visible plate flush with the left edge of the list below. -->
			<div class="bx-im-forward-failed-recipients__illustration">
				<UiIllustration :name="IllustrationName.WARNING_GENERIC" :size="illustrationSize" />
			</div>
			<HeadlineMd tag="h2" class="bx-im-forward-failed-recipients__title">
				{{ loc('IM_NOTIFIER_MESSAGE_FORWARD_FAILED_TITLE') }}
			</HeadlineMd>
		</div>
		<ul ref="list" class="bx-im-forward-failed-recipients__list" data-testid="im-forward-failed-recipients">
			<li
				v-for="recipient in recipients"
				:key="recipient.dialogId"
				class="bx-im-forward-failed-recipients__row"
			>
				<ChatAvatar
					aria-hidden="true"
					:avatarDialogId="recipient.dialogId"
					:contextDialogId="recipient.dialogId"
					:size="AvatarSize.L"
					:customType="avatarType(recipient.dialogId)"
					:withTooltip="false"
				/>
				<div class="bx-im-forward-failed-recipients__info">
					<!-- The text component declares the text tokens the title takes its style from. -->
					<TextMd accent class="bx-im-forward-failed-recipients__name">
						<ChatTitle
							:dialogId="recipient.dialogId"
							:customType="titleType(recipient.dialogId)"
							:showItsYou="false"
							:withLeftIcon="false"
						/>
					</TextMd>
					<TextXs
						class="bx-im-forward-failed-recipients__reason"
						:class="{ '--sending': recipient.sending }"
					>{{ reasonText(recipient) }}</TextXs>
				</div>
				<!-- The wrapper carries the class and the tooltip: UiButton renders the real button next to its
					own placeholder, so an attribute passed to it would go away with that node. Without a text
					the Air button is the square icon-only one. -->
				<div
					v-if="recipient.retryable"
					:title="loc('IM_NOTIFIER_MESSAGE_FORWARD_RETRY')"
					class="bx-im-forward-failed-recipients__action"
				>
					<UiButton
						:leftIcon="Outline.REFRESH"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN"
						:loading="recipient.sending"
						:dataset="{ testid: 'im-forward-failed-recipient-retry' }"
						@click="$emit('retry', recipient.dialogId)"
					/>
				</div>
			</li>
		</ul>
	`,
};
