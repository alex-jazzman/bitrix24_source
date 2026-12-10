/**
 * @module im/messenger/controller/dialog/lib/message-menu/src/read-info-menu-data
 */
jn.define('im/messenger/controller/dialog/lib/message-menu/src/read-info-menu-data', (require, exports, module) => {
	const { Type } = require('type');
	const { Icon } = require('assets/icons');
	const { unique } = require('utils/array');
	const { capitalize } = require('utils/string');

	const { EventType, RestMethod, MessageMenuActionType } = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { runAction } = require('im/messenger/lib/rest');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { ReactionAssetsManager } = require('im/messenger/lib/reaction-assets-manager');
	const { Url, DialogHelper, MessageHelper } = require('im/messenger/lib/helper');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const {
		getTotalReactionsCount,
		collectReactorUserIds,
		getOpponentReaction,
		getReadInfoState,
		buildGroupReadInfoTitle,
		buildUserChatReadInfoTitle,
	} = require('im/messenger/controller/dialog/lib/message-menu/src/read-info');
	const { MixedTailService } = require('im/messenger/lib/read-info-tail');

	const MAX_STACK_AVATARS = 3;
	// Use the text variation selector to keep the heart thin on Android.
	const REACTION_HEART_PREFIX = '\u2661\uFE0E ';

	/**
	 * The 1-1 read date never changes after the message is read,
	 * so it is fetched on the first menu opening and reused until the next app activation.
	 * @type {Map<number, {readDateRaw: ?string}>}
	 */
	const readInfoCache = new Map();
	BX.addCustomEvent(EventType.app.activeBefore, () => readInfoCache.clear());

	/**
	 * @desc Prepares the read-info menu row data (title, avatar stack, read date) before the menu is built.
	 * @implements {IReadInfoMenuData}
	 */
	class ReadInfoMenuData
	{
		/**
		 * @param {ReadInfoMenuDataOptions} params
		 */
		constructor({ messageModel, dialogModel, tailServiceFactory = null })
		{
			this.messageModel = messageModel;
			this.dialogModel = dialogModel;
			this.messageHelper = MessageHelper.createByModel(messageModel);
			this.dialogHelper = DialogHelper.createByModel(dialogModel);
			this.logger = getLoggerWithContext('dialog--message-menu', this);
			this.formattedReadDate = null;
			this.actualViewedCount = null;
			/** @type {ReadInfoTailRow[]} */
			this.listRows = [];
			this.reactionAssets = null;
			this.skeletonMode = false;
			this.staticMode = false;
			this.tailService = null;
			this.tailServiceFactory = tailServiceFactory ?? ((options) => new MixedTailService(options));
		}

		/**
		 * @desc While true, the row renders from the local store only (with the stack skeleton):
		 * the REST data is still loading and will arrive with a native menu items update.
		 * @param {boolean} value
		 */
		setSkeletonMode(value)
		{
			this.skeletonMode = value === true;
		}

		isSkeletonMode()
		{
			return this.skeletonMode;
		}

		/**
		 * @desc Второй этаж строки просмотра забронирован скелетоном, и пока даты нет, полоска
		 * остаётся на месте: пустая вторая строка выглядела бы обрезанной вёрсткой, а не ожиданием.
		 * @return {boolean}
		 */
		isAwaitingSubtitle()
		{
			return this.isViewedOnlyRow() && !this.isStaticMode() && !this.formattedReadDate;
		}

		/**
		 * @param {boolean} value
		 */
		setStaticMode(value)
		{
			this.staticMode = value === true;
		}

		isStaticMode()
		{
			return this.staticMode;
		}

		/** @return {?ReadInfoMenuItemSkeleton} */
		getSkeleton()
		{
			if (!Feature.isPopupMenuIconStackSupported)
			{
				return null;
			}

			// Строка просмотра двухэтажная — заголовок и дата под ним. Высота контейнера меряется
			// один раз, на показе, поэтому второй этаж бронируется скелетоном: без него дата,
			// приехавшая позже, срезается нижней границей меню.
			if (this.isViewedOnlyRow())
			{
				return { subtitle: true };
			}

			const reactorUserIds = collectReactorUserIds(this.getReactionsModel()?.reactionUsers);
			const stackCount = reactorUserIds.length > 0
				? Math.min(reactorUserIds.length, MAX_STACK_AVATARS)
				: 1;
			const skeleton = { iconStack: { count: stackCount } };

			if (this.getReactionsCount() === 0)
			{
				skeleton.title = true;
			}

			return skeleton;
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		get messageId()
		{
			return this.messageModel.id;
		}

		/**
		 * @desc Строка живёт в двух видах. В личном чате она всегда про просмотр: «Просмотрено»,
		 * дата и метка прочтения, без перехода куда-либо — на своём сообщении это главное, а
		 * реакция собеседника и так видна на самом сообщении. В групповом — про аудиторию:
		 * счётчик, лица и список.
		 * @return {boolean}
		 */
		isViewedOnlyRow()
		{
			return this.isUserChat();
		}

		isUserChat()
		{
			return this.dialogHelper?.isDirect === true;
		}

		isOwnMessage()
		{
			return this.messageHelper?.isYour === true;
		}

		/**
		 * @desc The row was built from a copy of the message made when the menu was opened, and the
		 * first viewer is exactly what makes it appear, so the flag is read from the store every time.
		 * @return {boolean}
		 */
		isViewedByOthers()
		{
			return this.store.getters['messagesModel/getById'](this.messageId)?.viewedByOthers === true;
		}

		/** @return {?number} */
		getViewedCount()
		{
			return this.actualViewedCount;
		}

		/** @return {boolean} */
		isViewedCountKnown()
		{
			return Type.isNumber(this.actualViewedCount);
		}

		/**
		 * @return {?ReactionsModelState}
		 */
		getReactionsModel()
		{
			return this.store.getters['messagesModel/reactionsModel/getByMessageId'](this.messageId);
		}

		getReactionsCount()
		{
			return getTotalReactionsCount(this.getReactionsModel()?.reactionCounters);
		}

		/**
		 * @desc Реакция собеседника в личном чате; своя в строке не показывается.
		 * @return {?string}
		 */
		getOpponentReactionId()
		{
			return getOpponentReaction(this.getReactionsModel());
		}

		/**
		 * @return {ReadInfoState}
		 */
		getState()
		{
			return getReadInfoState({
				isViewedOnlyRow: this.isViewedOnlyRow(),
				isOwnMessage: this.isOwnMessage(),
				viewedByOthers: this.isViewedByOthers(),
				reactionsCount: this.getReactionsCount(),
			});
		}

		isVisible()
		{
			return this.getState().visible;
		}

		isClickable()
		{
			if (this.isStaticMode() || !this.getState().clickable)
			{
				return false;
			}

			// The row opens the submenu built from the loaded list, so with nothing loaded a tap has
			// nowhere to go: the skeleton row waits for its data, a row left empty by a broken request
			// stays inactive until the next refresh brings the list.
			return this.isSkeletonMode() || this.listRows.length > 0;
		}

		/**
		 * @desc Loads the data missing in the store: the read date for 1-1 chats, the actual viewed
		 * counter and the first avatars for group chats.
		 * @return {Promise<void>}
		 */
		async prepare()
		{
			await (this.isViewedOnlyRow() ? this.#prepareUserChatData() : this.#prepareGroupChatData());
		}

		async #prepareUserChatData()
		{
			if (!this.isVisible())
			{
				return;
			}

			await this.#loadMessageReadDate();
		}

		async #prepareGroupChatData()
		{
			await this.#loadListRows();
		}

		/**
		 * @desc One first page of the unified list feeds everything at once: the submenu rows,
		 * the first stack avatars and the actual viewed counter.
		 */
		async #loadListRows()
		{
			const tailService = this.tailServiceFactory({
				includeReactions: this.getReactionsCount() > 0,
			});
			this.tailService = tailService;

			const listRows = await tailService.loadFirstPage(this.messageId).catch((error) => {
				this.logger.error('list rows request error', error);

				return [];
			});
			if (this.tailService !== tailService)
			{
				return;
			}

			// A broken request gives the same empty page as a message nobody has seen. Keep what is
			// already on the screen instead of dropping the list and the counter with it.
			if (listRows.length === 0 && tailService.hasFailedRequest())
			{
				return;
			}

			this.actualViewedCount = null;
			this.listRows = listRows;

			const viewedCount = tailService.getViewedCount();
			if (Type.isNumber(viewedCount))
			{
				this.actualViewedCount = viewedCount;
			}
		}

		/**
		 * @desc Whether asking for one more page still makes sense. An empty page does not mean the end
		 * of the list: the source drops viewers already shown among the reactors, so a whole page can be
		 * spent on deduplication. A failed request is the opposite case — there an empty page means a
		 * break, and the list waits for a refresh instead of the next attempt.
		 * @return {boolean}
		 */
		hasMoreListRowsToLoad()
		{
			const tailService = this.tailService;

			return Boolean(tailService?.hasMoreItemsToLoad()) && !tailService.hasFailedRequest();
		}

		/**
		 * @desc Whether a page fully spent on deduplication may be followed by one more. The source knows
		 * its own budget: skipping is bounded by the reactors already shown, and a source that merges
		 * nothing never skips a row at all.
		 * @return {boolean}
		 */
		hasDeduplicationBudget()
		{
			const tailService = this.tailService;

			return !Type.isFunction(tailService?.hasDeduplicationBudget)
				|| tailService.hasDeduplicationBudget();
		}

		/**
		 * @return {Promise<ReadInfoListItemData[]>}
		 */
		async loadNextPage()
		{
			const tailService = this.tailService;
			if (!tailService?.hasMoreItemsToLoad())
			{
				return [];
			}

			const rowOffset = this.listRows.length;
			const rows = await tailService.loadNextPage(this.messageId).catch((error) => {
				this.logger.error('next list rows request error', error);

				return [];
			});
			// the list could be reloaded from the first page while this one was in flight
			if (this.tailService !== tailService)
			{
				return [];
			}

			this.listRows.push(...rows);

			return rows
				.map((row, index) => this.#buildListItemData(row, rowOffset + index))
				.filter(Boolean);
		}

		/**
		 * Reloads the first page and resets deeper pagination. This keeps Pull refresh bounded while the
		 * user can request the following pages again from the fresh cursor.
		 * @return {Promise<ReadInfoListItemData[]>}
		 */
		async refreshLoadedPages()
		{
			await this.#loadListRows();

			return this.getListItemsData();
		}

		/**
		 * @return {string}
		 */
		getTitle()
		{
			if (this.isViewedOnlyRow())
			{
				return buildUserChatReadInfoTitle();
			}

			return buildGroupReadInfoTitle(this.getViewedCount(), this.getReactionsCount());
		}

		/**
		 * @desc Подпись под заголовком: дата прочтения в чате 1-1. В групповом чате её нет —
		 * там строка ведёт один счётчик, а кто просмотрел — видно в списке аудитории.
		 * @return {string}
		 */
		getSubtitle()
		{
			if (!this.isViewedOnlyRow() || !this.formattedReadDate)
			{
				return '';
			}

			return capitalize(this.formattedReadDate);
		}

		/**
		 * @desc Значок в начале строки: в чате 1-1 это метка прочтения, в групповом — сердце
		 * над строкой с реакциями. Гейт по нативной возможности (та же сборка, что и стек
		 * аватаров); без неё поле игнорируется и строка остаётся обычным счётчиком.
		 * @return {?ReadInfoMenuIcon}
		 */
		getLeadingIcon()
		{
			if (!Feature.isPopupMenuIconStackSupported)
			{
				return null;
			}

			if (this.isViewedOnlyRow())
			{
				return null;
			}

			if (!this.#hasLeadingHeart())
			{
				return null;
			}

			return {
				iconName: Icon.HEART.getIconName(),
				iconUrl: Url.createFromPath(Icon.HEART.getPath()).href,
			};
		}

		/**
		 * @return {boolean}
		 */
		#hasLeadingHeart()
		{
			return this.getReactionsCount() > 0;
		}

		/**
		 * @desc Правая зона строки 1-1: метка прочтения. Когда собеседник ответил реакцией, её
		 * место занимает эмодзи (см. getPhotoUrl), и вместе они не показываются.
		 * @return {?ReadInfoMenuIcon}
		 */
		getIcon()
		{
			if (!this.isViewedOnlyRow() || this.getPhotoUrl() !== null)
			{
				return null;
			}

			return {
				iconName: Icon.DOUBLE_CHECK.getIconName(),
				iconUrl: Url.createFromPath(Icon.DOUBLE_CHECK.getPath()).href,
			};
		}

		/**
		 * @desc Картинка правой зоны строки 1-1: эмодзи реакции собеседника вместо метки прочтения.
		 * Идёт отдельным полем, а не обычной правой иконкой: ту обе платформы перекрашивают сплошным
		 * цветом, и эмодзи выродился бы в одноцветный силуэт. Тем же полем рисуются эмодзи в строках
		 * списка аудитории.
		 * @return {?string}
		 */
		getPhotoUrl()
		{
			if (!this.isViewedOnlyRow() || !Feature.isPopupMenuIconStackSupported)
			{
				return null;
			}

			// Картинку правой зоны рисует только двухэтажная ячейка, а строка становится такой
			// вместе с датой. Пока дата едет, правую зону держит метка прочтения: пустой она
			// оставаться не должна.
			if (this.getSubtitle() === '')
			{
				return null;
			}

			const reactionId = this.getOpponentReactionId();

			return reactionId ? this.#getReactionIconUrl(reactionId) : null;
		}

		/**
		 * @return {?ReadInfoStackItem[]} native iconStack payload, or null when unsupported / not applicable
		 */
		getIconStack()
		{
			if (!Feature.isPopupMenuIconStackSupported)
			{
				return null;
			}

			if (this.isViewedOnlyRow())
			{
				return null;
			}

			const userIds = this.#getStackUserIds().slice(0, MAX_STACK_AVATARS);
			const stack = userIds
				.map((userId) => this.#buildStackItem(userId))
				.filter(Boolean);

			return stack.length > 0 ? stack : null;
		}

		/**
		 * @desc The stack belongs to the counter the row shows: with reactions the row counts reactions,
		 * so only reactors get an avatar. The loaded list continues with plain viewers - they belong to
		 * the submenu, not to the short stack, otherwise a row counting one reaction shows three faces.
		 * @return {number[]}
		 */
		#getStackUserIds()
		{
			const hasReactions = this.getReactionsCount() > 0;

			if (this.listRows.length > 0)
			{
				const rows = hasReactions ? this.listRows.filter((row) => Boolean(row.reaction)) : this.listRows;
				const userIds = unique(rows.map((row) => row.userId));
				if (userIds.length > 0)
				{
					return userIds;
				}
			}

			// degraded mode (the list request failed): the store still may know the reactors
			if (hasReactions)
			{
				return collectReactorUserIds(this.getReactionsModel()?.reactionUsers);
			}

			return [];
		}

		/**
		 * @param {number} userId
		 * @return {?ReadInfoStackItem}
		 */
		#buildStackItem(userId)
		{
			const user = this.store.getters['usersModel/getById'](userId);
			if (!user)
			{
				return null;
			}

			const item = {
				id: String(userId),
				text: this.#getInitial(user.name),
				backgroundColor: user.color,
			};
			if (Type.isStringFilled(user.avatar))
			{
				item.imageUrl = encodeURI(user.avatar);
			}

			return item;
		}

		/**
		 * @param {string} name
		 * @return {string}
		 */
		#getInitial(name)
		{
			const trimmed = (name ?? '').trim();

			return trimmed.length > 0 ? [...trimmed][0].toUpperCase() : '';
		}

		async #loadMessageReadDate()
		{
			const cached = readInfoCache.get(this.messageId);
			if (cached?.readDateRaw)
			{
				this.formattedReadDate = this.#formatReadDate(cached.readDateRaw);

				return;
			}

			const result = await runAction(RestMethod.imV2ChatMessageTailViewers, {
				data: { id: this.messageId, limit: 1 },
			}).catch((error) => {
				this.logger.error('read date request error', error);

				return null;
			});

			const rawDate = result?.views?.[0]?.dateView;
			if (rawDate)
			{
				this.formattedReadDate = this.#formatReadDate(rawDate);
				readInfoCache.set(this.messageId, { readDateRaw: rawDate });
			}
		}

		/**
		 * @desc Rows for the native "who reacted / who viewed" submenu (nextMenu): reactors first
		 * (a row per reaction), then plain viewers. Each row carries the left avatar, the read mark in
		 * the subtitle and the reaction emoji in the right accessory zone.
		 * @return {ReadInfoListItemData[]}
		 */
		getListItemsData()
		{
			if (this.isViewedOnlyRow() || !this.isClickable())
			{
				return [];
			}

			return this.listRows
				.map((row, index) => this.#buildListItemData(row, index))
				.filter(Boolean);
		}

		/**
		 * @param {ReadInfoTailRow} row
		 * @param {number} index
		 * @return {?ReadInfoListItemData}
		 */
		#buildListItemData(row, index)
		{
			const user = this.store.getters['usersModel/getById'](row.userId);
			if (!Type.isStringFilled(user?.name))
			{
				return null;
			}

			const itemData = {
				actionId: `${MessageMenuActionType.readInfoUser}:${row.userId}:${index}`,
				userId: row.userId,
				title: user.name,
				subtitle: this.#buildListItemSubtitle(row),
				subtitleIconName: this.#getListItemSubtitleIconName(row),
				avatar: this.#buildAvatar(row.userId, user),
			};

			if (row.reaction)
			{
				const reactionIconUrl = this.#getReactionIconUrl(row.reaction);
				if (reactionIconUrl)
				{
					itemData.reactionIconUrl = reactionIconUrl;
				}
			}

			return itemData;
		}

		/**
		 * @param {number} userId
		 * @param {UsersModelState} user
		 * @return {ReadInfoStackItem}
		 */
		#buildAvatar(userId, user)
		{
			const avatar = {
				id: String(userId),
				text: this.#getInitial(user.name),
				backgroundColor: user.color,
			};
			if (Type.isStringFilled(user.avatar))
			{
				avatar.imageUrl = encodeURI(user.avatar);
			}

			return avatar;
		}

		/**
		 * @desc The mark before the date is drawn by an icon, not by text: a pair of check characters
		 * cannot be kerned into the single glyph the message status uses.
		 * @param {ReadInfoTailRow} row
		 * @return {string}
		 */
		#getListItemSubtitleIconName(row)
		{
			return row.reaction ? Icon.HEART.getIconName() : Icon.DOUBLE_CHECK.getIconName();
		}

		/**
		 * @param {ReadInfoTailRow} row
		 * @return {string}
		 */
		#buildListItemSubtitle(row)
		{
			if (!Type.isDate(row.date) || Number.isNaN(row.date.getTime()))
			{
				return '';
			}

			return capitalize(DateFormatter.getReadFormat(row.date));
		}

		/**
		 * @param {string} reactionId
		 * @return {?string}
		 */
		#getReactionIconUrl(reactionId)
		{
			if (!this.reactionAssets)
			{
				this.reactionAssets = ReactionAssetsManager.getInstance().getReactionAssetsUrl();
			}

			return this.reactionAssets.png?.[reactionId] ?? this.reactionAssets.svg?.[reactionId] ?? null;
		}

		/**
		 * @param {string} rawDate
		 * @return {string}
		 */
		#formatReadDate(rawDate)
		{
			return DateFormatter.getReadFormat(new Date(rawDate));
		}
	}

	module.exports = { ReadInfoMenuData, MAX_STACK_AVATARS, REACTION_HEART_PREFIX };
});
