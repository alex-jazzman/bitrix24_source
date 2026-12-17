/**
 * @module im/messenger/lib/reaction-assets-manager
 */
jn.define('im/messenger/lib/reaction-assets-manager', (require, exports, module) => {
	const { Type } = require('type');
	const { ReactionPack, OrderType } = require('layout/ui/reaction/picker');

	const { ReactionType } = require('im/messenger/const');
	const { ReactionAssets, defaultUserIcon } = require('im/messenger/assets/common');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { ChatAvatar } = require('im/messenger/lib/element/chat-avatar');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const REACTION_MESSAGE_MENU_COUNT = 6;

	/**
	 * @class ReactionAssetsManager
	 * @implements ReactionAssetsManagerInterface
	 */
	class ReactionAssetsManager
	{
		static instance = null;

		/**
		 * @return ReactionAssetsManager
		 */
		static getInstance()
		{
			if (!ReactionAssetsManager.instance)
			{
				ReactionAssetsManager.instance = new ReactionAssetsManager();
			}

			return ReactionAssetsManager.instance;
		}

		constructor()
		{
			this.availableReactionIdCollection = new Set();
			this.store = serviceLocator.get('core').getStore();
			this.logger = getLoggerWithContext('reaction-assets-manager', ReactionAssetsManager);
		}

		/**
		 * @return {DialogWidgetReactionSettings}
		 */
		getWidgetSettings()
		{
			return {
				...this.getReactionAssetsUrl(),
				currentUserAvatar: this.getCurrentUserAvatarForReactions(),
				version: Feature.isReactionsV2Enabled ? 2 : 1,
				isMultiSelection: Feature.isReactionsV2Enabled,
			};
		}

		/**
		 * @return {ReactionAssetsUrlData}
		 */
		getReactionAssetsUrl()
		{
			if (!Feature.isReactionsV2Enabled)
			{
				this.#updateAvailableReactions(Object.keys(this.#getReactionsLegacySvgUrl()));

				return { svg: this.#getReactionsLegacySvgUrl(), lottie: this.#getReactionsLegacyLottieUrl() };
			}

			const reactionPack = this.getPackByType(ReactionPack.ALL);

			const png = {};
			const lottie = {};
			reactionPack.forEach((reactionData) => {
				png[reactionData.id] = reactionData.imageUrl;
				lottie[reactionData.id] = reactionData.lottieUrl;
			});

			this.#updateAvailableReactions(Object.keys(png));

			return { png, lottie };
		}

		/**
		 * @return {Set<string>}
		 */
		getAvailableReactions()
		{
			return this.availableReactionIdCollection;
		}

		/**
		 * @param {Array<string>|ReactionPack|{ids:Array<string>}} type
		 * @return {Array<ReactionData>}
		 */
		getPackByType(type)
		{
			return ReactionPack.getPackByReactionIds(type, OrderType.DEFAULT, true, this.#getDefaultReaction());
		}

		/**
		 * @desc Returns the reaction to pin first in the quick row/menu. When the main-reaction
		 * feature is unavailable on the native side, falls back to the pre-feature baseline
		 * ("like"), so the row behaves exactly as before. Otherwise returns the user's main
		 * reaction from the model (falling back to "like").
		 * @return {string}
		 */
		#getDefaultReaction()
		{
			if (!Feature.isDefaultReactionAvailable)
			{
				return ReactionType.like;
			}

			return this.store.getters['applicationModel/getDefaultReaction']() || ReactionType.like;
		}

		/**
		 * @return {ReactionLottieUrlMap}
		 */
		#getReactionsLegacyLottieUrl()
		{
			return {
				[ReactionType.like]: ReactionAssets.getLottieUrl(ReactionType.like),
				[ReactionType.kiss]: ReactionAssets.getLottieUrl(ReactionType.kiss),
				[ReactionType.cry]: ReactionAssets.getLottieUrl(ReactionType.cry),
				[ReactionType.laugh]: ReactionAssets.getLottieUrl(ReactionType.laugh),
				[ReactionType.angry]: ReactionAssets.getLottieUrl(ReactionType.angry),
				[ReactionType.facepalm]: ReactionAssets.getLottieUrl(ReactionType.facepalm),
				[ReactionType.wonder]: ReactionAssets.getLottieUrl(ReactionType.wonder),
			};
		}

		/**
		 * @return {ReactionSvgUrlMap}
		 */
		#getReactionsLegacySvgUrl()
		{
			return {
				[ReactionType.like]: ReactionAssets.getSvgUrl(ReactionType.like),
				[ReactionType.kiss]: ReactionAssets.getSvgUrl(ReactionType.kiss),
				[ReactionType.cry]: ReactionAssets.getSvgUrl(ReactionType.cry),
				[ReactionType.laugh]: ReactionAssets.getSvgUrl(ReactionType.laugh),
				[ReactionType.angry]: ReactionAssets.getSvgUrl(ReactionType.angry),
				[ReactionType.facepalm]: ReactionAssets.getSvgUrl(ReactionType.facepalm),
				[ReactionType.wonder]: ReactionAssets.getSvgUrl(ReactionType.wonder),
			};
		}

		/**
		 * @return {DialogReactionSettingCurrentUserAvatar}
		 */
		getCurrentUserAvatarForReactions()
		{
			const currentUser = this.store.getters['usersModel/getById'](MessengerParams.getUserId());
			if (!currentUser)
			{
				return {
					defaultIconSvg: defaultUserIcon(),
				};
			}

			const avatar = ChatAvatar.createFromDialogId(currentUser.id).getReactionAvatarProps();
			if (Type.isStringFilled(currentUser.avatar))
			{
				return {
					imageUrl: currentUser.avatar,
					avatar,
				};
			}

			return {
				defaultIconSvg: defaultUserIcon(currentUser.color),
				avatar,
			};
		}

		/**
		 * @return {Array<LegacyReactionData>}
		 */
		getLegacyReactions()
		{
			const legacyReactionIds = [
				ReactionType.like,
				ReactionType.kiss,
				ReactionType.laugh,
				ReactionType.wonder,
				ReactionType.cry,
				ReactionType.angry,
				ReactionType.facepalm,
			];

			return legacyReactionIds.map((reactionId) => {
				return {
					id: reactionId,
					testId: `MESSAGE_MENU_REACTION_${String(reactionId).toUpperCase()}`,
					lottieUrl: ReactionAssets.getLottieUrl(reactionId),
					svgUrl: ReactionAssets.getSvgUrl(reactionId),
				};
			});
		}

		/**
		 * @desc Returns the reactions of the message menu. Without a restriction the set is the previous one
		 * and more reactions are available, otherwise only the allowed reactions are offered.
		 * @param {Array<string>|null} [allowedReactionIds=null]
		 * @return {Promise<{ reactions: Array<ReactionData|LegacyReactionData>, isMoreAvailable: boolean }>}
		 */
		async getMessageMenuReactions(allowedReactionIds = null)
		{
			if (!Type.isArray(allowedReactionIds))
			{
				const reactions = Feature.isReactionsV2Enabled
					? await this.getTopReactions()
					: this.getLegacyReactions()
				;

				return { reactions, isMoreAvailable: true };
			}

			const reactions = Feature.isReactionsV2Enabled
				? this.getPackByType(allowedReactionIds)
				: this.getLegacyReactions()
			;

			// getPackByType pins the user's main reaction even when it is not in the requested list
			return {
				reactions: reactions.filter(({ id }) => allowedReactionIds.includes(id)),
				isMoreAvailable: false,
			};
		}

		/**
		 * @return {Promise<Array<ReactionData>>}
		 */
		async getTopReactions()
		{
			try
			{
				const packFromCache = ReactionPack.getCurrentUserFavoritePackFromCache(
					REACTION_MESSAGE_MENU_COUNT,
					true,
					false,
					this.#getDefaultReaction(),
				);
				if (Type.isArrayFilled(packFromCache))
				{
					return packFromCache;
				}

				this.logger.warn('getTopReactions warn, favorites pack is empty, default pack will be used');

				return this.#getQuickFallbackPack();
			}
			catch (error)
			{
				this.logger.error('getTopReactions error, default pack will be used:', error);

				return this.#getQuickFallbackPack();
			}
		}

		/**
		 * @desc Default QUICK pack for the message menu with the main reaction pinned first.
		 * Capped at REACTION_MESSAGE_MENU_COUNT so a main reaction outside QUICK does not
		 * push the row past the menu limit (the pinned primary keeps index 0).
		 * @return {Array<ReactionData>}
		 */
		#getQuickFallbackPack()
		{
			return this.getPackByType(ReactionPack.QUICK).slice(0, REACTION_MESSAGE_MENU_COUNT);
		}

		/**
		 * @desc pre-warming the reaction storage cache via a request to the server
		 * @void
		 */
		prewarmFavoriteReactionsCache()
		{
			ReactionPack.getCurrentUserFavoritePackFromCache(REACTION_MESSAGE_MENU_COUNT);
		}

		/**
		 * @param {Array<string>} reactionIdList
		 */
		#updateAvailableReactions(reactionIdList)
		{
			this.availableReactionIdCollection = new Set([...this.availableReactionIdCollection, ...reactionIdList]);

			this.logger.log('updateAvailableReactions is updated', [...this.availableReactionIdCollection]);
		}
	}

	module.exports = {
		ReactionAssetsManager,
	};
});
