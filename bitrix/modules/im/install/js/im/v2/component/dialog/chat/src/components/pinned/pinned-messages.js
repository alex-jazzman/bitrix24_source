import { Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { FocusMonitor, FocusNavigator, LiveAnnouncer } from 'ui.a11y';

import { ActionByRole, ChatType, EventType } from 'im.v2.const';
import { isFocusOwnedByPopup } from 'im.v2.lib.a11y';
import { PermissionManager } from 'im.v2.lib.permission';
import { PinService } from 'im.v2.provider.service.message';

import { mergeByMessageIdDesc, type PinEntry } from '../../helpers/pin-sequence';
import { PinnedList } from './list/list';
import { PinFilter, matchesFilter } from './list/filter';
import { PinnedHeader } from './header/header';

import './css/pinned-messages.css';
import './css/list.css';

import type { ImModelChat, ImModelMessage } from 'im.v2.model';
import type { JsonObject } from 'main.core';

// The focus comes back onto the control after the panel closes, by which time it is a new element:
// it is looked up and never kept.
const LIST_TRIGGER_SELECTOR = '[data-testid="im-pinned-counter-control"]';

// @vue/component
export const PinnedMessages = {
	name: 'PinnedMessages',
	components:
	{
		PinnedList,
		PinnedHeader,
	},
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		messages: {
			type: Array,
			required: true,
		},
		personalMessages: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['messageClick', 'messageUnpin'],
	data(): JsonObject
	{
		return {
			isListOpened: false,
			isSearchOpened: false,
			searchQuery: '',
			filter: 'all',
			isScrolled: false,
			upcomingEntryIndex: 0,
			listId: `bx-im-dialog-chat-pinned-list-${Text.getRandom()}`,
		};
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		/**
		 * A block of pins arrives capped by the limit of the controller. Until the rest of it is read,
		 * nothing may be counted, searched or filtered over it - the answer would be wrong.
		 */
		isSetComplete(): boolean
		{
			return this.$store.getters['messages/pin/isPinsSetComplete'](this.dialog.chatId);
		},
		commonPins(): ImModelMessage[]
		{
			return this.messages;
		},
		personalPins(): ImModelMessage[]
		{
			return this.personalMessages;
		},
		// The one chronology of the feature, born here: the bar steps through it and the panel renders it.
		sequence(): PinEntry[]
		{
			return mergeByMessageIdDesc(this.commonPins, this.personalPins);
		},
		// A single record of the whole chat and not of what is loaded so far.
		isSingleEntry(): boolean
		{
			return this.isSetComplete && this.sequence.length === 1;
		},
		// Counted over the sequence and never as the lengths of the two sets: a message carrying both
		// marks gives two entries, and such a sum would lose one of them.
		listPinCounter(): number
		{
			return this.sequence.length;
		},
		commonCounter(): number
		{
			return this.countEntries(PinFilter.shared);
		},
		personalCounter(): number
		{
			return this.countEntries(PinFilter.personal);
		},
		canUnpin(): boolean
		{
			return PermissionManager.getInstance().canPerformActionByRole(ActionByRole.pinMessage, this.dialogId);
		},
		showUnpinIcon(): boolean
		{
			return !this.isCommentChat && this.canUnpin;
		},
		// A personal mark is taken off by its owner regardless of the right to pin for everyone.
		showPersonalUnpinIcon(): boolean
		{
			return !this.isCommentChat;
		},
		showHeaderUnpinIcon(): boolean
		{
			return this.upcomingEntry.isPersonal ? this.showPersonalUnpinIcon : this.showUnpinIcon;
		},
		isCommentChat(): boolean
		{
			return this.dialog.type === ChatType.comment;
		},
		upcomingEntry(): PinEntry
		{
			return this.sequence[this.upcomingEntryIndex] ?? this.sequence[0];
		},
		upcomingMessage(): ImModelMessage
		{
			return this.blockOf(this.upcomingEntry)
				.find((message: ImModelMessage) => message.id === this.upcomingEntry.messageId);
		},
	},
	watch:
	{
		// nothing is left to list once the header holds the only record
		isSingleEntry(isSingle: boolean): void
		{
			if (isSingle)
			{
				this.toggleList(false);
			}
		},
		sequence(): void
		{
			if (this.shouldResetIndex(this.upcomingEntryIndex))
			{
				this.resetHeaderIndex();
			}
		},
		// The chips and the field leave the screen, and a choice nobody can see must not keep cutting.
		isSetComplete(isComplete: boolean): void
		{
			if (isComplete)
			{
				return;
			}

			this.filter = PinFilter.all;
			this.isSearchOpened = false;
			this.searchQuery = '';
		},
	},
	created()
	{
		EventEmitter.subscribe(EventType.dialog.openPinnedList, this.onOpenPinnedList);
	},
	beforeUnmount()
	{
		EventEmitter.unsubscribe(EventType.dialog.openPinnedList, this.onOpenPinnedList);
	},
	methods:
	{
		toggleList(flag: boolean | undefined): void
		{
			const shouldOpen = Type.isUndefined(flag) ? !this.isListOpened : flag;

			if (shouldOpen === this.isListOpened)
			{
				return;
			}

			// Both controls leave the screen by their own press, so the focus is carried by hand - and
			// only from this surface, since a mouse click in Safari leaves it elsewhere.
			const shouldCarryFocus = this.isFocusOnOwnSurface();

			this.isListOpened = shouldOpen;

			if (shouldOpen)
			{
				this.resumeReadingPins();
			}

			// The query, the field and the fold go with the panel; the filter stays for the session.
			if (!shouldOpen)
			{
				this.searchQuery = '';
				this.isSearchOpened = false;
				this.isScrolled = false;
			}

			if (!shouldCarryFocus)
			{
				return;
			}

			if (shouldOpen)
			{
				this.focusList();
			}
			else
			{
				this.returnFocusToHeader();
			}
		},

		/**
		 * The set is read to the end beside the load of the chat, and that reading stops with the chat:
		 * a chat that was switched away from keeps a truncated set, and nothing counts, searches or
		 * filters over it. Opening the panel asks for the rest of it - the reading itself knows how far
		 * it got and whether one is already running.
		 */
		resumeReadingPins(): void
		{
			if (this.isSetComplete)
			{
				return;
			}

			void this.getPinService().resumePinsTail(this.dialog.chatId, this.dialogId);
		},

		getPinService(): PinService
		{
			if (!this.pinService)
			{
				this.pinService = new PinService();
			}

			return this.pinService;
		},

		isFocusOnOwnSurface(): boolean
		{
			const container = this.$el;

			if (!container)
			{
				return false;
			}

			// The focus is already gone: the control that held it left the screen before this check.
			if (FocusNavigator.isFocusLost(container))
			{
				return true;
			}

			const focused = FocusNavigator.getActiveElement(container);

			return focused !== null && container.contains(focused);
		},

		canMoveFocus(): boolean
		{
			// Do not steal focus from a popup/menu that currently owns it (active focus trap).
			return !isFocusOwnedByPopup();
		},

		// The focus lands on the root and not on the search field: the name and the role of the panel
		// are read out, and a Tab from there walks the search and the records in their order.
		focusList(): void
		{
			if (!this.canMoveFocus())
			{
				return;
			}

			void this.$nextTick(() => {
				const panel = this.$refs.list?.$el;

				if (!panel?.isConnected || panel.contains(FocusNavigator.getActiveElement(panel)))
				{
					return;
				}

				FocusNavigator.focusContainer(panel, { preventScroll: true });
			});
		},

		returnFocusToHeader(): void
		{
			if (!this.canMoveFocus())
			{
				return;
			}

			// The control comes back as a new element, so it is looked up after the re-render.
			void this.$nextTick(() => {
				const trigger = this.$el?.querySelector(LIST_TRIGGER_SELECTOR);

				if (trigger?.isConnected)
				{
					FocusNavigator.restoreFocus(trigger, { preventScroll: true });

					return;
				}

				FocusMonitor.Instance.restoreFocus();
			});
		},

		incrementHeaderIndex(): void
		{
			const nextIndex = this.upcomingEntryIndex + 1;

			if (this.shouldResetIndex(nextIndex))
			{
				this.resetHeaderIndex();
			}
			else
			{
				this.upcomingEntryIndex = nextIndex;
			}
		},

		resetHeaderIndex(): void
		{
			this.upcomingEntryIndex = 0;
		},

		shouldResetIndex(index: number): boolean
		{
			return index >= this.sequence.length;
		},

		blockOf(entry: PinEntry): ImModelMessage[]
		{
			return entry.isPersonal ? this.personalPins : this.commonPins;
		},

		countEntries(filter: string): number
		{
			return this.sequence.filter((entry: PinEntry) => matchesFilter(entry, filter)).length;
		},

		clickOnHeaderMessage(): void
		{
			this.emitMessageClick(this.upcomingEntry.messageId);
			this.incrementHeaderIndex();
		},

		// The list navigates to one record and the bar keeps the pin it was showing: only the bar pages.
		clickOnListEntry(entry: PinEntry): void
		{
			this.toggleList(false);
			this.emitMessageClick(entry.messageId);
		},

		onToggleSearch(): void
		{
			if (this.isSearchOpened)
			{
				this.searchQuery = '';
			}

			this.isSearchOpened = !this.isSearchOpened;
		},

		onOpenPinnedList(): void
		{
			// the event carries no address, so only the chat the user is looking at answers it
			if (this.$store.getters['application/getLayout'].entityId !== this.dialogId)
			{
				return;
			}

			this.toggleList(true);

			// Opened from elsewhere on screen, so the focus is carried in wherever it stood and the
			// opening is spoken out: nothing else tells the user that the panel is now there.
			this.focusList();
			LiveAnnouncer.announce(this.loc('IM_DIALOG_CHAT_PINNED_LIST_OPENED'), 'polite');
		},

		emitMessageClick(messageId: number): void
		{
			this.$emit('messageClick', messageId);
		},

		emitMessageUnpin(entry: PinEntry): void
		{
			this.$emit('messageUnpin', { messageId: entry.messageId, isPersonal: entry.isPersonal });
		},

		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-im-dialog-chat__pinned_container" data-testid="im-pinned-container">
			<PinnedHeader
				:message="upcomingMessage"
				:isPersonalPin="upcomingEntry.isPersonal"
				:messagePosition="upcomingEntryIndex + 1"
				:showUnpinIcon="showHeaderUnpinIcon"
				:listPinCounter="listPinCounter"
				:isSingleEntry="isSingleEntry"
				:isListOpened="isListOpened"
				:contextDialogId="dialogId"
				:isSearchOpened="isSearchOpened"
				:searchQuery="searchQuery"
				:commonCounter="commonCounter"
				:personalCounter="personalCounter"
				:filter="filter"
				:isScrolled="isScrolled"
				:isSetComplete="isSetComplete"
				@update:filter="filter = $event"
				@toggleList="toggleList"
				@toggleSearch="onToggleSearch"
				@update:searchQuery="searchQuery = $event"
				@messageUnpin="emitMessageUnpin(upcomingEntry)"
				@messageClick="clickOnHeaderMessage"
			/>
			<!-- lies under the panel and over the feed, so a press anywhere else closes the list -->
			<div
				v-if="isListOpened"
				class="bx-im-dialog-chat__pinned_list_catcher"
				data-testid="im-pinned-list-catcher"
				@click="toggleList(false)"
			></div>
			<div class="bx-im-dialog-chat__pinned_list_slot">
			<transition name="pinned-list">
				<PinnedList
					v-if="isListOpened"
					ref="list"
					:sequence="sequence"
					:commonPins="commonPins"
					:personalPins="personalPins"
					:showCommonUnpinIcon="showUnpinIcon"
					:showPersonalUnpinIcon="showPersonalUnpinIcon"
					:listId="listId"
					:searchQuery="searchQuery"
					:filter="filter"
					:isSearchOpened="isSearchOpened"
					@update:searchQuery="searchQuery = $event"
					@update:isScrolled="isScrolled = $event"
					@entryClick="clickOnListEntry"
					@entryUnpin="emitMessageUnpin"
					@close="toggleList(false)"
				/>
			</transition>
			</div>
		</div>
	`,
};
