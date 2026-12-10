/**
 * @module im/messenger/provider/services/analytics/src/message-menu
 */
jn.define('im/messenger/provider/services/analytics/src/message-menu', (require, exports, module) => {
	const { Type } = require('type');
	const { AnalyticsEvent } = require('analytics');
	const { Analytics, MessageMenuActionType, DialogType } = require('im/messenger/const');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { MessageHelper } = require('im/messenger/lib/helper');
	const { Feature } = require('im/messenger/lib/feature');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');

	const actionIdByEventIdCollection = {
		[MessageMenuActionType.reply]: Analytics.Event.clickReply,
		[MessageMenuActionType.mark]: Analytics.Event.seeLater,
		[MessageMenuActionType.copy]: Analytics.Event.copyMessage,
		[MessageMenuActionType.copyLink]: Analytics.Event.copyLink,
		[MessageMenuActionType.multiselect]: Analytics.Event.select,
		[MessageMenuActionType.edit]: Analytics.Event.clickEdit,
		[MessageMenuActionType.create]: Analytics.Event.clickCreate,
		[MessageMenuActionType.forward]: Analytics.Event.clickShare,
		[MessageMenuActionType.askCopilot]: Analytics.Event.askCopilot,
		[MessageMenuActionType.feedback]: Analytics.Event.addFeedback,
		[MessageMenuActionType.createTask]: Analytics.Event.clickCreateTask,
		[MessageMenuActionType.createAiTask]: Analytics.Event.clickCreateAiTask,
		[MessageMenuActionType.createEvent]: Analytics.Event.clickCreateEvent,
	};

	class MessageMenu
	{
		constructor()
		{
			/**
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
			this.logger = getLoggerWithContext('analytics-service', this);
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendMessageViewsClick(dialogId)
		{
			try
			{
				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (Type.isNil(dialog))
				{
					return;
				}

				new AnalyticsEvent()
					.setTool(Analytics.Tool.im)
					.setCategory(AnalyticsHelper.getCategoryByChat(dialog))
					.setEvent(Analytics.Event.clickMessageViews)
					.setSection(Analytics.Section.chatWindow)
					.setSubSection(Analytics.SubSection.contextMenu)
					.setP1(AnalyticsHelper.getP1ByDialog(dialog))
					.setP2(AnalyticsHelper.getP2ByUserType())
					.send()
				;
			}
			catch (error)
			{
				this.logger.error('sendMessageViewsClick error', error);
			}
		}

		/**
		 * @param {string} messageId
		 * @param {SendMessageMenuCommonAnalyticsParams} params
		 */
		sendMessageMenuCommonTap(messageId, params)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](params.dialogId);
			if (!dialogModel)
			{
				return;
			}

			const category = AnalyticsHelper.getCategoryByChat(dialogModel);
			const event = actionIdByEventIdCollection[params.actionId];
			const p1 = AnalyticsHelper.getP1ByDialog(dialogModel);

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(event)
				.setSection(Analytics.Section.chatWindow)
				.setSubSection(Analytics.SubSection.contextMenu)
				.setP1(p1)
			;

			if (params.isNestedSection)
			{
				analytics.setElement(Analytics.Element.more);
			}

			analytics.send();
		}

		/**
		 * @param {string} messageId
		 * @param {SendMessageMenuCommonAnalyticsParams} params
		 */
		sendMessageMenuForwardTap(messageId, params)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](params.dialogId);
			if (!dialogModel)
			{
				return;
			}

			const category = AnalyticsHelper.getCategoryByChat(dialogModel);
			const event = actionIdByEventIdCollection[params.actionId];
			const p1 = AnalyticsHelper.getP1ByDialog(dialogModel);

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(event)
				.setSection(Analytics.Section.chatWindow)
				.setSubSection(Analytics.SubSection.contextMenu)
				.setP1(p1)
				.setP2(AnalyticsHelper.getP2ByUserType())
				;

			if (params.isNestedSection)
			{
				analytics.setElement(Analytics.Element.more);
			}

			analytics.send();
		}

		/**
		 * @param {string} messageId
		 * @param {SendMessageMenuCommonAnalyticsParams} params
		 */
		sendMessageMenuFeedbackTap(messageId, params)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](params.dialogId);
			if (!dialogModel)
			{
				return;
			}

			const category = AnalyticsHelper.getCategoryByChat(dialogModel);

			const event = actionIdByEventIdCollection[params.actionId];
			const p1 = AnalyticsHelper.getP1ByDialog(dialogModel);

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(event)
				.setSection(AnalyticsHelper.getFolderSectionCode())
				.setSubSection(Analytics.SubSection.contextMenu)
				.setP1(p1)
				;

			if (params.isNestedSection)
			{
				analytics.setElement(Analytics.Element.more);
			}

			if (dialogModel.type === DialogType.copilot && !Feature.isBitrixGptV2Enabled && category !== Analytics.Category.project)
			{
				this.#setCopilotAnalyticsParams(analytics, params.dialogId);
			}

			analytics.send();
		}

		/**
		 * @param {string} messageId
		 * @param {SendMessageMenuCommonAnalyticsParams} params
		 */
		sendMessageMenuCopyTap(messageId, params)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](params.dialogId);
			if (!dialogModel)
			{
				return;
			}

			const messageHelper = MessageHelper.createById(messageId);
			if (Type.isNull(messageHelper))
			{
				return;
			}

			const category = AnalyticsHelper.getCategoryByChat(dialogModel);
			const event = actionIdByEventIdCollection[params.actionId];
			const type = messageHelper.getComponentId();
			const p1 = AnalyticsHelper.getP1ByDialog(dialogModel);

			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(event)
				.setType(type)
				.setSection(Analytics.Section.chatWindow)
				.setSubSection(Analytics.SubSection.contextMenu)
				.setP1(p1)
				;

			if (params.isNestedSection)
			{
				analytics.setElement(Analytics.Element.more);
			}

			if (dialogModel.type === DialogType.copilot)
			{
				if (!Feature.isBitrixGptV2Enabled && category !== Analytics.Category.project)
				{
					this.#setCopilotAnalyticsParams(analytics, params.dialogId);
				}
				analytics.setSection(AnalyticsHelper.getFolderSectionCode());
			}

			analytics.send();
		}

		/**
		 * @param {string} messageId
		 * @param {SendMessageMenuCommonAnalyticsParams} params
		 */
		sendMessageMenuCreateActionTap(messageId, params)
		{
			const dialogModel = this.store.getters['dialoguesModel/getById'](params.dialogId);
			if (!dialogModel)
			{
				return;
			}
			const event = actionIdByEventIdCollection[params.actionId];

			// The AI task starts on the value web already reports for this menu. The two older events
			// keep from_context_menu: realigning them would split their collected series in two.
			const subSection = params.actionId === MessageMenuActionType.createAiTask
				? Analytics.SubSection.contextMenu
				: Analytics.SubSection.fromContextMenu
			;

			const category = AnalyticsHelper.getCategoryByChat(dialogModel);
			const analytics = new AnalyticsEvent()
				.setTool(Analytics.Tool.im)
				.setCategory(category)
				.setEvent(event)
				.setSection(Analytics.Section.chatWindow)
				.setSubSection(subSection)
				.setP1(AnalyticsHelper.getP1ByDialog(dialogModel))
				.setP2(AnalyticsHelper.getP2ByUserType());

			if (params.isNestedSection)
			{
				analytics.setElement(Analytics.Element.more);
			}

			analytics.send();
		}

		/**
		 * @param {AnalyticsEvent} analytics
		 * @param {string} dialogId
		 */
		#setCopilotAnalyticsParams(analytics, dialogId)
		{
			const copilotMainRole = this.store.getters['dialoguesModel/copilotModel/getMainRoleByDialogId'](dialogId);
			if (copilotMainRole)
			{
				analytics.setP4(AnalyticsHelper.getCopilotRole(copilotMainRole.code));
			}

			const copilotModel = this.store.getters['dialoguesModel/copilotModel/getByDialogId'](dialogId);
			if (copilotModel)
			{
				const engineCode = copilotModel.engine.code;
				const engine = MessengerParams.getCopilotAvailableEngines().find((item) => item.code === engineCode);
				if (Type.isStringFilled(engine?.name))
				{
					analytics.setP2(`provider_${engine.name}`);
				}
			}
		}
	}

	module.exports = { MessageMenu };
});
