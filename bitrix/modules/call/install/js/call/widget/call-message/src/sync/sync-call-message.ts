import { Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { defineComponent, type PropType } from 'ui.vue3';

import { BaseMessage } from 'im.v2.component.message.base';
import { MessageHeader } from 'im.v2.component.message.elements';
import { ChatType } from 'im.v2.const';
import { DateCode, DateFormatter } from 'im.v2.lib.date-formatter';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';

import { CallMessageBody } from '../call-message-body';
import { SyncCallEntry, SyncEmbedEvent, type SyncCallAction, type SyncCallParams } from './sync-call-entry';

type SyncComponentParams = SyncCallParams & {
	messageText: string,
};

// The colours of the plate of `call` for the words of Sync (spec 2026-10-30, section 1).
const ICON_MODIFIERS: Record<string, string> = {
	START: 'bx-call-message__icon--secondary',
	FINISH: 'bx-call-message__icon--primary',
	MISSED: 'bx-call-message__icon--danger',
	DECLINED: 'bx-call-message__icon--danger',
};

/**
 * A message of a call of Sync in the feed (spec 2026-10-30, section 2): the plate of a call of this module, and a
 * click on the start enters the call of Sync ({@see SyncCallEntry}). It knows nothing of the calls of this module.
 */
// @vue/component
export const SyncCallMessage = defineComponent({
	name: 'SyncCallMessage',
	components: { BaseMessage, MessageHeader, CallMessageBody },
	props: {
		item: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
		withTitle: {
			type: Boolean,
			default: true,
		},
	},
	data(): { hasSession: boolean }
	{
		return {
			hasSession: SyncCallEntry.hasSession(),
		};
	},
	computed: {
		componentParams(): SyncComponentParams
		{
			return this.item.componentParams as SyncComponentParams;
		},
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		isSystemMessage(): boolean
		{
			// The same sign as in `BaseMessage`: a message of the system has no author
			return this.item.authorId === 0;
		},
		action(): SyncCallAction
		{
			return SyncCallEntry.actionOf(this.componentParams, {
				isPrivateChat: this.dialog.type === ChatType.user,
				hasSession: this.hasSession,
			});
		},
		iconClasses(): string[]
		{
			const modifier = ICON_MODIFIERS[String(this.componentParams.messageType)] ?? ICON_MODIFIERS.START;

			return ['bx-call-message__icon', modifier];
		},
		messageText(): string
		{
			return this.componentParams.messageText;
		},
		formattedDate(): string
		{
			// DateCode comes from a Flow module and resolves to `{}` in TS; it is a string map at runtime
			return DateFormatter.formatByCode(this.item.date, (DateCode as Record<string, string>).shortTimeFormat);
		},
		accessibleName(): string
		{
			return `${this.messageText}. ${Loc.getMessage('CALL_MESSAGE_JOIN_CALL_ARIA') ?? ''}`;
		},
	},
	mounted()
	{
		EventEmitter.subscribe(SyncEmbedEvent.Connected, this.onSessionChange);
		EventEmitter.subscribe(SyncEmbedEvent.Disconnected, this.onSessionChange);
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(SyncEmbedEvent.Connected, this.onSessionChange);
		EventEmitter.unsubscribe(SyncEmbedEvent.Disconnected, this.onSessionChange);
	},
	methods: {
		onSessionChange(): void
		{
			this.hasSession = SyncCallEntry.hasSession();
		},
		onClick(): void
		{
			if (this.action === null)
			{
				return;
			}

			SyncCallEntry.run(this.action);
		},
	},
	template: /* HTML */`
		<BaseMessage
			:dialogId="dialogId"
			:item="item"
			:withContextMenu="false"
			:withBackground="true"
			:withReactions="false"
			class="bx-call-message__scope"
		>
			<div class="bx-call-message__container" :class="{'--system': isSystemMessage}">
				<div class="bx-call-message__content-wrapper">
					<MessageHeader :withTitle="withTitle" :item="item" />
					<button
						v-if="action !== null"
						type="button"
						class="bx-call-message__button"
						:aria-label="accessibleName"
						@click="onClick"
					>
						<span class="bx-call-message__content">
							<CallMessageBody :iconClasses="iconClasses" :text="messageText" :date="formattedDate" />
						</span>
					</button>
					<div v-else class="bx-call-message__content">
						<CallMessageBody :iconClasses="iconClasses" :text="messageText" :date="formattedDate" />
					</div>
				</div>
			</div>
		</BaseMessage>
	`,
});
