/**
 * @module im/messenger/lib/params
 */

jn.define('im/messenger/lib/params', (require, exports, module) => {
	const { Type } = require('type');
	const { PinCount } = require('im/messenger/const/pin');
	const { isMessengerContext } = require('im/messenger/lib/params/src/shared-storage');
	const { MessengerParamsWriter } = require('im/messenger/lib/params/src/writer');
	const { MessengerParamsReader } = require('im/messenger/lib/params/src/reader');

	/**
	 * @type {ImFeatures}
	 */
	const DefaultImFeatures = {
		chatDepartments: false,
		chatV2: false,
		collabAvailable: false,
		collabCreationAvailable: false,
		copilotActive: false,
		copilotAvailable: false,
		giphyAvailable: false,
		sidebarBriefs: false,
		sidebarFiles: false,
		sidebarLinks: false,
		zoomActive: false,
		zoomAvailable: false,
		intranetInviteAvailable: false,
		messagesAutoDeleteEnabled: false,
		voteCreationAvailable: false,
		aiFileTranscriptionAvailable: false,
		mentionAllAvailable: false,
		isCopilotFileUploadAvailable: false,
		isCopilotMentionAvailable: false,
		videoNoteTranscriptionAvailable: false,
		isBitrixGptV2Available: false,
		isBitrixGptStopGenerationAvailable: false,
		aiAssistantMcpSelectorAvailable: false,
		isAiAssistantAgentModeAvailable: false,
		isCopilotForceSearchAvailable: false,
		isCopilotWebSearchEnabledByAdmin: false,
		isCopilotWebSearchAllowedByTariff: false,
		isNestedChatAvailable: false,
		isChatWithGuestsAvailable: false,
		isReplyWithMediaAvailable: false,
		isAddToChatPopupAvailable: false,
		chatSharingLinkAvailable: false,
		isAiAssistantFeedbackAvailable: false,
		isAiAssistantRegenerateAvailable: false,
		isAiAssistantRegenerateSignalsReady: false,
		collabPreviewSourceEnabled: false,
		isCopilotDraftChatAvailable: false,
		isAiTaskCreationFromMessagesAvailable: false,
		isMessageFormBlockAvailable: false,
		isMessageBlockFooterAvailable: false,
		isMessageFileAudioBlockAvailable: false,
		isVideoNoteCaptionAvailable: false,
		isScheduledMessagesAvailable: false,
		isVideoNoteDownloadAvailable: false,
		messageSearchAvailable: false,
		isChatThreadsAvailable: false,
		animatedStickersAvailable: false,
		isFolderMuteAvailable: false,
		isCheckInAvailable: false,
		isFolderScopedPinsAvailable: false,
		isPersonalPinAvailable: false,
		pinLimits: {
			maxPinsPerChat: PinCount.max,
			maxPersonalPinsPerChat: PinCount.maxPersonal,
		},
		isGuestOutgoingCallAvailable: false,
		isGuestOutgoingPrivateCallAvailable: false,
	};

	/**
	 * @class MessengerParams
	 */
	class MessengerParams
	{
		/** @type {ImFeatures} */
		#imFeatures;

		/** @type {(() => void) | null} */
		#onUpdate = null;

		/** @type {object | null} */
		#localParams = null;

		/** @type {boolean | null} */
		#isMessengerCtx = null;

		/**
		 * @param {() => void} notifier
		 */
		setUpdateNotifier(notifier)
		{
			this.#onUpdate = notifier;
		}

		/**
		 * @param {object} snapshot
		 * @description Replaces the local read-only source with a fresh snapshot from the messenger context.
		 * Called by MessengerParamsReader after hydrate / on storage 'changed' events.
		 */
		setLocalParams(snapshot)
		{
			this.#localParams = { ...snapshot };
			this.invalidateImFeaturesCache();
		}

		/**
		 * @param {string} key
		 * @param defaultValue
		 * @returns {*}
		 */
		get(key, defaultValue)
		{
			if (this.#getIsMessengerContext())
			{
				return BX.componentParameters.get(key, defaultValue);
			}

			if (this.#localParams && key in this.#localParams)
			{
				return this.#localParams[key];
			}

			return typeof defaultValue === 'undefined' ? null : defaultValue;
		}

		/**
		 * @param {string} key
		 * @param {*} value
		 */
		set(key, value)
		{
			if (this.#getIsMessengerContext())
			{
				BX.componentParameters.set(key, value);

				return;
			}

			this.#localParams = this.#localParams ?? {};
			this.#localParams[key] = value;
		}

		getSiteDir()
		{
			return this.get('SITE_DIR', '/');
		}

		getUserId()
		{
			return Number(this.get('USER_ID', 0));
		}

		/**
		 * @return {?string}
		 */
		getGuestCode()
		{
			const code = this.get('GUEST_CODE', null);

			return typeof code === 'string' && code !== '' ? code : null;
		}

		getGeneralChatId()
		{
			return Number(this.get('IM_GENERAL_CHAT_ID', 0));
		}

		/**
		 * @return {string}
		 * @description Always reads from BX.componentParameters directly — COMPONENT_CODE
		 * is per-context (current app), not part of the synced messenger snapshot.
		 */
		getComponentCode()
		{
			return BX.componentParameters.get('COMPONENT_CODE', '');
		}

		setGeneralChatId(id)
		{
			this.set('IM_GENERAL_CHAT_ID', id);
		}

		isOpenlinesOperator()
		{
			return this.get('OPENLINES_USER_IS_OPERATOR', false);
		}

		isBetaAvailable()
		{
			return this.get('IS_BETA_AVAILABLE', false);
		}

		isChatLocalStorageAvailable()
		{
			return this.get('IS_CHAT_LOCAL_STORAGE_AVAILABLE', false);
		}

		/**
		 * Whether the portal knows the light fragments of the recent list and lets them be asked for.
		 * The comparison is strict on purpose: an absent key is a portal that never answered the
		 * question, and only an answer opens the light refresh.
		 *
		 * @return {boolean}
		 */
		isRecentLightRefreshAvailable()
		{
			return this.get('IS_RECENT_LIGHT_REFRESH_AVAILABLE', false) === true;
		}

		isCloud()
		{
			return this.get('IS_CLOUD', false);
		}

		hasActiveCloudStorageBucket()
		{
			return this.get('HAS_ACTIVE_CLOUD_STORAGE_BUCKET', false);
		}

		/**
		 * @return boolean
		 */
		canUseTelephony()
		{
			return this.get('CAN_USE_TELEPHONY', false);
		}

		/**
		 * @return boolean
		 */
		isMarkdownParserEnabled()
		{
			return this.get('IS_MARKDOWN_PARSER_ENABLED', false);
		}

		/**
		 * @return boolean
		 */
		isMarkdownNativeRendererAvailable()
		{
			return this.get('IS_MARKDOWN_NATIVE_RENDERER_AVAILABLE', false);
		}

		/**
		 * @return boolean
		 */
		isOpenlinesInMessengerAvailable()
		{
			return this.get('IS_OPENLINES_IN_MESSENGER_V2_AVAILABLE', false);
		}

		/**
		 * @return {boolean}
		 */
		isOpenlinesNativeDialogAvailable()
		{
			return this.get('IS_OPENLINES_NATIVE_DIALOG_AVAILABLE', false) === true;
		}

		/**
		 * @return {PlanLimits}
		 */
		getPlanLimits()
		{
			return this.get('PLAN_LIMITS', {});
		}

		/**
		 * @param {PlanLimits} limits
		 * @return void
		 */
		setPlanLimits(limits)
		{
			this.set('PLAN_LIMITS', limits);
		}

		/**
		 * @return {boolean}
		 */
		isFullChatHistoryAvailable()
		{
			const limits = this.getPlanLimits();
			// TODO: MessengerV2 Channel history should always be available.

			if (limits?.fullChatHistory)
			{
				return limits?.fullChatHistory?.isAvailable;
			}

			return true;
		}

		/**
		 * @return ImFeatures
		 */
		getImFeatures()
		{
			if (Type.isPlainObject(this.#imFeatures))
			{
				return this.#imFeatures;
			}

			/** @type {ImFeatures} */
			const imFeatures = this.get('IM_FEATURES', {});
			this.#imFeatures = { ...DefaultImFeatures, ...imFeatures };

			return this.#imFeatures;
		}

		/**
		 * @desc Drops the cached ImFeatures snapshot.
		 * Used after the underlying BX.componentParameters value changes
		 * (e.g., after MessengerParamsWriter.dump or after a cross-context update).
		 */
		invalidateImFeaturesCache()
		{
			this.#imFeatures = null;
		}

		/**
		 * @param {Partial<ImFeatures>} features
		 */
		updateExistingImFeatures(features)
		{
			const actualFeatures = this.getImFeatures();

			Object.entries(features).forEach(([key, value]) => {
				if (!Type.isNil(actualFeatures[key]))
				{
					actualFeatures[key] = value;
				}
			});

			this.set('IM_FEATURES', actualFeatures);
			this.invalidateImFeaturesCache();

			this.#onUpdate?.();
		}

		/**
		 * @return {boolean}
		 */
		shouldRequestGuestName()
		{
			return this.get('REQUEST_GUEST_NAME', false);
		}

		disableRequestGuestName()
		{
			this.set('REQUEST_GUEST_NAME', false);
		}

		/**
		 * @return UserInfo
		 */
		getUserInfo()
		{
			return this.get('USER_INFO', {
				id: 0,
				type: 'user',
			});
		}

		/**
		 * @return {MessengerPermissions}
		 */
		getPermissions()
		{
			return this.get('PERMISSIONS', {});
		}

		/**
		 * @return {MessengerFolders}
		 */
		getFolders()
		{
			return this.get('FOLDERS', {});
		}

		/**
		 * @return {number}
		 */
		getMultipleActionMessageLimit()
		{
			return this.get('MULTIPLE_ACTION_MESSAGE_LIMIT', 20);
		}

		/**
		 * @desc No value of our own stands behind the absence: an older portal does not send the limits,
		 *       and a made-up border would start refusing records that portal accepts.
		 * @return {?AiRequestTemplateLimits}
		 */
		getAiRequestTemplateLimits()
		{
			return this.get('AI_REQUEST_TEMPLATE_LIMITS', null);
		}

		getCopilotSelectModelEnabled()
		{
			return this.get('IS_COPILOT_SELECT_MODEL_ENABLED', false);
		}

		getCopilotAvailableEngines()
		{
			return this.get('COPILOT_AVAILABLE_ENGINES', []);
		}

		/**
		 * @return {?CopilotFileUploadPolicy}
		 */
		getCopilotFileUploadPolicy()
		{
			return this.get('COPILOT_FILE_UPLOAD_POLICY', null);
		}

		getTasksRecentListAvailable()
		{
			return this.get('IS_TASKS_RECENT_LIST_AVAILABLE', false);
		}

		/**
		 * @returns {string}
		 */
		getCopilotBotName()
		{
			return this.get('COPILOT_BOT_NAME', '');
		}

		/**
		 * @returns {string}
		 */
		getCopilotAgentName()
		{
			return this.get('COPILOT_AGENT_NAME', '');
		}

		isMarketAvailable()
		{
			return this.get('IS_MARKET_AVAILABLE', false);
		}

		getVibecodeButtonAvailable()
		{
			return this.get('IS_VIBECODE_BUTTON_AVAILABLE', false);
		}

		isVibecodeRecentActionAvailable()
		{
			return this.get('IS_VIBECODE_RECENT_ACTION_AVAILABLE', false) === true;
		}

		/**
		 * The counter of new apps on the Vibe button; the connector withdraws it while the app
		 * chats announce the novelties instead. Without the verdict the counter stays, as before.
		 * @return {boolean}
		 */
		isVibecodeNewAppsBadgeAvailable()
		{
			return this.get('IS_VIBECODE_NEW_APPS_BADGE_AVAILABLE', true) === true;
		}

		isVibecodeAppChatSendPermissionAvailable()
		{
			return this.get('IS_VIBECODE_APP_CHAT_SEND_PERMISSION_AVAILABLE', false) === true;
		}

		canUseAudioPanel()
		{
			return Boolean(this.get('CAN_USE_AUDIO_PANEL', false));
		}

		/**
		 * @return {boolean}
		 */
		isAttachSurfaceAvailable()
		{
			return this.get('IS_ATTACH_SURFACE_AVAILABLE', false) === true;
		}

		/**
		 * @return {boolean}
		 */
		isVideoNotePlaybackRateAvailable()
		{
			return this.get('IS_VIDEO_NOTE_PLAYBACK_RATE_AVAILABLE', false);
		}

		/**
		 * @return {boolean}
		 */
		hasCheckInHistory()
		{
			return this.get('HAS_CHECK_IN_HISTORY', false);
		}

		/**
		 * @returns {string}
		 */
		getServiceHealthUrl()
		{
			return this.get('SERVICE_HEALTH_URL', '');
		}

		/**
		 * @returns {string}
		 */
		getVideoCallsTermsUrl()
		{
			return this.get('VIDEO_CALLS_TERMS_URL', '');
		}

		/**
		 * @returns {string}
		 */
		isAutoTasksEnabled()
		{
			return this.get('IS_AUTO_TASKS_ENABLED', false);
		}

		/**
		 * @returns {boolean}
		 */
		isAiTaskCreationUIAvailable()
		{
			return this.get('IS_AUTO_TASKS_UI_AVAILABLE', false);
		}

		#getIsMessengerContext()
		{
			if (this.#isMessengerCtx === null)
			{
				this.#isMessengerCtx = isMessengerContext();
			}

			return this.#isMessengerCtx;
		}
	}

	const messengerParams = new MessengerParams();
	const messengerParamsWriter = new MessengerParamsWriter(messengerParams);
	const messengerParamsReader = new MessengerParamsReader(messengerParams);

	messengerParams.setUpdateNotifier(() => {
		void messengerParamsWriter.dump();
	});

	module.exports = {
		MessengerParams: messengerParams,
		MessengerParamsWriter: messengerParamsWriter,
		MessengerParamsReader: messengerParamsReader,
	};
});
