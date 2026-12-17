/**
 * @module im/messenger/lib/src/feature
 */
jn.define('im/messenger/lib/src/feature', (require, exports, module) => {
	const { Feature: MobileFeature } = require('feature');
	const { Type } = require('type');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { NativeFeatureWrapper } = require('im/messenger/lib/src/native-feature');
	const { NativeFeatureName, UserType } = require('im/messenger/const');
	const { contacts } = require('native/contacts');

	/**
	 * A limit that is not a positive integer is the same as an absent one: the client shows no counter
	 * and runs no length check, and the record goes to the catalog for its answer. The other limit
	 * keeps working on its own.
	 *
	 * @param {string} field
	 * @return {?number}
	 */
	function getAiRequestTemplateLimit(field)
	{
		const value = MessengerParams.getAiRequestTemplateLimits()?.[field];

		return Type.isInteger(value) && value > 0 ? value : null;
	}

	const dynamicProperties = {
		localStorageEnable: true,
		localStorageReadOnlyModeEnable: false,
	};

	/**
	 * The leading numeric segments of a version. The application reports a build tail next to them
	 * ('5.23.0 (4299) debug'), and the tail orders nothing: reading stops at the first segment that
	 * does not start with a number.
	 *
	 * @param {string} version - e.g. '5.6.300'
	 * @return {Array<number>}
	 */
	function getVersionSegments(version)
	{
		const segments = [];

		for (const part of String(version).split('.'))
		{
			const segment = Number.parseInt(part, 10);
			if (Number.isNaN(segment))
			{
				break;
			}

			segments.push(segment);
		}

		return segments;
	}

	/**
	 * Segment by segment and numerically. A textual comparison holds only while the segments are of
	 * equal length: it reads '5.10.0' as lower than '5.6.300' and '5.6.4' as higher, so the bound
	 * would close the feature on the newest build and let through the very build it stands against.
	 * A version no number can be read from counts as below any bound - the guarded build is the one
	 * that has to prove itself.
	 *
	 * @param {string} minVersion - e.g. '5.6.300'
	 * @return {boolean}
	 */
	function isAppVersionAtLeast(minVersion)
	{
		const versionSegments = getVersionSegments(Application.getAppVersion());
		const minVersionSegments = getVersionSegments(minVersion);

		for (const [index, minSegment] of minVersionSegments.entries())
		{
			const segment = versionSegments[index] ?? 0;
			if (segment !== minSegment)
			{
				return segment > minSegment;
			}
		}

		return true;
	}

	/**
	 * @class Feature
	 */
	class Feature
	{
		/**
		 * @protected
		 */
		static isLocalStorageEnabledDuringApplicationStartup = null;

		static get nativeFeature()
		{
			return NativeFeatureWrapper.getInstance();
		}

		static getIsLocalStorageEnabledDuringApplicationStartup()
		{
			if (this.isLocalStorageEnabledDuringApplicationStartup === null)
			{
				this.isLocalStorageEnabledDuringApplicationStartup = (
					MessengerParams.isChatLocalStorageAvailable()
					&& Feature.isLocalStorageSupported
					&& Feature.getChatSettings().localStorageEnable
				);
			}

			return this.isLocalStorageEnabledDuringApplicationStartup;
		}

		/**
		 * @param {Partial<ImFeatures>} features
		 */
		static updateExistingImFeatures(features)
		{
			return MessengerParams.updateExistingImFeatures(features);
		}

		static getChatSettings()
		{
			return Application.storage.getObject('settings.chat', {
				chatBetaEnable: false,
				chatDevModeEnable: false,
				localStorageEnable: true,
				autoplayVideo: true,
				autoSaveFiles: {
					enabled: true,
					maxSize: 10_485_760,
				},
			});
		}

		static get isChatBetaEnabled()
		{
			return Feature.getChatSettings().chatBetaEnable;
		}

		static get isLocalStorageEnabled()
		{
			return (
				Feature.getIsLocalStorageEnabledDuringApplicationStartup()
				&& dynamicProperties.localStorageEnable
			);
		}

		static get isLocalStorageSupported()
		{
			const isSupportedAndroid = (
				Application.getPlatform() === 'android'
				&& parseInt(Application.getBuildVersion(), 10) >= 2443
			);
			const isSupportedIos = device.platform === 'iOS'
				&& parseInt(device.version, 10) >= 15
			;

			return isSupportedAndroid || isSupportedIos;
		}

		static get isLocalStorageReadOnlyModeEnable()
		{
			return dynamicProperties.localStorageReadOnlyModeEnable;
		}

		static get isCopilotEnabled()
		{
			return MessengerParams.getImFeatures().copilotActive;
		}

		static get isAutoplayVideoEnabled()
		{
			return Feature.getChatSettings().autoplayVideo;
		}

		static get isAutoSaveFilesEnabled()
		{
			return Application.getApiVersion() >= 59 && Feature.getChatSettings().autoSaveFiles;
		}

		static get isHeicImageSupported()
		{
			if (Application.getPlatform() === 'ios')
			{
				return true;
			}

			return Application.getPlatform() === 'android'
				&& Feature.nativeFeature.isFeatureEnabled('converter_heic_support')
			;
		}

		static disableLocalStorage()
		{
			dynamicProperties.localStorageEnable = false;
		}

		static enableLocalStorage()
		{
			dynamicProperties.localStorageEnable = true;
		}

		static disableLocalStorageReadOnlyMode()
		{
			dynamicProperties.localStorageReadOnlyModeEnable = false;
		}

		static enableLocalStorageReadOnlyMode()
		{
			dynamicProperties.localStorageReadOnlyModeEnable = true;
		}

		static get isChatDialogListSupportsSubtitleBbCodes()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isChatRecentItemTypeInSearchOverlayAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isSidebarFilesEnabled()
		{
			return MessengerParams.getImFeatures().sidebarFiles;
		}

		static get isSidebarLinksEnabled()
		{
			return MessengerParams.getImFeatures().sidebarLinks;
		}

		static get isChatSharingLinkAvailable()
		{
			return MessengerParams.getImFeatures().chatSharingLinkAvailable === true;
		}

		static get isMessageSearchAvailable()
		{
			// im.v2.Search.Message.search is not in the guest controller allowlist, so a guest gets no
			// section: its every request could only fail. The portal option travels to the clients as
			// is, and the visibility event is addressed to a device and not to a user, so the guest is
			// ruled out here - the single point both the snapshot and the event are read through.
			if (MessengerParams.getUserInfo()?.type === UserType.guest)
			{
				return false;
			}

			return MessengerParams.getImFeatures().messageSearchAvailable === true;
		}

		static get isForwardMultipleRecipientsAvailable()
		{
			return MessengerParams.getImFeatures().isForwardMultipleRecipientsAvailable === true;
		}

		static get isSidebarV2Enabled()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isCollabAvailable()
		{
			return MessengerParams.getImFeatures().collabAvailable;
		}

		static get isCollabPreviewSourceAvailable()
		{
			return MessengerParams.getImFeatures().collabPreviewSourceEnabled;
		}

		static get isCollabCreationAvailable()
		{
			return MessengerParams.getImFeatures().collabCreationAvailable;
		}

		static get isCopilotMentionAvailable()
		{
			return MessengerParams.getImFeatures().isCopilotMentionAvailable;
		}

		static get isInstantPushEnabled()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isDevelopmentEnvironment()
		{
			return (Application.isBeta() && MessengerParams.get('IS_DEVELOPMENT_ENVIRONMENT', false));
		}

		static get isDevModeEnabled()
		{
			return Feature.getChatSettings().chatDevModeEnable;
		}

		static get isBitrixGptV2Available()
		{
			return MessengerParams.getImFeatures().isBitrixGptV2Available;
		}

		static get isBitrixGptResearchAvailable()
		{
			return MessengerParams.getImFeatures().isBitrixGptResearchAvailable === true;
		}

		static get isBitrixGptV2Enabled()
		{
			return Feature.isBitrixGptV2Available
				&& Feature.nativeFeature.isFeatureEnabled('bitrix_gpt_brand_v1');
		}

		static get isBitrixGptStopGenerationAvailable()
		{
			return MessengerParams.getImFeatures().isBitrixGptStopGenerationAvailable === true;
		}

		/**
		 * Native capability for the send button stop state: the native 'chat_send_button_v2'
		 * feature exposes the DSButton state methods (setSendButton / setSendButtonState /
		 * setSendButtonToForcedState) used to drive the stop button.
		 *
		 * @return {boolean}
		 */
		static get isNativeStopSendButtonSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_send_button_v2');
		}

		/**
		 * Stop state of the send button during an active BitrixGPT generation.
		 *
		 * Double-gating (same as isReplyWithMediaAvailable):
		 *   - server flag isBitrixGptStopGenerationAvailable from getImFeatures()
		 *     (backend IM_FEATURES snapshot);
		 *   - native capability isNativeStopSendButtonSupported (send button stop state support).
		 */
		static get isStopGenerationAvailable()
		{
			return Feature.isBitrixGptStopGenerationAvailable
				&& Feature.isNativeStopSendButtonSupported;
		}

		/**
		 * Native capability for the AI glow animation applied to the copilot message bubble.
		 * Gated by the native 'chat_ai_glow_animation' feature; the JS side only mirrors the
		 * flag so the aiAnimation channel is not filled when the native glow is unavailable.
		 *
		 * @return {boolean}
		 */
		static get isBitrixGptAiGlowAnimationEnabled()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_ai_glow_animation') ?? false;
		}

		static get isAvatarRadialGradientEnabled()
		{
			return Feature.isBitrixGptV2Available
				&& Feature.nativeFeature?.isFeatureEnabled('avatar_radial_gradient');
		}

		static showUnsupportedWidget(options = {}, parentWidget = PageManager)
		{
			const defaultOptions = {
				isOldBuild: false,
			};

			MobileFeature.showDefaultUnsupportedWidget({
				...defaultOptions,
				...options,
			}, parentWidget);
		}

		static get isLottieInChatTitleAvailable()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isNotesBannerAvailable()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isNotesIconAvailable()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isDialogBackgroundAvailable()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isIntranetInvitationAvailable()
		{
			return MessengerParams.getImFeatures().intranetInviteAvailable && env.installedModules?.intranetmobile;
		}

		static get isSupportedMediaCollection()
		{
			return Application.getApiVersion() >= 59;
		}

		static get isMessagesAutoDeleteNativeAvailable()
		{
			return Feature.isTitleIconsInDialogHeaderAvailable
				&& Feature.isImageInRecentAvatarStyleAvailable;
		}

		static get isIOSChangeTabInBackgroundAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isTitleIconsInDialogHeaderAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isImageInRecentAvatarStyleAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isPinInRecentStyleAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isBackToReplyAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isMessagesAutoDeleteEnabled()
		{
			return MessengerParams.getImFeatures().messagesAutoDeleteEnabled;
		}

		static get isSpotlightIdInTabViewAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isVoteMessageAvailable()
		{
			return (
				Feature.nativeFeature.isFeatureEnabled('chat-vote')
				&& env.installedModules?.vote
				&& MessengerParams.getImFeatures().voteCreationAvailable
			);
		}

		static get isContactCardSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_contact_card')
				|| (
					Application.getPlatform() === 'ios'
					&& Type.isFunction(contacts?.saveContact)
				)
			;
		}

		static get isContactSaveSupported()
		{
			return Type.isFunction(contacts?.saveContact);
		}

		/**
		 * CAP-01: Reply with any media type (files, images, video notes, etc.).
		 *
		 * Gates the file/media reply path: when false, media is sent without reply_id (degradation),
		 * and reply-with-media menu scenarios are hidden.
		 * Regular text/sticker reply is NOT affected.
		 *
		 * Requires both:
		 *   - CAP-01 native flag 'chat_reply_with_media' — native build support for media reply link.
		 *   - Server FEAT-01 flag isReplyWithMediaAvailable from getImFeatures()
		 *     (backend Option im/reply_with_media_available).
		 *
		 * Double-gating: old native builds without 'chat_reply_with_media' return false even when
		 * the server FEAT-01 flag is enabled, preventing broken reply link on legacy clients.
		 */
		static get isReplyWithMediaAvailable()
		{
			return (
				Feature.nativeFeature.isFeatureEnabled('chat_reply_with_media')
				&& MessengerParams.getImFeatures().isReplyWithMediaAvailable === true
			);
		}

		static get isAddToChatPopupAvailable()
		{
			return MessengerParams.getImFeatures().isAddToChatPopupAvailable === true;
		}

		static get isChatBotCommandsAvailable()
		{
			// im.v2.Chat.Command.list is not in the guest controller allowlist, so a guest gets
			// neither the panel nor the "/" button: the request could only fail with ACCESS_DENIED
			if (MessengerParams.getUserInfo()?.type === UserType.guest)
			{
				return false;
			}

			return MessengerParams.getImFeatures().isChatBotCommandsAvailable === true;
		}

		static get isChatBotCommandsButtonAvailable()
		{
			return (
				Feature.nativeFeature.isFeatureEnabled('chat_input_buttons')
				&& Feature.isChatBotCommandsAvailable
			);
		}

		static get isChatMentionEmptyStateAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_mention_empty_state');
		}

		static get isPinPanelNewAPIAvailable()
		{
			return Application.getApiVersion() >= 60 && Feature.nativeFeature.isFeatureEnabled('chat-multi-pin');
		}

		/**
		 * @desc Native support for the avatar stack inside a popupMenu item (read-info row).
		 * Gates the iconStack payload; on builds without it the row degrades to a plain text counter.
		 */
		static get isPopupMenuIconStackSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('popup_menu_icon_stack');
		}

		static get isChatAvatarAccentTypePurpleAvailable()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isFloatingButtonsBarAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat-like-mention-comments');
		}

		static get isAiAssistantMessageSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat-ai-assistant');
		}

		static get isErrorMessageAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat-error-message');
		}

		static get isRecentLikeAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat-recent-like');
		}

		static get isRecentContextMenuSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_recent_context_menu');
		}

		static get isAsyncRecentOperationsAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('listwidget-api-v1');
		}

		static get isDialogHeaderButtonIconSupported()
		{
			return Application.getApiVersion() >= 60;
		}

		static get isSetQuoteParamsSupported()
		{
			return Application.getApiVersion() >= 58;
		}

		static isAudioPanelSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('audioplayer_api_v1')
				&& MessengerParams.canUseAudioPanel();
		}

		static get isNotifyPanelAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_notify_panel');
		}

		/**
		 * Native BitrixGPT brand flag 'bitrix_gpt_brand_v1'. Gates the AI-task entry points
		 * (message menu item, selector panel button), not only the AI-task panel itself.
		 *
		 * @return {boolean}
		 */
		static get isBitrixGptBrandSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('bitrix_gpt_brand_v1');
		}

		static get isChatActionPanelMoreSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_action_panel_more') ?? false;
		}

		/**
		 * Native bottom buttons panel of the chat ('chat_bottom_buttons_panel').
		 * Release builds keep it off until the native side passes QA.
		 *
		 * @return {boolean}
		 */
		static get isChatBottomButtonsPanelSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_bottom_buttons_panel') ?? false;
		}

		static get isTabsWidgetApiV2Supported()
		{
			return Feature.nativeFeature.isFeatureEnabled('tabswidget_api_v2');
		}

		static get isTabsWidgetApiV3Supported()
		{
			return Feature.nativeFeature.isFeatureEnabled('tabswidget_api_v3');
		}

		/**
		 * setTargetAsync() of the spotlight on these builds resolves outside the JS thread and takes the app
		 * down; fixed in 5.22.0.
		 *
		 * @return {boolean}
		 */
		static get isSpotlightTargetAsyncBroken()
		{
			return Application.getPlatform() === 'android'
				&& isAppVersionAtLeast('5.16.0')
				&& !isAppVersionAtLeast('5.22.0')
			;
		}

		static get isAiFileTranscriptionAvailable()
		{
			return MessengerParams.getImFeatures().aiFileTranscriptionAvailable;
		}

		static get isAudioRecordM4ASupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('audio_record_m4a_support');
		}

		static get isAudioRecordM4AEnabled()
		{
			return this.isAudioRecordM4ASupported && this.isAiFileTranscriptionAvailable;
		}

		static get isVideoNoteSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_video_record');
		}

		static get isVideoNoteTranscriptionNativeAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_transcribation_video');
		}

		static get isVideoNoteTranscriptionAvailable()
		{
			return this.isVideoNoteTranscriptionNativeAvailable
				&& MessengerParams.getImFeatures().videoNoteTranscriptionAvailable;
		}

		// A build without the native part ignores the rate field, draws no control and sends no
		// event, so the portal option is the only gate and no capability key is needed
		static get isVideoNotePlaybackRateAvailable()
		{
			return MessengerParams.isVideoNotePlaybackRateAvailable();
		}

		// both gates are needed: a build that does not render the caption would leave the text saved by
		// the edit invisible, so the server option alone must not open the edit of a video note
		static get isVideoNoteCaptionAvailable()
		{
			return (
				Feature.nativeFeature.isFeatureEnabled('chat_video_note_caption')
				&& MessengerParams.getImFeatures().isVideoNoteCaptionAvailable === true
			);
		}

		// both gates are needed: the native key carries its own per-platform default, so the server
		// option alone does not align the platforms and must not offer the download by itself
		static get isVideoNoteDownloadAvailable()
		{
			return (
				Feature.nativeFeature.isFeatureEnabled('chat_video_note_download')
				&& MessengerParams.getImFeatures().isVideoNoteDownloadAvailable === true
			);
		}

		/**
		 * @desc If available, means (animations, methods, sizes, and multiple states) are available for chat.
		 */
		static get isChatReactionV2NativeSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_reaction_v2');
		}

		/**
		 * @desc If available, the native side supports the configurable main (quick) reaction:
		 * the settings entry, the primary-first quick row/picker and the native double-tap
		 * drawing (setPrimaryReaction). Purely native. There is no server flag.
		 */
		static get isDefaultReactionAvailable()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_primary_reaction') ?? false;
		}

		/**
		 * @desc If available, means size and animation changes for new reactions are available in application.
		 */
		static get isReactionV2NativeSupported()
		{
			return MobileFeature?.isNewReactionVersionSupported() ?? false;
		}

		/**
		 * @desc If enabled, then all functionality for new reactions is available (multiple, animations, sizes, quantity)
		 */
		static get isReactionsV2Enabled()
		{
			return this.isChatReactionV2NativeSupported
				&& this.isReactionV2NativeSupported;
		}

		static get isTranscribationBbcodeSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_transcribation_bbcode');
		}

		static get isTranscribationBbcodeEventsSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_transcribation_bbcode_events');
		}

		static get isStickersEnabled()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_stickers');
		}

		/**
		 * Playback of animated stickers: the WEBM capability of the native layer and nothing else.
		 * A sticker already saved plays wherever the client can play it, whatever the server says
		 * about new uploads - the rollout of the server limits the upload alone. Without the
		 * capability an animated sticker is drawn by its still frame.
		 *
		 * @return {boolean}
		 */
		static get isAnimatedStickerPlaybackAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_animated_stickers_webm');
		}

		/**
		 * Upload of animated stickers: the video option of the sticker pack form and the tiles it
		 * plays. Requires all three sources at once:
		 *   - server rollout flag animatedStickersAvailable from getImFeatures() (IM_FEATURES snapshot);
		 *   - native 'chat_animated_stickers_webm': WEBM playback, the form plays the tiles it takes;
		 *   - native 'media_video_metadata': video metadata and frame extraction.
		 *
		 * @return {boolean}
		 */
		static get isAnimatedStickerUploadAvailable()
		{
			return MessengerParams.getImFeatures().animatedStickersAvailable === true
				&& this.isAnimatedStickerPlaybackAvailable
				&& Feature.nativeFeature.isFeatureEnabled('media_video_metadata')
			;
		}

		static get isCopilotSelectModelEnabled()
		{
			return MessengerParams.getCopilotSelectModelEnabled();
		}

		static get isAssistantButtonsSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_assistant_buttons');
		}

		static get isCopilotReasoningAvailable()
		{
			return this.isAssistantButtonsSupported;
		}

		static get isAiAssistantMCPSelectorAvailable()
		{
			return this.isAssistantButtonsSupported
				&& MessengerParams.getImFeatures().aiAssistantMcpSelectorAvailable;
		}

		static get isMarkdownParserEnabled()
		{
			return MessengerParams.isMarkdownParserEnabled();
		}

		static get isMarkdownNativeRendererAvailable()
		{
			return MessengerParams.isMarkdownNativeRendererAvailable();
		}

		static get isMarkdownNativeRendererSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_markdown_native_renderer_v1') ?? false;
		}

		/**
		 * Single source of the canonical native Markdown render mode.
		 * Conjunction of server parser rollout, server DTO-01 availability and native build capability;
		 * any false flag keeps the converter fully in fallback (no partial canonical contract).
		 */
		static get isMarkdownNativeRendererEnabled()
		{
			return Feature.isMarkdownParserEnabled
				&& Feature.isMarkdownNativeRendererAvailable
				&& Feature.isMarkdownNativeRendererSupported;
		}

		static get isBuilderMarkdownSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_builder_markdown_v1') ?? false;
		}

		/**
		 * Canonical BBCode and markdown blocks inside builder message blocks:
		 * requires the canonical render mode and the native builder capability.
		 */
		static get isBuilderMarkdownEnabled()
		{
			return Feature.isMarkdownNativeRendererEnabled && Feature.isBuilderMarkdownSupported;
		}

		static get isOpenlinesInMessengerAvailable()
		{
			return MessengerParams.isOpenlinesInMessengerAvailable();
		}

		/**
		 * Server rollout flag of the native openline chat. Depends on the V2 openlines list:
		 * without it the recent tab is still the legacy im.recent component.
		 *
		 * @return {boolean}
		 */
		static get isOpenlinesNativeDialogAvailable()
		{
			return Feature.isOpenlinesInMessengerAvailable
				&& MessengerParams.isOpenlinesNativeDialogAvailable();
		}

		static get isAiTaskCreationUISupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_ai_task_create');
		}

		/**
		 * Native capability for the AI-task indication drawn around the message itself: the edge,
		 * the inner glow and the status row. Mirrors the native 'chat_ai_task_create_v2' flag only;
		 * the portal side of AI-task creation is read by separate getters over MessengerParams.
		 *
		 * @return {boolean}
		 */
		static get isAiTaskMessageIndicationSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_ai_task_create_v2') ?? false;
		}

		static get isAiTaskCreationUIAvailable()
		{
			return MessengerParams.isAiTaskCreationUIAvailable();
		}

		static get isAiTaskCreationEnabled()
		{
			return MessengerParams.isAutoTasksEnabled();
		}

		static get isAiTaskCreationFromMessagesAvailable()
		{
			return MessengerParams.getImFeatures().isAiTaskCreationFromMessagesAvailable === true;
		}

		/**
		 * Gate of the AI-task entry points: the item of the message menu and the button of the selection
		 * action panel. The native gates are needed next to the portal options -- a build without the
		 * message indication draws nothing between the tap and the task card, so the entry point alone
		 * would offer an action that nothing on the screen answers.
		 *
		 * @return {boolean}
		 */
		static get isAiTaskCreationFromMessagesEntryPointAvailable()
		{
			return Feature.isAiTaskCreationFromMessagesAvailable
				&& Feature.isBitrixGptBrandSupported
				&& Feature.isAiTaskCreationUIAvailable
				&& Feature.isAiTaskMessageIndicationSupported;
		}

		static get isAttachPickerForBitrixGPTAvailable()
		{
			return MessengerParams.getImFeatures().isCopilotFileUploadAvailable;
		}

		/**
		 * Entry point of our own attach sheet and of the new gallery screen behind it.
		 * The native half is not a formality: a build without the capability has no such screen at
		 * all, so the server rollout alone would open an empty surface.
		 */
		static get isAttachSurfaceAvailable()
		{
			return (
				(Feature.nativeFeature?.isFeatureEnabled('chat_attach_surface_v1') ?? false)
				&& MessengerParams.isAttachSurfaceAvailable()
			);
		}

		static get isTasksRecentListAvailable()
		{
			return MessengerParams.getTasksRecentListAvailable();
		}

		static get isAiAssistantFeedbackAvailable()
		{
			return MessengerParams.getImFeatures().isAiAssistantFeedbackAvailable;
		}

		static get isAiAssistantRegenerateAvailable()
		{
			return MessengerParams.getImFeatures().isAiAssistantRegenerateAvailable;
		}

		static get isAiAssistantRegenerateSignalsReady()
		{
			return MessengerParams.getImFeatures().isAiAssistantRegenerateSignalsReady;
		}

		static get isCopilotDraftChatAvailable()
		{
			return MessengerParams.getImFeatures().isCopilotDraftChatAvailable;
		}

		static get isCopilotMCPButtonAvailable()
		{
			return MessengerParams.getImFeatures().aiAssistantMcpSelectorAvailable;
		}

		static get isSearchModeButtonAvailable()
		{
			const features = MessengerParams.getImFeatures();

			return features.isCopilotForceSearchAvailable
				&& features.isCopilotWebSearchEnabledByAdmin;
		}

		static get isAgentButtonAvailable()
		{
			return MessengerParams.getImFeatures().isAiAssistantAgentModeAvailable;
		}

		/**
		 * Voice dictation in a one-to-one chat with the copilot.
		 *
		 * Triple-gating:
		 *   - server flag isCopilotDictationAvailable from getImFeatures(), false as well when
		 *     the recognition is inactive on the portal;
		 *   - build flag NativeFeatureName.chatDictationPanel — the input panel has the dictation mode;
		 *   - build flag NativeFeatureName.mediaVoiceRecorder — the build ships the voice recorder.
		 *
		 * nativeRequire('media').voiceRecorder is not a signal: iOS exports the key in every build.
		 *
		 * @return {boolean}
		 */
		static get isDictationAvailable()
		{
			return (
				MessengerParams.getImFeatures().isCopilotDictationAvailable === true
				&& Feature.nativeFeature.isFeatureEnabled(NativeFeatureName.chatDictationPanel)
				&& Feature.nativeFeature.isFeatureEnabled(NativeFeatureName.mediaVoiceRecorder)
			);
		}

		static get isAiRequestTemplatesAvailable()
		{
			return MessengerParams.getImFeatures().isAiRequestTemplatesAvailable;
		}

		/**
		 * @return {?number} the limit of the server, or null when there is none
		 */
		static get aiRequestTemplateTitleLimit()
		{
			return getAiRequestTemplateLimit('titleLength');
		}

		/**
		 * @return {?number}
		 */
		static get aiRequestTemplateInstructionLimit()
		{
			return getAiRequestTemplateLimit('instructionLength');
		}

		static get isAssistantMarketButtonAvailable()
		{
			return this.isAssistantButtonsSupported
				&& Feature.nativeFeature?.isFeatureEnabled('chat_mention_actions')
				&& MessengerParams.isMarketAvailable();
		}

		static get isVibecodeButtonAvailable()
		{
			return MessengerParams.getVibecodeButtonAvailable();
		}

		static get isVibecodeRecentActionAvailable()
		{
			return MessengerParams.isVibecodeRecentActionAvailable();
		}

		static get isVibecodeNewAppsBadgeAvailable()
		{
			return MessengerParams.isVibecodeNewAppsBadgeAvailable();
		}

		static get isVibecodeAppChatSendPermissionAvailable()
		{
			return MessengerParams.isVibecodeAppChatSendPermissionAvailable();
		}

		static get isNativeStickerMessageSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_sticker_type') ?? false;
		}

		static get isEmptyFilterIconSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('ws_empty_filter') ?? false;
		}

		static get isWelcomeScreenCreationGeometryEnabled()
		{
			return Feature.nativeFeature?.isFeatureEnabled('welcome_screen_creation_geometry_v1') === true;
		}

		static get isWelcomeScreenLayoutComponentSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('welcome_screen_layout_component') ?? false;
		}

		static get isAddingUserByMentionAvailable()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_mention_actions');
		}

		static get isBannerButtonNewlineSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_banner_button_newline') ?? false;
		}

		static get isFootnoteMessageIdAvailable()
		{
			return Feature.nativeFeature?.isFeatureEnabled('footnote_message_id') ?? false;
		}

		static get isBlockMessageAvailable()
		{
			return this.isBlockMessageSupported;
		}

		static get isBlockMessageSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_builder');
		}

		/**
		 * Native capability for the footer of a builder block: the rows of buttons or chips the
		 * application draws under the block content ('chat_builder_buttons').
		 *
		 * The flag is separate from 'chat_builder': released builds can render blocks
		 * without supporting the footer, which the client must hide in that case.
		 *
		 * @return {boolean}
		 */
		static get isMessageBlockFooterSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_builder_buttons') ?? false;
		}

		/**
		 * Native capability for a footer element without a caption ('chat_builder_footer_icon_only'):
		 * a build that declares it accepts a button or chip with an empty text and draws only its icon.
		 *
		 * The key is set at build time and is the same for iOS and Android.
		 *
		 * @return {boolean}
		 */
		static get isMessageBlockFooterIconOnlySupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_builder_footer_icon_only') ?? false;
		}

		/**
		 * Server FEAT flag isMessageBlockFooterAvailable from getImFeatures()
		 * (backend Option im/message_block_footer_available, default off).
		 *
		 * Defensive client gate next to the native capability above: the server stops giving the
		 * footer out once the flag is off, but a footer that reached the device earlier stays —
		 * in the local database, in a broadcast event (PushFormat sends the footer to everyone)
		 * and on a screen drawn before the flag was switched. A tap on such a button is refused
		 * with FOOTER_NOT_AVAILABLE and the refusal is not shown to the person, so without this
		 * gate switching the flag off leaves dead buttons behind.
		 *
		 * @return {boolean}
		 */
		static get isMessageBlockFooterAvailable()
		{
			return MessengerParams.getImFeatures().isMessageBlockFooterAvailable === true;
		}

		/**
		 * Server FEAT flag isMessageFormBlockAvailable from getImFeatures()
		 * (backend Option im/message_form_block_available, default off).
		 *
		 * Defensive client gate for the interactive form block: when false, mobile must not
		 * treat a `form` block element as supported and renders it through the unsupported-block
		 * path (see BlockMessage#gateUnsupportedFormBlock). The block message itself is already
		 * capability-gated by isBlockMessageAvailable (native 'chat_builder'); the form has no
		 * dedicated native capability, so no extra native flag is combined here.
		 */
		static get isMessageFormBlockAvailable()
		{
			return MessengerParams.getImFeatures().isMessageFormBlockAvailable === true;
		}

		/**
		 * Server FEAT flag isMessageFileAudioBlockAvailable from getImFeatures()
		 * (backend Option im/message_file_audio_block_available, default off).
		 *
		 * Defensive client gate for the `file` and `audio` block elements, the way
		 * isMessageFormBlockAvailable gates the form. It closes more than the rendering: the block
		 * files of the message menu (MessageHelper#getBlockFiles) and the block branch of the audio
		 * resolver (MessageHelper.resolveAudioFile) read it too.
		 *
		 * @return {boolean}
		 */
		static get isMessageFileAudioBlockAvailable()
		{
			return MessengerParams.getImFeatures().isMessageFileAudioBlockAvailable === true;
		}

		static get isCopilotAnimatedScrollSupported()
		{
			return Feature.isBitrixGptV2Available && (Feature.nativeFeature?.isFeatureEnabled('chat_bitrixgpt_scroll') ?? false);
		}

		static get isChatDialogTextFieldActionsSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_textfield_stylable');
		}

		static get isChatDialogTextFieldMultiLevelActionsSupported()
		{
			return Feature.isChatDialogTextFieldActionsSupported
				&& Application.getPlatform() === 'ios'
				&& parseInt(device.version, 10) >= 16
			;
		}

		static get isMultilevelMessageMenuSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_multilevel_menu') ?? false;
		}

		/**
		 * Single source of both availability flags of the text selection mechanics: linkLongTap of the
		 * chat widget settings and textSelection of the message menu payload. It mirrors the native
		 * capability the native side reads as its own kill switch; there is no portal option and no
		 * second switch of our own.
		 *
		 * @return {boolean}
		 */
		static get isMessageTextSelectionAvailable()
		{
			return Feature.nativeFeature?.isFeatureEnabled(NativeFeatureName.chatTextSelection) ?? false;
		}

		static get isChatDialogExpandingQuoteSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_message_quote_expanding');
		}

		static get isChatDialogCompactQuoteSupported()
		{
			return Feature.isChatDialogExpandingQuoteSupported;
		}

		static get isChatWithGuestsAvailable()
		{
			return MessengerParams.getImFeatures().isChatWithGuestsAvailable;
		}

		static get isNestedChatAvailable()
		{
			return MessengerParams.getImFeatures().isNestedChatAvailable;
		}

		static get isFolderScopedPinsAvailable()
		{
			return MessengerParams.getImFeatures().isFolderScopedPinsAvailable === true;
		}

		static get isMessageActionsSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_message_actions_v1') ?? false;
		}

		static get isSystemMessageStyleSupported()
		{
			return Feature.nativeFeature?.isFeatureEnabled('chat_additional_styles') ?? false;
		}

		static get isRecentMultiBadgeAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_recent_multi_badge');
		}

		static get isRecentItemButtonAvailable()
		{
			return Feature.nativeFeature.isFeatureEnabled(NativeFeatureName.chatRecentItemButton);
		}

		static get isChatRecentSubtitleAvatarSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('chat_recent_subtitle_avatar');
		}

		/**
		 * Why chat folders are closed. The build is told apart from the user on purpose: an
		 * application that cannot do folders is offered an update, while the application of a guest
		 * is fine and folders are closed to a guest by the portal.
		 *
		 * A reason added here reaches no screen by itself: the "All" tab lists the reasons that are
		 * offered the update one by one (config/src/global/all.js), so a new reason of the
		 * application falls into the greeting of an empty messenger - the silent refusal the update
		 * screen was built against. Add it to that list as well, or decide there that it belongs to
		 * the user and the greeting is right for it.
		 */
		static ChatFoldersUnavailabilityReason = Object.freeze({
			outdatedApplication: 'outdatedApplication',
			guest: 'guest',
			unsupportedTabsWidget: 'unsupportedTabsWidget',
		});

		/**
		 * @return {string|null} a value of Feature.ChatFoldersUnavailabilityReason, null when folders are available
		 */
		static getChatFoldersUnavailabilityReason()
		{
			// an iOS build below 5.6.300 crashes fatally on a tab added with selectable: false (daec57d40acb)
			if (Application.getPlatform() === 'ios' && !isAppVersionAtLeast('5.6.300'))
			{
				return Feature.ChatFoldersUnavailabilityReason.outdatedApplication;
			}

			if (MessengerParams.getUserInfo()?.type === UserType.guest)
			{
				return Feature.ChatFoldersUnavailabilityReason.guest;
			}

			if (!Feature.isTabsWidgetApiV3Supported)
			{
				return Feature.ChatFoldersUnavailabilityReason.unsupportedTabsWidget;
			}

			return null;
		}

		static get isChatFoldersAvailable()
		{
			return Feature.getChatFoldersUnavailabilityReason() === null;
		}

		/**
		 * The rule of the folder is a feature of its own, standing under the folders themselves:
		 * a portal without folders has nothing to put a rule on.
		 *
		 * @return {boolean}
		 */
		static get isFolderMuteAvailable()
		{
			return MessengerParams.getImFeatures().isFolderMuteAvailable === true;
		}

		static get isAttachChatToProjectAvailable()
		{
			return MessengerParams.getImFeatures().isAttachChatToProjectAvailable === true;
		}

		/**
		 * Single gate of the scheduled messages feature: it closes the input row button, the sidebar
		 * row, the section and the sheet at once. The entry points rely on independent build
		 * capabilities, and a build where a message can be scheduled but never seen again is worse
		 * than a disabled feature.
		 *
		 * Conjunction of three conditions:
		 *   - server flag isScheduledMessagesAvailable from getImFeatures();
		 *   - sidebar of the new kind, the only way into the section (native api >= 60);
		 *   - native 'chat_input_buttons', the build capability behind the input row button.
		 *
		 * isChatBotCommandsButtonAvailable is deliberately not reused: it also asks for the bot
		 * commands server flag, which would put out scheduling on a portal with commands disabled.
		 *
		 * @return {boolean}
		 */
		static get isScheduledMessagesAvailable()
		{
			return MessengerParams.getImFeatures().isScheduledMessagesAvailable === true
				&& Feature.isSidebarV2Enabled
				&& Feature.nativeFeature.isFeatureEnabled('chat_input_buttons');
		}

		/**
		 * FLAG-01: threads outside the channel family (server Option im/chat_threads_available).
		 *
		 * Single-gated on purpose (Q-1): a thread reaches the native side as a channel comment,
		 * so no native capability is involved and none is combined here. Readiness of the build is
		 * the presence of this getter and its callers: an older build has no branch reading the flag.
		 *
		 * Gates creation, posting and the entry points; reading an existing thread does not depend on
		 * it, and the channel family bypasses it entirely (see DialogHelper.hostsDiscussions).
		 *
		 * @return {boolean}
		 */
		static get isChatThreadsAvailable()
		{
			return MessengerParams.getImFeatures().isChatThreadsAvailable === true;
		}

		static get isMessageDateNavigationAvailable()
		{
			return MessengerParams.getImFeatures().isMessageDateNavigationAvailable === true;
		}

		/**
		 * Entry point of the chat date calendar. The server flag alone is not enough: the
		 * unavailable-day state and the ban on picking such a day live in the calendar of the
		 * native API v2, so a build without it cannot fulfil the feature at all.
		 *
		 * @return {boolean}
		 */
		static get isMessageDateNavigationEnabled()
		{
			return Feature.isMessageDateNavigationAvailable
				&& Feature.nativeFeature.isFeatureEnabled('jnlayout_calendar_api_v2');
		}

		/**
		 * Whether the build carries a button of its own in the search bar at all - a property of the
		 * application and of nothing else. It is what says whether the method may be called, so it
		 * must NOT depend on the feature: a button already on screen has to be removable after the
		 * server takes the feature away, and the removal goes through the very same method.
		 *
		 * @return {boolean}
		 */
		static get isSearchBarRightButtonSupported()
		{
			return Feature.nativeFeature.isFeatureEnabled('jnsearch_right_button_v1');
		}

		/**
		 * Shape of the entry point inside the chat search: builds with a button of their own in the
		 * search bar show it there, the rest keep the pinned row of the result list. Availability of
		 * the feature itself stays with isMessageDateNavigationEnabled.
		 *
		 * @return {boolean}
		 */
		static get isMessageDateNavigationSearchButtonEnabled()
		{
			return Feature.isMessageDateNavigationAvailable
				&& Feature.isSearchBarRightButtonSupported;
		}

		/**
		 * Server flag isCheckInAvailable from getImFeatures(): the check-in domain answers whether the
		 * entry point is open for this user. It opens the entry point only - the right to send a given
		 * check-in still belongs to the server checks of the domain.
		 *
		 * @return {boolean}
		 */
		static get isCheckInAvailable()
		{
			return MessengerParams.getImFeatures().isCheckInAvailable === true;
		}

		/**
		 * Server FEAT flag isPersonalPinAvailable from getImFeatures()
		 * (backend Option im/personal_pin_available, default off).
		 *
		 * Full switch of the personal pin: with the flag down the personal set is not filled from
		 * any source and the entry points of the user are not shown. It answers a second question
		 * too, whether the server knows the feature at all: on a box the application can be newer
		 * than the portal.
		 *
		 * @return {boolean}
		 */
		static get isPersonalPinAvailable()
		{
			return MessengerParams.getImFeatures().isPersonalPinAvailable === true;
		}

		/**
		 * Server flag IS_RECENT_LIGHT_REFRESH_AVAILABLE: the portal knows the light fragments of the
		 * recent list and the option of the refresh is on.
		 *
		 * No native probe stands next to it, and that is deliberate: the light refresh is a question
		 * to the portal and not to the build, so every application reaching this code is able to ask
		 * for the fragments. With the flag down the chats tab keeps requesting the full list.
		 *
		 * @return {boolean}
		 */
		static get isRecentLightRefreshAvailable()
		{
			return MessengerParams.isRecentLightRefreshAvailable();
		}
	}

	module.exports = { Feature, MobileFeature };
});
