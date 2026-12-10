import { Event, type JsonObject } from 'main.core';
import { type PopupTarget } from 'main.popup';

import { AvatarSize, ChatAvatar } from 'im.v2.component.elements.avatar';
import { ChatTitle } from 'im.v2.component.elements.chat-title';
import { ScheduledMessagePicker } from 'im.v2.component.elements.scheduled-message-picker';
import { TextContent } from 'im.v2.component.message.elements';
import { ScheduledMessageStatus } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { DateCode, DateFormatter, DateTemplate } from 'im.v2.lib.date-formatter';
import { BaseMenu } from 'im.v2.lib.menu';
import { Notifier } from 'im.v2.lib.notifier';
import { Parser } from 'im.v2.lib.parser';
import { toPickerDate } from 'im.v2.lib.scheduled-message';
import { Utils } from 'im.v2.lib.utils';

import { ScheduledItemMenu } from './classes/scheduled-item-menu';

import 'im.v2.css.classes';

import './css/scheduled-item.css';

const MILLISECONDS_IN_SECOND = 1000;
const MAX_TIMEOUT_MS = 2_147_483_647;
const MENU_TRIGGER_SELECTOR = '.bx-im-sidebar-scheduled-item__menu-trigger';

const inPortalTimezone = (date: Date): Date => toPickerDate(date.getTime() / MILLISECONDS_IN_SECOND);

const formatSendAt = (sendAt: number): string => {
	return DateFormatter.formatByTemplate(
		toPickerDate(sendAt),
		DateTemplate.scheduledMessage,
		inPortalTimezone(new Date()),
	);
};

const formatSendAtDay = (sendAt: number): string => {
	return DateFormatter.formatByTemplate(
		toPickerDate(sendAt),
		DateTemplate.scheduledMessageDay,
		inPortalTimezone(new Date()),
	);
};

const formatSendAtTime = (sendAt: number): string => {
	return DateFormatter.formatByCode(toPickerDate(sendAt), DateCode.shortTimeFormat);
};

