/**
 * @module im/messenger/provider/services/analytics/chat-open
 */
jn.define('im/messenger/provider/services/analytics/chat-open', (require, exports, module) => {
	const { Type } = require('type');
	const { AnalyticsEvent } = require('analytics');
	const {
		Analytics,
		UserRole,
		OpenDialogContextType,
		DialogType,
	} = require('im/messenger/const');

	const { DialogHelper } = require('im/messenger/lib/helper');
	const { Feature } = require('im/messenger/lib/feature');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { AnalyticsHelper } = require('im/messenger/provider/services/analytics/helper');
	const { ChatDataProvider } = require('im/messenger/provider/data');

	// The entry a discussion was opened by, where the client knows one. This is the only thing the
	// sub section of open_existing carries, and the list of threads is so far the only entry that has
	// a value of its own - every other way in leaves the column empty.
	const VOICE_WIDGET_ORIGIN = 'voiceWidget';
	const VOICE_WIDGET_OPEN_SOURCES = new Set(['drawer']);
	const VOICE_WIDGET_STATES = new Set(['silent', 'listening', 'paused', 'thinking', 'answer', 'error']);
	const SECTION_PATTERN = /^[a-z][\d_a-z]{0,63}$/;

	/**
	 * Labels of the voice widget passed with the dialog opening; anything else is ignored.
	 *
	 * @param {?DialogOpenAnalytics} analytics
	 * @return {?DialogOpenAnalytics}
	 */
	const getVoiceWidgetLabels = (analytics) => {
		if (
			analytics?.origin !== VOICE_WIDGET_ORIGIN
			|| !VOICE_WIDGET_OPEN_SOURCES.has(analytics.openSource)
			|| !VOICE_WIDGET_STATES.has(analytics.state)
		)
		{
			return null;
		}

		const labels = { origin: analytics.origin, openSource: analytics.openSource, state: analytics.state };
		if (SECTION_PATTERN.test(analytics.section ?? ''))
		{
			labels.section = analytics.section;
			if (SECTION_PATTERN.test(analytics.subSection ?? ''))
			{
				labels.subSection = analytics.subSection;
			}
		}

		return labels;
	};

	const SubSectionByOpenContext = Object.freeze({
		[OpenDialogContextType.threadList]: Analytics.SubSection.threadFromList,
	});

	// The gestures that reach a chat without opening an existing one. A chat just created is no
	// existing chat, and the chat a thread hangs on is returned to rather than opened - the gesture
	// is already named by open_source_message, and counting it twice would inflate the opens.
	const OpenContextsWithoutEvent = new Set([
		OpenDialogContextType.chatCreation,
		OpenDialogContextType.sourceMessage,
	]);

	/**
	 * @class ChatOpen
	 */
	class ChatOpen
	{
		constructor()
		{
			/**
			 * @type MessengerCoreStore
			 */
			this.store = serviceLocator.get('core').getStore();
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {string} context
		 */
		async sendChatOpen({ dialogId, context })
		{
			if (OpenContextsWithoutEvent.has(context))
			{
				return;
			}

			try
			{
				const chatProvider = new ChatDataProvider();

				const chatDataResult = await chatProvider.get({ dialogId });
				if (!chatDataResult.hasData())
				{
					return;
				}

				const chatData = chatDataResult.getData();

				const chatHelper = DialogHelper.createByModel(chatData);

				const isDiscussion = chatHelper.isComment;

				// The category and p1 of a discussion both speak about the chat it hangs on, so that
				// parent is read once and from the source that answers on a cold open as well - the
				// model with the local base behind it. Asked of the model alone, the category would
				// fall back to channel while p1 already named the real type of the parent.
				const parentChatDataResult = isDiscussion
					? await chatProvider.get({ chatId: chatData.parentChatId })
					: null;
				const parentChatData = parentChatDataResult?.getData() ?? null;

				const category = AnalyticsHelper.getCategoryByChat(chatData, parentChatData);

				let type = Analytics.Type.Dialog[chatData?.type] || Analytics.Type.custom;
				if (chatData?.type === DialogType.collab)
				{
					type = Analytics.Type.Dialog.project;
				}

				const isNotes = chatHelper?.isNotes;
				const isAiAssistant = chatHelper?.isAiAssistant;
				if (isNotes)
				{
					type = Analytics.Type.Dialog.notes;
				}

				if (isAiAssistant)
				{
					type = Analytics.Type.Dialog.aiAssistant;
				}

				const element = context === OpenDialogContextType.push ? Analytics.Element.push : null;

				// The context of the opening is one value and not two: the section names the folder the
				// chat was opened from, and the sub section used to repeat it a level down - a shape the
				// web never had and the report has no column for. The sub section is left to the entry
				// into a discussion alone, see SubSectionByOpenContext.
				const analytics = new AnalyticsEvent()
					.setTool(Analytics.Tool.im)
					.setCategory(category)
					.setEvent(Analytics.Event.openExisting)
					.setType(type)
					.setSection(AnalyticsHelper.getFolderSectionCode())
					.setElement(element)
					.setP2(AnalyticsHelper.getP2ByUserType())
				;

				// The open of a discussion names no chat at all - neither the discussion nor the chat it
				// hangs on. Reaching a discussion without standing in its parent is impossible, so the
				// row needs no id to be placed: how often and from where it was opened is read off the
				// sub section, and the type of the parent off p1.
				if (!isNotes && !isDiscussion)
				{
					analytics.setP5(AnalyticsHelper.getFormattedChatId(chatData.chatId));
				}

				if (!isDiscussion && category === Analytics.Category.project)
				{
					const projectId = AnalyticsHelper.getFormattedProjectId(chatData);
					if (projectId)
					{
						analytics.setP4(projectId);
					}
				}

				if (isDiscussion)
				{
					const p1 = parentChatData?.type === DialogType.channel
						? Analytics.P1.channel : Analytics.P1[parentChatData?.type];

					analytics.setType(Analytics.Type.comment);
					analytics.setP1(p1);
					analytics.setSubSection(SubSectionByOpenContext[context]);
					analytics.setP5(this.#getDiscussionEmptiness(chatData.chatId));
				}

				if (chatHelper.isCopilot && !Feature.isBitrixGptV2Enabled && category !== Analytics.Category.project)
				{
					const copilotMainRole = this.store.getters['dialoguesModel/copilotModel/getMainRoleByDialogId'](dialogId);
					if (copilotMainRole)
					{
						analytics.setP4(AnalyticsHelper.getCopilotRole(copilotMainRole.code));
					}
				}
				else if (!chatHelper.isCopilot)
				{
					const p3 = (chatData.role === UserRole.guest || chatData.role === UserRole.none)
						? Analytics.P3.isMemberN
						: Analytics.P3.isMemberY
					;

					analytics.setP3(p3);
				}

				analytics.send();
			}
			catch (e)
			{
				console.error(`${this.constructor.name}.sendChatOpened.catch:`, e);
			}
		}

		/**
		 * Whether a discussion has no reply yet, taken at the moment it was opened. The number comes
		 * from the server aggregate `replyCount` - the very one the plate under the message shows - and
		 * not from messageCount: that one counts the system root of the chat and is not lowered by
		 * deletions.
		 *
		 * `null` means the number never reached the client: the plate of the discussion was never
		 * loaded, so the chat is known while the count of its replies is not. Such an open leaves the
		 * slot empty instead of calling the discussion empty - an unknown count written as a zero would
		 * count a cold open as a thread nobody has answered.
		 *
		 * @param {number} commentChatId
		 * @return {string | null}
		 */
		#getDiscussionEmptiness(commentChatId)
		{
			const commentInfo = this.store.getters['commentModel/getCommentInfoByCommentChatId'](commentChatId);
			if (!Type.isNumber(commentInfo?.replyCount))
			{
				return null;
			}

			return commentInfo.replyCount > 0 ? Analytics.P5.isEmptyN : Analytics.P5.isEmptyY;
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {string} [context]
		 * @param {ModesState} [modesState]
		 * @param {?DialogOpenAnalytics} [analytics] labels of the voice widget
		 */
		sendOpenCopilotDialog({ dialogId, context, modesState, analytics = null })
		{
			const dialogHelper = DialogHelper.createByDialogId(dialogId);
			if (!dialogHelper?.isCopilot)
			{
				return;
			}

			const p3type = dialogHelper.dialogModel.userCounter > 2
				? Analytics.CopilotChatType.multiuser
				: Analytics.CopilotChatType.private
			;

			const element = context === OpenDialogContextType.push ? Analytics.Element.push : null;
			const voiceWidget = getVoiceWidgetLabels(analytics);
			let p4 = AnalyticsHelper.buildAssistantSettingsP4({ dialogHelper, modesState });
			if (voiceWidget)
			{
				const { origin, openSource, state } = voiceWidget;
				p4 = JSON.stringify({ ...(p4 ? JSON.parse(p4) : {}), origin, openSource, state });
			}

			new AnalyticsEvent()
				.setTool(Analytics.Tool.ai)
				.setCategory(Analytics.Category.chatOperations)
				.setEvent(Analytics.Event.openChat)
				.setType(Analytics.Type.ai)
				.setSection(voiceWidget?.section ?? Analytics.Section.copilotTab)
				.setSubSection(voiceWidget?.subSection ?? null)
				.setElement(element)
				.setP3(p3type)
				.setP4(p4)
				.setP5(AnalyticsHelper.getFormattedChatId(dialogHelper.chatId))
				.send()
			;
		}

		/**
		 * @param {DialogId} dialogId
		 */
		sendOpenAiAssistantDialog({ dialogId })
		{
			try
			{
				const dialog = this.store.getters['dialoguesModel/getById'](dialogId);
				if (!dialog)
				{
					return;
				}

				const analytics = new AnalyticsEvent()
					.setTool(Analytics.Tool.ai)
					.setCategory(Analytics.Category.chatOperations)
					.setEvent(Analytics.Event.openChat)
					.setType(Analytics.Type.Dialog.aiAssistant)
					.setSection(Analytics.Section.chatTab)
					.setP3(`chatType_${Analytics.Type.Dialog.aiAssistant}`)
					.setP5(`chatId_${dialog.chatId}`);

				analytics.send();
			}
			catch (e)
			{
				console.error(`${this.constructor.name}.sendOpenAiAssistantDialog.catch:`, e);
			}
		}
	}

	module.exports = { ChatOpen };
});
