import { Type } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type Menu, type MenuItemOptions } from 'ui.system.menu';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { ChatType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { DateFormatter } from 'im.v2.lib.date-formatter';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat, type ImModelMessage, type ImModelReactions } from 'im.v2.model';

import {
	buildMessageAudienceAvatarStack,
	buildMessageAudienceAvatarStackSkeleton,
	MAX_STACK_AVATARS,
} from '../helpers/avatar-stack';
import { reserveMessageAudienceTitleWidth } from '../helpers/audience-title-reservation';
import { setMessageAudienceTitleSkeleton } from '../helpers/audience-title-skeleton';
import {
	collectReactorUserIds,
	getMessageAudienceState,
	getOpponentReaction,
	buildGroupMessageAudienceTitle,
	buildUserChatMessageAudienceTitle,
	getGroupMessageAudiencePendingTitle,
} from '../helpers/message-audience';
import { buildOpponentReactionEmoji, setOpponentReactionHeart } from '../helpers/opponent-reaction';

import { MessageAudiencePopover } from './message-audience-popover';
import { MessageAudienceService } from './message-audience-service';

export type MessageMenuContext = ImModelMessage & { dialogId: string };

type MessageAudienceControllerOptions = {
	context: MessageMenuContext,
	emitter: EventEmitter,
	store: Store,
	onItemsChange: () => void,
};

// A Pull burst changes the audience of one message several times in a row - reactions of a poll,
// a read of the same message by a whole department; one refresh per burst is enough, and it saves a
// full menu redraw and an avatars request on every mutation.
const AUDIENCE_BURST_DELAY = 100;
const REACTIONS_MUTATION_PREFIX = 'messages/reactions/';
const VIEWS_MUTATION_TYPE = 'messages/setViewedByOthers';

// The row keeps its rendered node through updateItems() only while its key stays the same, and an
// id-less item is keyed by its title - which changes with every new view or reaction. The node is
// what the popover is bound to, so it must outlive the counter.
const MESSAGE_AUDIENCE_ITEM_ID = 'message-audience';

type StoreMutation = {
	type: string,
	payload?: { messageId?: number, ids?: number[] } | Array<{ messageId?: number }>,
};

export class MessageAudienceController
{
	#context: MessageMenuContext;
	#store: Store;
	#onItemsChange: () => void;
	#audienceService: MessageAudienceService;
	#popover: MessageAudiencePopover;

	#menuInstance: ?Menu = null;
	#userChatReadDate: ?string = null;
	#readDateLoadFinished: boolean = false;
	#loadedAvatarIds: number[] = [];
	#loadedViewedCount: ?number = null;
	#avatarsLoadFinished: boolean = false;
	#avatarsLoadGeneration: number = 0;
	#storeUnsubscribe: (() => void) | null = null;
	#audienceBurstTimeoutId: ?number = null;
	#lastReactionsCount: number;

