import { defineComponent, type PropType } from 'ui.vue3';

import { Core } from 'im.v2.application.core';
import { OwnMessageStatus as StatusType } from 'im.v2.const';
import { DateCode, DateFormatter } from 'im.v2.lib.date-formatter';
import { messageHasError } from 'im.v2.lib.message';
import { type ImModelMessage } from 'im.v2.model';

import { canDrawThreadEntry, ThreadEntry } from '../thread-entry/thread-entry';

import './message-status.css';

// @vue/component
export const MessageStatus = defineComponent({
	name: 'MessageStatus',
	components: { ThreadEntry },
	props: {
		item: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		isOverlay: {
			type: Boolean,
			default: false,
		},
		// AC-007: the chat the time row belongs to. Empty by default, and an empty one draws no thread
		// entry - the copilot and bizproc rows show a bare time and know nothing of threads, and a
		// bubbleless message keeps its entry beside the content instead of inside the row.
		dialogId: {
			type: String,
			default: '',
		},
	},
	computed: {
		message(): ImModelMessage
		{
			return this.item;
		},
		formattedDate(): string
		{
			return DateFormatter.formatByCode(this.message.date, (DateCode as { shortTimeFormat: string }).shortTimeFormat);
		},
		isSelfMessage(): boolean
		{
			return this.message.authorId === Core.getUserId();
		},
		// The row carries a modifier of its own for the gap the capsule needs, so it has to know
		// whether ThreadEntry draws anything - and it asks the very question ThreadEntry asks, not a
		// copy of it: a modifier out of step with the entry leaves the gap over nothing.
		showThreadEntry(): boolean
		{
			return canDrawThreadEntry(this.message, this.dialogId);
		},
		// Undelivered by timeout replaces the time with a text label, the way v1 did (it swapped the
		// date for IM_M_NOT_DELIVERED): the state must be readable without relying on colour. A
		// failed send is not labelled - it keeps the time and offers the retry button instead.
		isNotDelivered(): boolean
		{
			return this.message.notDelivered === true && !this.message.error;
		},
		messageStatus(): $Values<typeof StatusType>
		{
			if (messageHasError(this.message))
			{
				return StatusType.error;
			}

			if (this.message.sending)
			{
				return StatusType.sending;
			}

			if (this.message.viewedByOthers)
			{
				return StatusType.viewed;
			}

			return StatusType.sent;
		},
	},
	methods: {
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	// The entry of a message with a bubble stands in the time row, next to the clock; a bubbleless
	// message puts the same component beside its content instead - the mockup draws two presentations
	// of one entry.
	template: `
		<div
			class="bx-im-message-status__container"
			:class="{'--overlay': isOverlay, '--with-thread-entry': showThreadEntry}"
		>
			<ThreadEntry v-if="showThreadEntry" :item="item" :dialogId="dialogId" />
			<div v-if="message.isEdited && !message.isDeleted" class="bx-im-message-status__edit-mark">
				{{ loc('IM_MESSENGER_MESSAGE_EDITED') }}
			</div>
			<div
				v-if="isNotDelivered"
				class="bx-im-message-status__date --not-delivered"
				:class="{'--overlay': isOverlay}"
				:title="formattedDate"
				data-testid="im-message-not-delivered-label"
			>
				{{ loc('IM_MESSENGER_MESSAGE_NOT_DELIVERED') }}
			</div>
			<div v-else class="bx-im-message-status__date" :class="{'--overlay': isOverlay}">
				{{ formattedDate }}
			</div>
			<div v-if="isSelfMessage" :class="'--' + messageStatus" class="bx-im-message-status__icon" data-testid="im-message-status-icon"></div>
		</div>
	`,
});