// @vue/component
export const ScheduledItem = {
	name: 'ScheduledItem',
	components: { ChatAvatar, ChatTitle, ScheduledMessagePicker, TextContent },
	props:
	{
		scheduledMessage: {
			/** @type ImModelScheduledMessage */
			type: Object,
			required: true,
		},
		scheduledMessageService: {
			type: Object,
			required: true,
		},
	},
	data(): JsonObject
	{
		return {
			isPickerShown: false,
			isOperationRunning: false,
			hasReachedSendAt: false,
		};
	},
	computed:
	{
		AvatarSize: () => AvatarSize,
		dialogId(): string
		{
			return this.$store.getters['chats/getByChatId'](this.scheduledMessage.chatId, true).dialogId;
		},
		authorDialogId(): string
		{
			return String(this.scheduledMessage.authorId);
		},
		containerTestId(): string
		{
			return `im-sidebar-scheduled-item-${this.scheduledMessage.id}`;
		},
		formattedText(): string
		{
			return Parser.decodeText(this.scheduledMessage.message);
		},
		hasFailed(): boolean
		{
			return this.scheduledMessage.status === ScheduledMessageStatus.failed;
		},
		isBeingSent(): boolean
		{
			return !this.hasFailed && this.hasReachedSendAt;
		},
		sendAtSeconds(): number
		{
			return this.scheduledMessage.sendAt.getTime() / MILLISECONDS_IN_SECOND;
		},
		sendAtDayText(): string
		{
			return formatSendAtDay(this.sendAtSeconds);
		},
		sendAtTimeText(): string
		{
			return formatSendAtTime(this.sendAtSeconds);
		},
		statusText(): string
		{
			if (this.hasFailed)
			{
				return this.loc('IM_SIDEBAR_SCHEDULED_ITEM_FAILED');
			}

			if (this.isBeingSent)
			{
				return this.loc('IM_SIDEBAR_SCHEDULED_ITEM_SENDING');
			}

			return this.loc('IM_SIDEBAR_SCHEDULED_ITEM_SEND_AT', {
				'#DAY#': this.sendAtDayText,
				'#TIME#': this.sendAtTimeText,
			});
		},
	},
	watch:
	{
		scheduledMessage()
		{
			this.trackSendAt();
		},
	},
	created()
	{
		this.sendAtTimer = null;
		this.trackSendAt();
		this.menu = new ScheduledItemMenu({
			sendNow: this.onSendNow,
			reschedule: this.onReschedule,
			copy: this.onCopy,
			delete: this.onDelete,
		});
		this.menu.subscribe(BaseMenu.events.close, this.onMenuClose);
	},
	beforeUnmount()
	{
		clearTimeout(this.sendAtTimer);
		this.menu.destroy();
	},
	methods:
	{
		// the moment of the send arrives while the panel stays open: without a timer the card would keep
		// promising a future send until something else made it redraw
		trackSendAt()
		{
			clearTimeout(this.sendAtTimer);

			const msLeft = this.scheduledMessage.sendAt.getTime() - Date.now();
			this.hasReachedSendAt = msLeft <= 0;
			if (this.hasReachedSendAt)
			{
				return;
			}

			// a record a year away overflows the timer, so the wait is taken in stints
			this.sendAtTimer = setTimeout(this.trackSendAt, Math.min(msLeft, MAX_TIMEOUT_MS));
		},
		showMenu(target: PopupTarget)
		{
			this.menu.openMenu(this.scheduledMessage, target);
			Event.bind(window, 'scroll', this.destroyMenu, true);
		},
		destroyMenu()
		{
			this.menu.destroy();
		},
		onMenuTriggerClick(event: PointerEvent)
		{
			this.showMenu(event.currentTarget);
		},
		onTextClick(event: PointerEvent)
		{
			if (!(event.target instanceof HTMLElement)
				|| !event.target.closest('.bx-im-message-quote__toggle'))
			{
				return;
			}

			Parser.executeClickEvent(event, { emitter: this.$Bitrix.eventEmitter });
		},
		onContextMenu(event: PointerEvent)
		{
			this.showMenu({ left: event.pageX, top: event.pageY });
		},
		onMenuClose()
		{
			Event.unbind(window, 'scroll', this.destroyMenu, true);
		},
		async onSendNow(): Promise<void>
		{
			const { chatId, id } = this.scheduledMessage;
			const analytics = Analytics.getInstance().scheduledMessages;
			const neighbourTrigger = this.getNeighbourMenuTrigger();

			await this.runOperation(
				async () => {
					await this.scheduledMessageService.sendNow(chatId, id);
					neighbourTrigger?.focus();
					analytics.onSendNowComplete(this.dialogId);
					Notifier.scheduledMessage.onSendNowComplete();
				},
				(errorCode: string) => analytics.onSendNowError(this.dialogId, errorCode),
			);
		},
		onReschedule()
		{
			Analytics.getInstance().scheduledMessages.onClickChangeTime(this.dialogId);
			this.isPickerShown = true;
		},
		async onCopy(): Promise<void>
		{
			Analytics.getInstance().scheduledMessages.onClickCopy(this.dialogId);
			await Utils.text.copyToClipboard(Parser.prepareCopy({ text: this.scheduledMessage.message }));
			Notifier.onCopyTextComplete();
		},
		async onDelete(): Promise<void>
		{
			const { chatId, id } = this.scheduledMessage;
			const neighbourTrigger = this.getNeighbourMenuTrigger();

			Analytics.getInstance().scheduledMessages.onClickDelete(this.dialogId);

			await this.runOperation(async () => {
				await this.scheduledMessageService.delete(chatId, id);
				neighbourTrigger?.focus();
				Notifier.scheduledMessage.onDeleteComplete();
			});
		},
		async onPickerSelect(sendAt: number): Promise<void>
		{
			const { chatId, id } = this.scheduledMessage;

			await this.runOperation(async () => {
				await this.scheduledMessageService.reschedule(chatId, id, sendAt);
				this.closePicker();
				Notifier.scheduledMessage.onRescheduleComplete(formatSendAt(sendAt));
			});
		},
		closePicker()
		{
			this.isPickerShown = false;
			this.$nextTick(() => this.$refs.menuTrigger?.focus());
		},
		getNeighbourMenuTrigger(): ?HTMLElement
		{
			const card = this.$el;

			return card?.nextElementSibling?.querySelector(MENU_TRIGGER_SELECTOR)
				?? card?.previousElementSibling?.querySelector(MENU_TRIGGER_SELECTOR)
				?? card?.parentElement;
		},
		async runOperation(
			operation: () => Promise<void>,
			reportFailure: (errorCode: string) => void = () => {},
		): Promise<void>
		{
			if (this.isOperationRunning)
			{
				return;
			}

			this.isOperationRunning = true;
			try
			{
				await operation();
			}
			catch (error)
			{
				reportFailure(error.code);
				Notifier.scheduledMessage.onError(error.code);
			}
			finally
			{
				this.isOperationRunning = false;
			}
		},
		loc(phraseCode: string, replacements: {[string]: string} = {}): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
		},
	},
	template: `
		<div
			class="bx-im-sidebar-scheduled-item__container"
			:class="{ '--failed': hasFailed }"
			:data-testid="containerTestId"
			@contextmenu.prevent="onContextMenu"
		>
			<div class="bx-im-sidebar-scheduled-item__status" data-testid="im-sidebar-scheduled-item-status">
				{{ statusText }}
			</div>
			<div class="bx-im-sidebar-scheduled-item__card">
				<div class="bx-im-sidebar-scheduled-item__header">
					<div class="bx-im-sidebar-scheduled-item__author">
						<ChatAvatar
							:avatarDialogId="authorDialogId"
							:size="AvatarSize.XS"
							class="bx-im-sidebar-scheduled-item__author-avatar"
						/>
						<ChatTitle
							:dialogId="authorDialogId"
							:showItsYou="false"
							class="bx-im-sidebar-scheduled-item__author-text"
						/>
					</div>
					<button
						ref="menuTrigger"
						type="button"
						tabindex="0"
						class="bx-im-sidebar-scheduled-item__menu-trigger bx-im-messenger__context-menu-icon --focus-visible"
						:aria-label="loc('IM_SIDEBAR_SCHEDULED_ITEM_MENU_ARIA')"
						:title="loc('IM_SIDEBAR_SCHEDULED_ITEM_MENU_ARIA')"
						data-testid="im-sidebar-scheduled-item-menu-trigger"
						@click.stop="onMenuTriggerClick"
					></button>
				</div>
				<TextContent :text="formattedText" @click="onTextClick" />
			</div>
			<ScheduledMessagePicker
				v-if="isPickerShown"
				:dialogId="dialogId"
				:initialSendAt="sendAtSeconds"
				:isSubmitting="isOperationRunning"
				@select="onPickerSelect"
				@close="closePicker"
			/>
		</div>
	`,
};
