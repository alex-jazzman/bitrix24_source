/**
 * @module im/messenger/lib/element/dialog/message/base
 */
jn.define('im/messenger/lib/element/dialog/message/base', (require, exports, module) => {
	const { Type } = require('type');
	const { Loc } = require('im/messenger/loc');
	const { Icon } = require('assets/icons');
	const AppTheme = require('apptheme');
	const { Color } = require('tokens');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const {
		OwnMessageStatus,
		BotCode,
		BotType,
		DialogType,
		isManualSendError,
		MessageType,
	} = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { parser } = require('im/messenger/lib/parser');
	const { defaultUserIcon } = require('im/messenger/assets/common');
	const { ColorUtils } = require('im/messenger/lib/utils');
	const {
		UserColor,
		UserType,
	} = require('im/messenger/const');
	const { Feature } = require('im/messenger/lib/feature');
	const { DeveloperSettings } = require('im/messenger/lib/dev/settings');
	const { AiAnimation } = require('im/messenger/lib/element/dialog/message/element/ai-animation/ai-animation');
	const { Attach } = require('im/messenger/lib/element/dialog/message/element/attach/attach');
	const { Keyboard } = require('im/messenger/lib/element/dialog/message/element/keyboard/keyboard');
	const { CommentInfo } = require('im/messenger/lib/element/dialog/message/element/comment-info/comment-info');
	const { MessageHelper } = require('im/messenger/lib/helper');
	const { UserPermission } = require('im/messenger/lib/permission-manager');
	const { ReactionAssetsManager } = require('im/messenger/lib/reaction-assets-manager');

	const { ChatTitle } = require('im/messenger/lib/element/chat-title');
	const { ChatAvatar } = require('im/messenger/lib/element/chat-avatar');

	const MessageAlign = Object.freeze({
		center: 'center',
	});

	const MessageTextAlign = Object.freeze({
		center: 'center',
		left: 'left',
		right: 'right',
	});

	/**
	 * @class Message
	 */
	class Message
	{
		/** @type {AiAnimationMessageData|null} */
		#aiTaskAnimation = null;

		/** @type {CopilotAiGlowData|null} */
		#assignedAiAnimation = null;

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions | {}} options
		 */
		constructor(modelMessage, options = {})
		{
			this.type = this.getType();

			this.id = '';
			this.authorId = null;
			this.title = {};
			this.username = '';
			this.isSystemStyled = false;
			/** @deprecated use to this.avatar {AvatarDetail} */
			this.avatarUrl = '';
			this.avatar = null;
			this.me = false;
			this.time = '';
			this.read = true;
			this.showReaction = true;
			this.canBeQuoted = true;
			this.canBeChecked = true;
			this.align = null;
			this.status = null;
			this.statusText = '';
			this.forwardText = '';
			this.loadText = '';
			this.isBackgroundWide = false;
			this.style = {
				textAlign: MessageTextAlign.left,
				isBackgroundOn: true,
				roundedCorners: true,
			};
			this.reactions = [];
			this.showAvatar = false;
			this.showAvatarsInReaction = true;

			/** @type {MessageRichLink || null} */
			this.richLink = null;

			this.attach = [];
			this.keyboard = [];

			this.showUsername = true;
			// TODO change user color for message
			/** @deprecated use to this.avatar {AvatarDetail} */
			this.userColor = UserColor.default;
			this.isAuthorBottomMessage = false;
			this.isAuthorTopMessage = false;

			this.commentInfo = null;
			this.showThreadButton = false;
			this.message = [];
			this.testId = '';
			this.dialogCode = options.dialogCode || '';

			this.#defineAiAnimation();

			this
				.setId(modelMessage.id)
				.setTestId(modelMessage.id)
				.setSystemStyleIfNeeded(modelMessage)
				.setAuthorId(modelMessage.authorId)
				.setTitle(modelMessage)
				.setUsername(modelMessage.authorId)
				.setAvatar(modelMessage.authorId, modelMessage.chatId, modelMessage.id)
				.setUserColor(modelMessage.authorId)
				.setMe(modelMessage.authorId)
				.setTime(modelMessage.date)
				.setStatus(modelMessage)
				.setStatusText(modelMessage)
				.setForwardText(modelMessage)
				.setReactions(modelMessage.reactions)
				.setShowAvatarsInReaction(String(modelMessage.id), options)
				.setShowUsername(modelMessage, options.showUsername)
				.setShowAvatar(modelMessage, options.showAvatar)
				.setFontColor(options.fontColor)
				.setIsBackgroundOn(options.isBackgroundOn)
				.setShowReaction(modelMessage, options.showReaction)
				.setCanBeQuoted(options.canBeQuoted)
				.setCanBeChecked(options.canBeChecked)
				.setRoundedCorners(true)
				.setMarginTop(options.marginTop)
				.setMarginBottom(options.marginBottom)
				.setAttach(modelMessage)
				.setKeyboard(modelMessage)
				.setCommentInfo(modelMessage, Boolean(options.showCommentInfo), options.threadFlagsByChatId)
				.setQuoteContentStyle(modelMessage)
				.setAiTaskAnimation(modelMessage)
			;
		}

		/**
		 * @return {DialogWidgetItem}
		 */
		toDialogWidgetItem()
		{
			return {
				aiAnimation: this.aiAnimation,
				align: this.align,
				attach: this.attach,
				authorId: this.authorId,
				avatar: this.avatar,
				avatarUrl: this.avatarUrl,
				canBeChecked: this.canBeChecked,
				canBeQuoted: this.canBeQuoted,
				commentInfo: this.commentInfo,
				forwardText: this.forwardText,
				id: this.id,
				isAuthorBottomMessage: this.isAuthorBottomMessage,
				isAuthorTopMessage: this.isAuthorTopMessage,
				isBackgroundWide: this.isBackgroundWide,
				keyboard: this.keyboard,
				loadText: this.loadText,
				me: this.me,
				message: this.message,
				reactions: this.reactions,
				read: this.read,
				richLink: this.richLink,
				showAvatar: this.showAvatar,
				showAvatarsInReaction: this.showAvatarsInReaction,
				showReaction: this.showReaction,
				showThreadButton: this.showThreadButton,
				showUsername: this.showUsername,
				status: this.status,
				statusText: this.statusText,
				style: this.style,
				testId: this.testId,
				time: this.time,
				title: this.title,
				type: this.type,
				userColor: this.userColor,
				username: this.username,
			};
		}

		/**
		 * @abstract
		 * @return {string}
		 */
		getType()
		{
			throw new Error('Message: getType() must be override in subclass.');
		}

		/**
		 * @return {MessagesModelState}
		 */
		getModelMessage()
		{
			return serviceLocator.get('core').getStore().getters['messagesModel/getById'](this.id);
		}

		/**
		 * @return {Array<FilesModelState>}
		 */
		getModelFiles()
		{
			return serviceLocator.get('core').getStore().getters['filesModel/getListByMessageId'](this.id) || [];
		}

		/**
		 * @desc One message-level field with two independent sources: the AI-task indication, built
		 *       here out of visualState for every message type, and the copilot generation glow,
		 *       assigned by CopilotBlockMessage from message params. The field carries a single value,
		 *       so a running AI-task operation wins and the glow is what the field falls back to.
		 *       The pair is defined on the instance and not in the class body on purpose: MessageRenderer
		 *       pushes a message to the native view only when isEqual() tells the rebuilt message from
		 *       the cached one, and that walks own enumerable keys, so a prototype accessor would hide
		 *       every frame of both sources from the update.
		 */
		#defineAiAnimation()
		{
			Object.defineProperty(this, 'aiAnimation', {
				enumerable: true,
				configurable: true,
				/** @return {AiAnimationMessageData|CopilotAiGlowData|null} */
				get: () => this.#aiTaskAnimation ?? this.#assignedAiAnimation,
				/** @param {CopilotAiGlowData|null} value */
				set: (value) => {
					this.#assignedAiAnimation = value ?? null;
				},
			});
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @return {Message}
		 */
		setAiTaskAnimation(modelMessage)
		{
			this.#aiTaskAnimation = AiAnimation.createByMessageModel(modelMessage);

			return this;
		}

		setId(id)
		{
			if (
				!Type.isUndefined(id)
				&& (
					Type.isNumber(id)
					|| Type.isString(id)
				)
			)
			{
				this.id = id.toString();

				return this;
			}

			return this;
		}

		setAuthorId(id)
		{
			if (Type.isNumber(id))
			{
				this.authorId = id;

				return this;
			}

			return this;
		}

		setTestId(id)
		{
			if (
				!Type.isUndefined(id)
				&& (
					Type.isNumber(id)
					|| Type.isString(id)
				)
			)
			{
				this.testId = `DIALOG_MESSAGE_${id.toString()}`;

				return this;
			}

			return this;
		}

		setTitle(modelMessage)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			const authorId = modelMessage.authorId;
			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](authorId);
			if (!user)
			{
				return this;
			}

			const username = user.name ?? '';

			this.title = {
				text: username,
			};

			if (user.type === UserType.collaber)
			{
				this.title.color = Color.collabAccentPrimaryAlt.toHex();
			}

			if (user.type === UserType.extranet)
			{
				this.title.color = Color.accentMainWarning.toHex();
			}

			const botStyle = this.getTitleBotStyle(user);
			if (botStyle)
			{
				this.title.color = botStyle.color;
				this.title.leftIcon = botStyle.icon;
				this.title.leftIconColor = botStyle.color;

				return this;
			}

			const hasVacation = serviceLocator.get('core').getStore().getters['usersModel/hasVacation'](authorId);
			if (hasVacation)
			{
				this.title.leftIcon = Icon.SMALL_VACATION.getIconName();
				this.title.leftIconColor = Color.accentMainSuccess.toHex();

				return this;
			}

			const hasBirthday = serviceLocator.get('core').getStore().getters['usersModel/hasBirthday'](authorId);
			if (hasBirthday)
			{
				this.title.leftIcon = Icon.SMALL_GIFT.getIconName();
				this.title.leftIconColor = Color.accentSoftElementGreen.toHex();

				return this;
			}

			return this;
		}

		/**
		 * @param {UsersModelState} user
		 * @return {?{icon: string, color: string}}
		 */
		getTitleBotStyle(user)
		{
			if (!user?.bot)
			{
				return null;
			}

			if ([BotCode.copilot, BotCode.aiAssistant].includes(user.botData?.code))
			{
				return null;
			}

			if (user.network === true)
			{
				return {
					icon: Icon.SMALL_EARTH.getIconName(),
					color: Color.accentSoftElementGreen.toHex(),
				};
			}

			if (user.botData?.type === BotType.support24)
			{
				return {
					icon: Icon.SMALL_DIGITS_24.getIconName(),
					color: Color.accentMainLink.toHex(),
				};
			}

			return {
				icon: Icon.SMALL_ROBOT.getIconName(),
				color: Color.accentSoftElementViolet.toHex(),
			};
		}

		/**
		 * @deprecated use setTitle instead
		 * @param authorId
		 * @return {Message}
		 */
		setUsername(authorId)
		{
			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](authorId);

			this.username = (user && user.name) ? user.name : '';

			return this;
		}

		/**
		 * @param {number|string} authorId
		 * @param {string} chatId - for a get avatar copilot role for the current message
		 * @param {string} messageId - for a get avatar copilot role for the current message
		 * @void
		 */
		setAvatar(authorId, chatId, messageId)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](authorId);
			this.avatarUrl = user?.avatar ?? '';
			this.setAvatarDetail(user, chatId, messageId);

			return this;
		}

		/**
		 * @param {UsersModelState|null} user
		 * @param {string} chatId - for a get avatar copilot role for the current message
		 * @param {string} messageId - for a get avatar copilot role for the current message
		 * @void
		 */
		setAvatarDetail(user, chatId, messageId)
		{
			if (Type.isNil(user))
			{
				this.avatar = null;
			}
			else
			{
				this.avatar = ChatAvatar.createFromDialogId(user.id, { chatId, messageId }).getMessageAvatarProps();
			}
		}

		/**
		 * @deprecated use to AvatarDetail
		 */
		setUserColor(authorId)
		{
			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](authorId);

			this.userColor = user?.color ?? UserColor.default;

			if (user?.type === UserType.extranet)
			{
				this.userColor = Color.accentMainWarning.toHex();
			}

			return this;
		}

		/**
		 * @desc set data uri avatar
		 * @rules :
		 * showAvatar = false and avatarUrl = null - don't show avatar, don't show space
		 * showAvatar = false and avatarUrl = "" | "http://" - don't show avatar, add space
		 * showAvatar = true and avatarUrl = "" | "http://" - show avatar, add space
		 */
		setAvatarUri(value)
		{
			if (this.isSystemStyled)
			{
				return;
			}

			this.avatarUrl = value;
			if (Type.isObject(this.avatar))
			{
				this.avatar.uri = value;
			}
		}

		setMe(authorId)
		{
			if (!Type.isNumber(authorId))
			{
				return this;
			}

			this.me = authorId === MessengerParams.getUserId();

			return this;
		}

		setRead(isRead)
		{
			if (!Type.isBoolean(isRead))
			{
				return this;
			}

			this.read = isRead;

			return this;
		}

		setMessage(text = '', options = {})
		{
			let messageText = text;
			const modelMessage = serviceLocator.get('core').getStore().getters['messagesModel/getById'](this.id);

			if (
				Feature.isDevelopmentEnvironment
				&& DeveloperSettings.getSettingValue('showMessageId')
				&& modelMessage.id
			)
			{
				const messageId = modelMessage.id || modelMessage.templateId;
				const previousId = modelMessage.previousId;
				const nextId = modelMessage.nextId;
				messageText += `\n\n[[b]previousId:[/b] ${previousId}]`;
				messageText += `\n[[b]id:[/b] ${messageId}]`;
				messageText += `\n[[b]nextId:[/b] ${nextId}]`;
			}

			const message = parser.decodeMessageFromText(messageText, {
				...options,
				messageId: this.id,
				dialogCode: this.dialogCode,
			});

			// Drop a trailing whitespace-only text node for media/sticker replies only.
			// getQuoteText leaves a newline after a reply quote; when the message has no text of its own
			// it becomes an empty node (extra height) and breaks native bare-quote detection for stickers.
			const isMediaOrStickerReply = (
				Type.isPlainObject(modelMessage)
				&& Boolean(modelMessage.params?.replyId)
				&& (
					Type.isArrayFilled(modelMessage.files)
					|| Type.isPlainObject(modelMessage.stickerParams)
				)
			);
			while (
				isMediaOrStickerReply
				&& message.length > 1
				&& message[message.length - 1]?.type === 'text'
				&& !(message[message.length - 1].text || '').trim()
			)
			{
				message.pop();
			}

			if (Type.isArrayFilled(message))
			{
				this.message = message;
			}
		}

		setTime(date)
		{
			if (!Type.isDate(date))
			{
				return this;
			}

			if (Number.isNaN(date))
			{
				this.time = '--:--';

				return this;
			}

			this.time = DateFormatter.getShortTime(date);

			return this;
		}

		/**
		 * @param {ReactionsModelState} reactionsList
		 */
		setReactions(reactionsList)
		{
			const colorUtils = new ColorUtils();
			if (!reactionsList)
			{
				this.reactions = [];

				return this;
			}
			const availableReactionCollection = ReactionAssetsManager.getInstance().getAvailableReactions();
			const reactions = [];
			[...availableReactionCollection].forEach((reactionType) => {
				if (!reactionsList.reactionCounters[reactionType])
				{
					return;
				}

				const reaction = {
					id: reactionType,
					testId: `REACTION_${reactionType.toUpperCase()}`,
					counter: reactionsList.reactionCounters[reactionType],
					meLiked: reactionsList.ownReactions.has(reactionType),
				};

				if (reactionsList.reactionUsers.has(reactionType))
				{
					reaction.users = reactionsList.reactionUsers
						.get(reactionType)
						.map((userId) => {
							const userModel = serviceLocator.get('core').getStore().getters['usersModel/getById'](userId);

							const result = {
								isCurrentUser: userId === MessengerParams.getUserId(),
							};

							if (!userModel)
							{
								return result;
							}

							const chatAvatar = ChatAvatar.createFromDialogId(userModel.id);
							result.avatar = chatAvatar.getReactionAvatarProps();
							if (userModel.avatar !== '')
							{
								/** @deprecated */
								result.imageUrl = userModel.avatar;

								return result;
							}

							const color = Type.isStringFilled(chatAvatar.getColor())
								? chatAvatar.getColor()
								: colorUtils.getColorByNumber(userModel.id)
							;

							result.defaultIconSvg = defaultUserIcon(color);

							return result;
						})
					;
				}

				reactions.push(reaction);
			})
			;

			this.reactions = reactions;

			return this;
		}

		/**
		 *
		 * @param {string} messageId
		 * @param {CreateMessageOptions|{}} options
		 * @return {Message}
		 */
		setShowAvatarsInReaction(messageId, options)
		{
			if (Type.isBoolean(options.showAvatarsInReaction))
			{
				this.showAvatarsInReaction = options.showAvatarsInReaction;
			}

			if (options.initialPostMessageId === messageId)
			{
				this.showAvatarsInReaction = false;
			}

			return this;
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {boolean} showCommentInfo
		 * @param {?Map<number, ThreadFlags>} threadFlagsByChatId the thread signs of the pass of the converter
		 */
		setCommentInfo(modelMessage, showCommentInfo, threadFlagsByChatId = null)
		{
			if (!showCommentInfo)
			{
				return this;
			}

			const commentInfoElement = CommentInfo.createByMessagesModel({
				messageId: modelMessage.id,
				channelId: modelMessage.chatId,
				threadFlagsByChatId,
			});

			const commentInfo = commentInfoElement.toMessageFormat();
			if (commentInfo)
			{
				this.commentInfo = commentInfo;

				return this;
			}

			// AC-003: where the plate is absent, the entry into a thread is the native chip beside
			// the time - native draws it by `showThreadButton && commentInfo == nil`
			this.showThreadButton = commentInfoElement.showsThreadButton();

			return this;
		}

		setAttach(modelMessage)
		{
			if (Type.isArrayFilled(modelMessage.attach))
			{
				this.attach = Attach
					.createByMessagesModelAttach(modelMessage.attach, {
						isSystemStyled: this.isSystemStyled,
					})
					.toMessageFormat()
				;
			}

			return this;
		}

		setKeyboard(modelMessage)
		{
			if (Type.isArrayFilled(modelMessage.keyboard))
			{
				this.keyboard = Keyboard
					.createByMessagesModelKeyboard(modelMessage.keyboard, {
						isSystemStyled: this.isSystemStyled,
					})
					.toMessageFormat()
				;
			}

			return this;
		}

		setShowUsername(modelMessage, shouldShowUserName)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			const isYourMessage = modelMessage.authorId === serviceLocator.get('core').getUserId();
			if (isYourMessage)
			{
				this.showUsername = false;
			}

			if (Type.isBoolean(shouldShowUserName))
			{
				this.showUsername = shouldShowUserName;

				return this;
			}

			return this;
		}

		setShowAvatar(modelMessage, shouldShowAvatar)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			if (!modelMessage?.authorId)
			{
				return this;
			}

			const isYourMessage = modelMessage.authorId === serviceLocator.get('core').getUserId();
			if (isYourMessage)
			{
				this.showAvatar = false;

				return this;
			}

			if (Type.isBoolean(shouldShowAvatar))
			{
				this.showAvatar = shouldShowAvatar;

				return this;
			}

			return this;
		}

		setShowAvatarForce(shouldShowAvatar)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			if (Type.isBoolean(shouldShowAvatar))
			{
				this.showAvatar = shouldShowAvatar;

				return this;
			}

			return this;
		}

		/**
		 * @param {MessagesModelState|null} modelMessage
		 * @param {?boolean} shouldShowReaction
		 */
		setShowReaction(modelMessage, shouldShowReaction)
		{
			if (Type.isBoolean(shouldShowReaction))
			{
				this.showReaction = shouldShowReaction;

				return this;
			}

			if (Type.isNil(modelMessage))
			{
				return this;
			}

			const messageHelper = MessageHelper.createById(modelMessage?.id);
			if (messageHelper?.isTemplateId)
			{
				this.showReaction = false;

				return this;
			}

			if (messageHelper?.isBot)
			{
				const userModel = serviceLocator.get('core')
					.getStore()
					.getters['usersModel/getById'](modelMessage.authorId);
				const canBotSetReactions = !Type.isNull(userModel) && UserPermission.canBotSetReactions(userModel);
				this.showReaction = canBotSetReactions;
			}

			return this;
		}

		setFontColor(color)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			if (!Type.isStringFilled(color))
			{
				return this;
			}

			this.style.fontColor = color;

			return this;
		}

		setIsBackgroundOn(isBackgroundOn)
		{
			if (this.isSystemStyled)
			{
				return this;
			}

			if (!Type.isBoolean(isBackgroundOn))
			{
				return this;
			}

			this.style.isBackgroundOn = isBackgroundOn;

			return this;
		}

		setBackgroundColor(color)
		{
			if (!Type.isString(color))
			{
				return this;
			}

			this.style.backgroundColor = color;

			return this;
		}

		setCanBeQuoted(canBeQuoted)
		{
			if (!Type.isBoolean(canBeQuoted))
			{
				return this;
			}

			this.canBeQuoted = canBeQuoted;

			return this;
		}

		setCanBeChecked(canBeChecked)
		{
			if (this.status === OwnMessageStatus.error)
			{
				this.canBeChecked = false;

				return this;
			}

			if (!Type.isBoolean(canBeChecked))
			{
				return this;
			}

			this.canBeChecked = canBeChecked;

			return this;
		}

		setMessageAlign(align)
		{
			const availableAlign = [
				MessageAlign.center,
			];

			if (availableAlign.includes(align))
			{
				this.align = align;
			}

			return this;
		}

		setTextAlign(align)
		{
			const availableTextAlign = [
				MessageTextAlign.center,
				MessageTextAlign.left,
				MessageTextAlign.right,
			];

			if (availableTextAlign.includes(align))
			{
				this.style.textAlign = align;
			}

			return this;
		}

		setIsBackgroundWide(isWide)
		{
			if (Type.isBoolean(isWide))
			{
				this.style.isBackgroundWide = isWide;
			}

			return this;
		}

		setRoundedCorners(shouldRoundCorners)
		{
			if (Type.isBoolean(shouldRoundCorners))
			{
				this.style.roundedCorners = shouldRoundCorners;
			}

			return this;
		}

		setMarginTop(px = 4)
		{
			if (Type.isNumber(px))
			{
				this.style.marginTop = px;
			}

			return this;
		}

		setMarginBottom(px = 4)
		{
			if (Type.isNumber(px))
			{
				this.style.marginBottom = px;
			}

			return this;
		}

		setStatus(modelMessage)
		{
			if (modelMessage.authorId !== serviceLocator.get('core').getUserId())
			{
				return this;
			}

			if (modelMessage.sending)
			{
				if (Type.isBoolean(modelMessage.error) && modelMessage.error && modelMessage.sending)
				{
					const dateSend = Type.isDate(modelMessage.date) ? modelMessage.date : new Date();
					const dateThreeDayAgo = new Date();
					dateThreeDayAgo.setDate(dateThreeDayAgo.getDate() - 3);

					const isWaitExpired = dateSend.getTime() < dateThreeDayAgo.getTime();
					const isServerError = isManualSendError(modelMessage.errorReason);
					this.status = (isWaitExpired || isServerError) ? OwnMessageStatus.error : OwnMessageStatus.sending;

					return this;
				}

				this.status = OwnMessageStatus.sending;
			}
			else if (modelMessage.viewedByOthers)
			{
				this.status = OwnMessageStatus.viewed;
			}
			else
			{
				this.status = OwnMessageStatus.sent;
			}

			return this;
		}

		setStatusText(modelMessage)
		{
			if (!modelMessage.params || !modelMessage.params.IS_EDITED)
			{
				return this;
			}

			if (modelMessage.params.IS_EDITED === 'Y')
			{
				this.statusText = Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_EDITED');
			}

			return this;
		}

		/**
		 *
		 * @param {MessagesModelState} modelMessage
		 * @return {Message}
		 */
		setForwardText(modelMessage)
		{
			const { forward } = modelMessage;

			if (!forward || !forward.id)
			{
				return this;
			}

			const authorId = forward.userId;
			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](authorId);

			if (!forward.userId || !user)
			{
				// forward system message
				this.forwardText = Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_SYSTEM');

				return this;
			}

			const userName = user.name || user.lastName || user.firstName;

			// by parentChatId, not by chatType: a thread and the comments of a channel share the type
			// 'comment', so branching by type would swap the two captions
			if (forward.parentChatId > 0)
			{
				this.forwardText = this.getDiscussionForwardText(forward, userName);

				return this;
			}

			if ([DialogType.openChannel, DialogType.generalChannel].includes(forward.chatType))
			{
				this.forwardText = Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_CHANNEL')
					.replace('#USER_NAME#', userName)
					.replace('#CHANNEL_NAME#', forward.chatTitle)
				;

				return this;
			}

			if (forward.chatType === DialogType.channel)
			{
				const channelDescription = ChatTitle.getChatDescriptionByDialogType(forward.chatType);
				this.forwardText = Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_CHANNEL')
					.replace('#USER_NAME#', userName)
					.replace('#CHANNEL_NAME#', channelDescription)
				;

				return this;
			}

			this.forwardText = Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_MSGVER_1')
				.replace('#USER_NAME#', userName)
			;

			return this;
		}

		/**
		 * @desc Caption of a fragment forwarded from a discussion - a reply in a thread or a comment of
		 *       a channel. Without the name of the parent the caption still speaks the language of its
		 *       source; a parent of an unknown kind, a deleted chat among them, has no language of its
		 *       own and keeps the generic caption.
		 * @param {MessagesModelState['forward']} forward
		 * @param {string} userName
		 * @return {string}
		 */
		getDiscussionForwardText(forward, userName)
		{
			if (!forward.chatTitle && !Type.isStringFilled(forward.parentChatType))
			{
				return Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_DISCUSSION', {
					'#USER_NAME#': userName,
				});
			}

			const isChannelParent = [DialogType.channel, DialogType.openChannel, DialogType.generalChannel]
				.includes(forward.parentChatType)
			;

			if (!forward.chatTitle)
			{
				const namelessPhrase = isChannelParent
					? 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_COMMENTS_NO_NAME'
					: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_THREAD_NO_NAME'
				;

				return Loc.getMessage(namelessPhrase, {
					'#USER_NAME#': userName,
				});
			}

			const discussionPhrase = isChannelParent
				? 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_COMMENTS'
				: 'IMMOBILE_ELEMENT_DIALOG_MESSAGE_FORWARD_THREAD'
			;

			return Loc.getMessage(discussionPhrase, {
				'#USER_NAME#': userName,
				'#CHAT_NAME#': forward.chatTitle,
			});
		}

		/**
		 * @desc Set load message text ( before progress )
		 */
		setLoadText()
		{
			if (!Type.isStringFilled(this.loadText) && this.status === OwnMessageStatus.sending)
			{
				this.loadText = Loc.getMessage('IMMOBILE_ELEMENT_DIALOG_MESSAGE_PROCESSING_MSGVER_1');
			}
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @return {Message}
		 */
		setSystemStyleIfNeeded(modelMessage)
		{
			if (!Feature.isSystemMessageStyleSupported)
			{
				return this;
			}

			if (modelMessage.authorId === 0)
			{
				this.setSystemStyle();
			}

			return this;
		}

		/**
		 * @return {Message}
		 */
		setSystemStyle()
		{
			this.isSystemStyled = true;

			this.showUsername = false;
			this.title = {};
			this.avatarUrl = null;
			this.setIsBackgroundOn(true);
			this.setBackgroundColor(Color.chatOverallMessageTech.toHex());
			this.setFontColor(Color.base1.toHex());
			this.setShowAvatarForce(false);
			this.setAvatarUri(null);

			this.style.message = {
				fontColor: Color.base1.toHex(),
				linkColor: Color.accentMainPrimary.toHex(),
				quoteColor: Color.base2.toHex(),
				mentionColor: Color.accentMainPrimary.toHex(),
				timeColor: Color.chatOtherBase1_1.toHex(),
				linkUnderlined: false,
				backgroundQuoteColor: Color.chatOverallMessageTech.toHex(),
				quoteExpandIconColor: Color.chatMyBase1_2.toHex(),
			};

			return this;
		}

		/**
		 * Frosted (bubble-less) reply quote: sticker/emoji/round-video/gallery and
		 * standalone media without a caption render without a bubble, so their quote
		 * uses the frosted tone (translucent tech background + base text). In-bubble
		 * replies keep the native per-context tone.
		 * @param {MessagesModelState} modelMessage
		 * @return {Message}
		 */
		setQuoteContentStyle(modelMessage)
		{
			if (this.isSystemStyled || !modelMessage.params?.replyId || !this.isBubblelessReply(modelMessage))
			{
				return this;
			}

			this.style.message = {
				...(this.style.message || {}),
				backgroundQuoteColor: Color.chatOverallMessageTech.toHex(),
				quoteColor: Color.base1.toHex(),
			};

			return this;
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @return {boolean}
		 */
		isBubblelessReply(modelMessage)
		{
			const bubblelessTypes = [
				MessageType.sticker,
				MessageType.emojiOnly,
				MessageType.videoNote,
				MessageType.mediaGallery,
			];

			if (bubblelessTypes.includes(this.type))
			{
				return true;
			}

			// Real caption without the leading synthetic reply-quote block prepended by validateQuote,
			// otherwise any media reply looks captioned and keeps the in-bubble tone.
			const caption = MessageHelper.createByModel(modelMessage)?.getTextWithoutLeadingReplyQuote();

			return (this.type === MessageType.image || this.type === MessageType.video)
				&& !Type.isStringFilled(caption);
		}

		setAuthorBottomMessage(value)
		{
			if (this.isSystemStyled)
			{
				return;
			}

			this.isAuthorBottomMessage = value;
		}

		setAuthorTopMessage(value)
		{
			if (this.isSystemStyled)
			{
				return;
			}
			this.isAuthorTopMessage = value;
		}

		setUserNameColor(authorId)
		{
			this.style.userNameColor = AppTheme.colors.chatMyPrimary1;

			const user = serviceLocator.get('core').getStore().getters['usersModel/getById'](authorId);
			const isCopilot = user.bot && user.botData?.code === BotCode.copilot;
			if (isCopilot)
			{
				this.style.userNameColor = AppTheme.colors.accentMainCopilot;
			}
		}
	}

	module.exports = {
		Message,
		MessageAlign,
		MessageTextAlign,
	};
});