	constructor(options: MessageAudienceControllerOptions)
	{
		this.#context = options.context;
		this.#store = options.store;
		this.#onItemsChange = options.onItemsChange;
		this.#lastReactionsCount = this.#getReactionsCount();
		this.#audienceService = new MessageAudienceService();
		this.#popover = new MessageAudiencePopover({
			emitter: options.emitter,
			messageId: this.#context.id,
			dialogId: this.#context.dialogId,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onMessageAudienceClick(this.#context.dialogId);
			},
		});
	}

	getMenuItem(): ?MenuItemOptions
	{
		if (!this.#getState().visible)
		{
			return null;
		}

		if (this.#isUserChat())
		{
			return this.#getUserChatItem();
		}

		return this.#getGroupItem();
	}

	onMenuOpened(menuInstance: Menu): void
	{
		this.#menuInstance = menuInstance;
		this.#subscribeToAudienceChanges();
		this.#attachPopover();
		this.#applyTitleDecorations();
		void this.#loadUserChatReadDate();
		void this.#loadAvatars();
	}

	onMenuItemsRefreshed(menuInstance: Menu): void
	{
		this.#menuInstance = menuInstance;
		this.#attachPopover();
		this.#applyTitleDecorations();
	}

	shouldKeepMenuOpen(event: MouseEvent): boolean
	{
		return this.#popover.containsTarget(event.target);
	}

	close(): void
	{
		this.#popover.close();
		this.#menuInstance = null;
		this.#avatarsLoadGeneration++;
		this.#cancelScheduledRefresh();
		this.#storeUnsubscribe?.();
		this.#storeUnsubscribe = null;
	}

	#subscribeToAudienceChanges(): void
	{
		if (this.#storeUnsubscribe)
		{
			return;
		}

		this.#lastReactionsCount = this.#getReactionsCount();
		this.#storeUnsubscribe = this.#store.subscribe(this.#handleStoreMutation);
	}

	#handleStoreMutation = (mutation: StoreMutation): void => {
		if (!Type.isString(mutation.type))
		{
			return;
		}

		// A read event of any other user arrives as one mutation for all the messages it viewed, so
		// the message is looked up in its ids. Its own counter of reactions does not move, and for a
		// message without them this is the only signal the row has.
		if (mutation.type === VIEWS_MUTATION_TYPE)
		{
			if (this.#isCurrentMessageViewed(mutation))
			{
				this.#scheduleRefresh();
			}

			return;
		}

		if (!mutation.type.startsWith(REACTIONS_MUTATION_PREFIX))
		{
			return;
		}

		const reactionsCount = this.#getReactionsCount();
		if (!this.#isCurrentMessageMutation(mutation) && reactionsCount === this.#lastReactionsCount)
		{
			return;
		}

		this.#lastReactionsCount = reactionsCount;
		this.#scheduleRefresh();
	};

	#scheduleRefresh(): void
	{
		this.#cancelScheduledRefresh();
		this.#audienceBurstTimeoutId = setTimeout(() => {
			this.#audienceBurstTimeoutId = null;
			this.#refreshAudience();
		}, AUDIENCE_BURST_DELAY);
	}

	#cancelScheduledRefresh(): void
	{
		if (this.#audienceBurstTimeoutId === null)
		{
			return;
		}

		clearTimeout(this.#audienceBurstTimeoutId);
		this.#audienceBurstTimeoutId = null;
	}

	#refreshAudience(): void
	{
		this.#loadedAvatarIds = [];
		this.#loadedViewedCount = null;
		this.#avatarsLoadFinished = false;
		this.#readDateLoadFinished = false;
		this.#onItemsChange();
		void this.#loadUserChatReadDate();
		void this.#loadAvatars();
	}

	#isCurrentMessageViewed(mutation: StoreMutation): boolean
	{
		const ids = Type.isArray(mutation.payload) ? null : mutation.payload?.ids;

		return Type.isArray(ids) && ids.some((id) => Number(id) === this.#context.id);
	}

	#isCurrentMessageMutation(mutation: StoreMutation): boolean
	{
		if (Type.isArray(mutation.payload))
		{
			return mutation.payload.some((item) => item?.messageId === this.#context.id);
		}

		return mutation.payload?.messageId === this.#context.id;
	}

	#getState(): { visible: boolean, clickable: boolean }
	{
		if (this.#isDeletedMessage() || !this.#isRealMessage())
		{
			return { visible: false, clickable: false };
		}

		return getMessageAudienceState({
			isUserChat: this.#isUserChat(),
			isOwnMessage: this.#isOwnMessage(),
			viewedByOthers: this.#isViewedByOthers(),
			reactionsCount: this.#getReactionsCount(),
		});
	}

	#getGroupItem(): MenuItemOptions
	{
		const reactionsCount = this.#getReactionsCount();
		const title = buildGroupMessageAudienceTitle(this.#loadedViewedCount, reactionsCount)
			?? getGroupMessageAudiencePendingTitle();

		return {
			id: MESSAGE_AUDIENCE_ITEM_ID,
			title,
			svg: this.#getAvatarStackElement(),
		};
	}

	#getAvatarStackElement(): ?HTMLElement
	{
		const userIds = this.#getAvatarUserIds();
		if (userIds.length > 0)
		{
			return buildMessageAudienceAvatarStack(userIds);
		}

		if (this.#avatarsLoadFinished)
		{
			return null;
		}

		const reactionsCount = this.#getReactionsCount();
		const knownMinimumCount = reactionsCount > 0 ? reactionsCount : 1;

		return buildMessageAudienceAvatarStackSkeleton(knownMinimumCount);
	}

	#getUserChatItem(): MenuItemOptions
	{
		const item = {
			id: MESSAGE_AUDIENCE_ITEM_ID,
			title: buildUserChatMessageAudienceTitle(this.#userChatReadDate),
		};

		const opponentReaction = this.#getOpponentReaction();
		if (!opponentReaction)
		{
			return { ...item, icon: OutlineIcons.DOUBLE_CHECK };
		}

		// The reaction of the other side replaces the read mark: the menu item renders either an
		// icon or an svg, and both of them land in the same right-hand zone of the row.
		return { ...item, svg: buildOpponentReactionEmoji(opponentReaction) };
	}

	#getAvatarUserIds(): number[]
	{
		if (this.#getReactionsCount() > 0)
		{
			// Large reaction payloads may omit reactionUsers; fallback IDs are loaded from the reaction tail.
			const reactionsData: ?ImModelReactions = this.#store.getters['messages/reactions/getByMessageId'](this.#context.id);
			const userIds = collectReactorUserIds(reactionsData?.reactionUsers);
			if (userIds.length > 0)
			{
				return userIds;
			}
		}

		return this.#loadedAvatarIds;
	}

	async #loadUserChatReadDate(): Promise<void>
	{
		if (!this.#isUserChat() || !this.getMenuItem())
		{
			return;
		}

		const rawDate = await this.#audienceService.getMessageReadDate(this.#context.id);
		if (!this.#isMenuActual())
		{
			return;
		}

		// Refresh even without a date so the waiting state is taken off instead of shimmering forever.
		this.#readDateLoadFinished = true;
		if (rawDate)
		{
			this.#userChatReadDate = DateFormatter.formatReadDate(Utils.date.cast(rawDate));
		}

		this.#onItemsChange();
	}

	async #loadAvatars(): Promise<void>
	{
		const generation = ++this.#avatarsLoadGeneration;
		const needAvatars = !this.#isUserChat()
			&& this.#getState().visible
			&& this.#getAvatarUserIds().length === 0;
		if (!needAvatars)
		{
			this.#avatarsLoadFinished = true;

			return;
		}

		const { id: messageId } = this.#context;
		const withReactions = this.#getReactionsCount() > 0;
		this.#avatarsLoadFinished = false;
		const { userIds, viewedCount } = withReactions
			? await this.#audienceService.getReactorUserIds(messageId, MAX_STACK_AVATARS)
			: await this.#audienceService.getViewerUserIds(messageId, MAX_STACK_AVATARS);

		if (generation !== this.#avatarsLoadGeneration || !this.#isMenuActual())
		{
			return;
		}

		this.#avatarsLoadFinished = true;
		this.#loadedAvatarIds = userIds;
		this.#loadedViewedCount = viewedCount;
		// Refresh even if no avatars were loaded so the skeleton stack is removed.
		this.#onItemsChange();
	}

	// a lazy load response may arrive after the menu was closed or reopened for another message
	#isMenuActual(): boolean
	{
		return Boolean(this.#menuInstance);
	}

	#attachPopover(): void
	{
		const row = this.#getRowElement();
		if (!row || !this.#getState().clickable)
		{
			return;
		}

		this.#popover.attach(row);
	}

	#applyTitleDecorations(): void
	{
		const row = this.#getRowElement();
		if (!row)
		{
			return;
		}

		if (this.#isUserChat())
		{
			setOpponentReactionHeart(row, this.#getOpponentReaction() !== null);
			const reservedWidth = reserveMessageAudienceTitleWidth(row, this.#getUserChatTitleCandidates());
			setMessageAudienceTitleSkeleton(row, this.#isUserChatTitlePending(), reservedWidth);

			return;
		}

		setMessageAudienceTitleSkeleton(row, this.#isGroupTitlePending());
	}

	// The read date lies between the date of the message and now, and of the formatter shapes in
	// that range the widest one is what the row has to fit: a place reserved by the shorter one
	// still moves the menu when the date arrives.
	#getUserChatTitleCandidates(): string[]
	{
		const dates = [new Date(), this.#context.date].filter((date) => Type.isDate(date));

		return dates.map((date: Date) => {
			return buildUserChatMessageAudienceTitle(DateFormatter.formatReadDate(date));
		});
	}

	#isUserChatTitlePending(): boolean
	{
		return this.#userChatReadDate === null && this.#readDateLoadFinished === false;
	}

	#isGroupTitlePending(): boolean
	{
		return this.#getReactionsCount() === 0
			&& this.#loadedViewedCount === null
			&& this.#avatarsLoadFinished === false;
	}

	#getRowElement(): ?HTMLElement
	{
		if (!this.#menuInstance || !this.getMenuItem())
		{
			return null;
		}

		// the message audience section is always the last one, so its single item is the last rendered item
		const items = this.#menuInstance.getPopupContainer().querySelectorAll('.ui-popup-menu-item');

		return items.length > 0 ? items[items.length - 1] : null;
	}

	#isUserChat(): boolean
	{
		const dialog: ImModelChat = this.#store.getters['chats/get'](this.#context.dialogId, true);

		return dialog.type === ChatType.user;
	}

	#isOwnMessage(): boolean
	{
		return this.#context.authorId === Core.getUserId();
	}

	#isDeletedMessage(): boolean
	{
		return this.#context.isDeleted;
	}

	#isRealMessage(): boolean
	{
		return this.#store.getters['messages/isRealMessage'](this.#context.id);
	}

	// The context is a copy of the message made when the menu was opened, and the first viewer is
	// exactly what makes the row appear, so the flag is read from the store every time.
	#isViewedByOthers(): boolean
	{
		const message: ?ImModelMessage = this.#store.getters['messages/getById'](this.#context.id);

		return message?.viewedByOthers === true;
	}

	#getOpponentReaction(): ?string
	{
		const reactionsData: ?ImModelReactions = this.#store.getters['messages/reactions/getByMessageId'](this.#context.id);

		return getOpponentReaction(reactionsData);
	}

	#getReactionsCount(): number
	{
		return this.#store.getters['messages/reactions/getTotalCountByMessageId'](this.#context.id);
	}
}
