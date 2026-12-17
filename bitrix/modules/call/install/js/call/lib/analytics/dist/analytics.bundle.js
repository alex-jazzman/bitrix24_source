/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
(function (exports, main_core, ui_analytics, im_v2_const, im_v2_lib_analytics, call_const) {
	'use strict';

	const AnalyticsEvent = Object.freeze({
		clickScreenshare: 'click_screenshare',
		startScreenshare: 'start_screenshare',
		finishScreenshare: 'finish_screenshare',
		connect: 'connect',
		startCall: 'start_call',
		startCallCollab: 'start_call_collab',
		connectCallCollab: 'connect_call_collab',
		reconnect: 'reconnect',
		reconnectResult: 'reconnect_result',
		addUser: 'add_user',
		disconnect: 'disconnect',
		finishCall: 'finish_call',
		clickRecord: 'click_record',
		recordStart: 'record_start',
		recordStop: 'record_stop',
		recordPaused: 'record_paused',
		recordResumed: 'record_resumed',
		recordDelete: 'record_delete',
		clickAnswer: 'click_answer',
		clickDeny: 'click_deny',
		cameraOn: 'camera_on',
		cameraOff: 'camera_off',
		micOn: 'mic_on',
		micOff: 'mic_off',
		clickUserFrame: 'click_user_frame',
		handOn: 'hand_on',
		clickChat: 'click_chat',
		click: 'click',
		create: 'create',
		edit: 'edit',
		save: 'save',
		upload: 'upload',
		openResume: 'open_resume',
		clickCallButton: 'click_call_button',
		clickStartConf: 'click_start_conf',
		clickJoin: 'click_join',
		aiRecordStart: 'ai_record_start',
		aiOn: 'ai_on',
		aiOff: 'ai_off',
		openTab: 'open_tab',
		openSlider: 'open_slider',
		clickCreateEvent: 'click_create_event',
		clickCreateTask: 'click_create_task',
		viewPopup: 'view_popup',
		viewNotification: 'view_notification',
		clickTimeCode: 'click_timecode',
		playRecord: 'play_record',
		clickAiOff: 'click_ai_off',
		delete: 'delete',
		openSettings: 'open_settings',
		restrictCamera: 'restrict_camera',
		restrictMic: 'restrict_mic',
		restrictScreenshare: 'restrict_screenshare',
		allCamerasOff: 'all_cameras_off',
		allMicOff: 'all_mic_off',
		allScreenshareOff: 'all_screenshare_off',
		userCameraOff: 'user_camera_off',
		userMicOff: 'user_mic_off',
		userScreenshareOff: 'user_screenshare_off',
		deleteUser: 'delete_user',
		denyRequest: 'deny_request',
		approveRequest: 'approve_request',
		joinCall: 'join_call',
		clickOpenSlots: 'click_open_slots',
		clickBooking: 'click_booking',
		openSection: 'open_section',
		backgroundEffectOn: 'background_effect_on',
		backgroundEffectOff: 'background_effect_off',
		backgroundHiddenPerformance: 'background_hidden_performance',
		backgroundHiddenBrowser: 'background_hidden_browser',
		backgroundError: 'background_error',
		backgroundPromoShow: 'background_promo_show',
		backgroundPromoClose: 'background_promo_close',
		backgroundPromoSettings: 'background_promo_settings',
		syncTabBannerView: 'view_popup',
		syncTabBannerButtonClick: 'click_sync'
	});
	const AnalyticsTool = Object.freeze({
		im: 'im',
		ai: 'ai',
		task: 'task',
		sync: 'sync'
	});
	const AnalyticsCategory = Object.freeze({
		call: 'call',
		callDocs: 'call_docs',
		messenger: 'messenger',
		callsOperations: 'calls_operations',
		chatOperations: 'chat_operations',
		callFollowup: 'call_followup',
		callRecord: 'call_record',
		collabCall: 'collab_call',
		callBackground: 'call_background',
		sync: 'sync',
		syncPopup: 'sync_popup'
	});
	const AnalyticsType = Object.freeze({
		private: 'private',
		group: 'group',
		videoconf: 'videoconf',
		video: 'video',
		audio: 'audio',
		resume: 'resume',
		doc: 'doc',
		presentation: 'presentation',
		sheet: 'sheet',
		privateCall: 'private',
		groupCall: 'group',
		aiOn: 'ai_on',
		turnOnAi: 'turn_on_ai',
		sync: 'sync',
		syncTabPromo: 'synctabpromo'
	});
	const AnalyticsSection = Object.freeze({
		callWindow: 'call_window',
		callPopup: 'call_popup',
		chatList: 'chat_list',
		chatWindow: 'chat_window',
		taskChat: 'task_chat',
		taskCard: 'task_card',
		chatTasks: 'chat_tasks',
		callMessage: 'call_message',
		callFollowup: 'call_followup',
		call: 'call',
		syncPage: 'sync_page',
		im: 'im'
	});
	const AnalyticsSubSection = Object.freeze({
		finishButton: 'finish_button',
		contextMenu: 'context_menu',
		window: 'window',
		taskCard: 'task_card',
		mainButton: 'main_button'
	});
	const AnalyticsElement = Object.freeze({
		answerButton: 'answer_button',
		joinButton: 'join_button',
		videocall: 'videocall',
		audiocall: 'audiocall',
		recordButton: 'record_button',
		disconnectButton: 'disconnect_button',
		finishForAllButton: 'finish_for_all_button',
		videoButton: 'video_button',
		audioButton: 'audio_button',
		startButton: 'start_button',
		initialBanner: 'initial_banner',
		startMessage: 'start_message',
		finishMessage: 'finish_message',
		micButton: 'mic_button',
		pushToTalk: 'push_to_talk'
	});
	const AnalyticsStatus = Object.freeze({
		success: 'success',
		decline: 'decline',
		busy: 'busy',
		noAnswer: 'no_answer',
		quit: 'quit',
		lastUserLeft: 'last_user_left',
		finishedForAll: 'finished_for_all',
		privateToGroup: 'private_to_group',
		notRecovered: 'not_recovered',
		notConnected: 'not_connected',
		escalated: 'escalated'
	});
	const AnalyticsDeviceStatus = Object.freeze({
		videoOn: 'video_on',
		videoOff: 'video_off',
		micOn: 'mic_on',
		micOff: 'mic_off'
	});
	const AnalyticsAIStatus = Object.freeze({
		aiOn: 'ai_on',
		aiOff: 'ai_off'
	});
	const AnalyticsVpnStatus = Object.freeze({
		vpnOn: 'vpn_on',
		vpnOff: 'vpn_off'
	});
	const AnalyticsStorageType = Object.freeze({
		cloud: 'cloud',
		local: 'local'
	});
	const AnalyticsBackgroundEffect = Object.freeze({
		blurSoft: 'blur_soft',
		blurHard: 'blur_hard',
		image: 'image'
	});

	function isEmptyValue(value) {
		return main_core.Type.isNil(value) || value === '';
	}
	function sendCallAnalytics(payload) {
		const filledFields = Object.entries(payload).filter(([, value]) => !isEmptyValue(value));
		ui_analytics.sendData(Object.fromEntries(filledFields));
	}
	function buildOptionalParam(key, value) {
		return isEmptyValue(value) ? {} : buildParam(key, value);
	}
	function buildPrefixedParam(key, prefix, value) {
		return isEmptyValue(value) ? {} : buildParam(key, `${prefix}_${value}`);
	}
	function buildCallIdParam(callId) {
		const hasIdentifier = !main_core.Type.isNil(callId) && callId !== '' && callId !== 0;
		return hasIdentifier ? {
			p5: `callId_${callId}`
		} : {};
	}
	function buildParam(key, value) {
		const param = {};
		param[key] = value;
		return param;
	}

	const PRESET_TOOL_MAP = {
		sync: AnalyticsTool.sync
	};
	const ERROR_STATUS_PREFIX = 'error_';
	const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';
	const ERROR_CODE_MAX_LENGTH = 90;
	function getCallTool() {
		const presetCode = main_core.Extension.getSettings('call.core').get('activePresetCode', '');
		return PRESET_TOOL_MAP[presetCode] ?? AnalyticsTool.im;
	}
	function shouldSendToggleMicrophone(command) {
		if (!command.applied) {
			return false;
		}
		return !(command.source === AnalyticsElement.pushToTalk && command.muted);
	}
	function toAnalyticsErrorStatus(errorCode) {
		if (!main_core.Type.isStringFilled(errorCode)) {
			return `${ERROR_STATUS_PREFIX}${UNKNOWN_ERROR_CODE}`;
		}
		const normalized = errorCode.slice(0, ERROR_CODE_MAX_LENGTH * 2).replaceAll(/([\da-z])([A-Z])/g, '$1_$2').replaceAll(/([A-Z])([A-Z][a-z])/g, '$1_$2').toUpperCase().replaceAll(/[^\dA-Z]/g, '_').slice(0, ERROR_CODE_MAX_LENGTH);
		return `${ERROR_STATUS_PREFIX}${normalized}`;
	}
	function safeDecode(value) {
		if (!value || !main_core.Type.isString(value)) {
			return value;
		}
		if (!value.includes('%')) {
			return value;
		}
		try {
			const decoded = decodeURIComponent(value);
			if (decoded.includes('%25') || decoded !== value && decoded.includes('%')) {
				return decodeURIComponent(decoded);
			}
			return decoded;
		} catch {
			return value;
		}
	}
	function buildErrorStatus(errorCode) {
		return safeDecode(`error_${errorCode}`).replaceAll(/\s+/g, '_');
	}
	function normalizeChatId(chatId) {
		if (!chatId) {
			return 0;
		}
		return chatId.includes('chat') ? chatId.replace('chat', '') : chatId;
	}
	function dropUnpairedSurrogates(value) {
		return [...value].filter(character => character.length > 1 || !/[\uD800-\uDFFF]/.test(character)).join('');
	}
	function cutKeepingSurrogatePairWhole(value, maxLength) {
		return value.slice(0, maxLength).replace(/[\uD800-\uDBFF]$/, '');
	}

	const BlurMode = {
		Soft: 'soft',
		Hard: 'hard',
		Image: 'image'
	};
	const GateReason = {
		Flag: 'flag',
		Desktop: 'desktop',
		Browser: 'browser'
	};
	const BackgroundEffectByMode = {
		[BlurMode.Soft]: AnalyticsBackgroundEffect.blurSoft,
		[BlurMode.Hard]: AnalyticsBackgroundEffect.blurHard,
		[BlurMode.Image]: AnalyticsBackgroundEffect.image
	};
	class Background {
		onBackgroundUnavailable(params) {
			if (params.reason === GateReason.Flag || params.reason === GateReason.Desktop) {
				return;
			}
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callBackground,
				event: params.reason === GateReason.Browser ? AnalyticsEvent.backgroundHiddenBrowser : AnalyticsEvent.backgroundHiddenPerformance,
				type: params.reason,
				...buildPrefixedParam('p1', 'cores', params.cores ?? 0),
				...buildPrefixedParam('p2', 'memoryGb', params.memory),
				...buildPrefixedParam('p3', 'avgFrameMs', Math.round(params.avgFrameMs ?? 0)),
				...buildCallIdParam(params.callId)
			});
		}
		onBackgroundEffectChange(params) {
			const effect = BackgroundEffectByMode[params.mode];
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callBackground,
				event: effect ? AnalyticsEvent.backgroundEffectOn : AnalyticsEvent.backgroundEffectOff,
				type: effect ?? params.mode,
				...buildCallIdParam(params.callId)
			});
		}
		onBackgroundError(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callBackground,
				event: AnalyticsEvent.backgroundError,
				type: params.errorType,
				...buildCallIdParam(params.callId)
			});
		}
		onBackgroundPromoShow(params = {}) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callBackground,
				event: AnalyticsEvent.backgroundPromoShow,
				c_section: AnalyticsSection.callWindow,
				...buildCallIdParam(params.callId)
			});
		}
		onBackgroundPromoClose(params = {}) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callBackground,
				event: AnalyticsEvent.backgroundPromoClose,
				c_section: AnalyticsSection.callWindow,
				...buildCallIdParam(params.callId)
			});
		}
		onBackgroundPromoSettingsOpen(params = {}) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callBackground,
				event: AnalyticsEvent.backgroundPromoSettings,
				c_section: AnalyticsSection.callWindow,
				...buildCallIdParam(params.callId)
			});
		}
	}

	const CALL_ALREADY_FINISHED_STATUS = 'call_already_finished';
	const RAW_RESPONSE_BODY_ERROR_CODE = 'UnexpectedResponse';
	const ERROR_NAME_PARAM_PREFIX = 'errorName_';
	function buildErrorMessageParam(errorMessage, errorCode, errorName) {
		if (errorCode === RAW_RESPONSE_BODY_ERROR_CODE) {
			return {};
		}
		const message = errorMessage ? dropUnpairedSurrogates(errorMessage.replaceAll('_', '-')) : '';
		if (message) {
			return {
				p3: cutKeepingSurrogatePairWhole(`msg_${message}`, 100)
			};
		}
		const name = errorName ? dropUnpairedSurrogates(errorName.replaceAll('_', '-')) : '';
		if (!name) {
			return {};
		}
		return {
			p3: cutKeepingSurrogatePairWhole(`${ERROR_NAME_PARAM_PREFIX}${name}`, 100)
		};
	}
	class CallLifecycle {
		#buildJoinErrorStatus(params) {
			if (params.isRoomClosed) {
				return CALL_ALREADY_FINISHED_STATUS;
			}
			return buildErrorStatus(params.errorCode);
		}
		onAnswerConference(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickAnswer,
				type: AnalyticsType.videoconf,
				c_section: AnalyticsSection.callPopup,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onDeclineConference(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickDeny,
				type: AnalyticsType.videoconf,
				c_section: AnalyticsSection.callPopup,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onStartVideoconf(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.startCall,
				type: AnalyticsType.videoconf,
				c_element: params.withVideo ? AnalyticsElement.videoButton : AnalyticsElement.audioButton,
				status: params.status,
				p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
				...buildPrefixedParam('p2', 'chatUserCount', params.userCounter),
				p3: params.isCopilotActive ? AnalyticsAIStatus.aiOn : AnalyticsAIStatus.aiOff,
				p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onJoinVideoconf(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.connect,
				type: AnalyticsType.videoconf,
				c_element: params.withVideo ? AnalyticsElement.videoButton : AnalyticsElement.audioButton,
				status: params.status,
				p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
				p2: params.mediaParams.audio ? AnalyticsDeviceStatus.micOn : AnalyticsDeviceStatus.micOff,
				p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onStartCall(params) {
			const chatType = params.associatedEntity?.advanced?.chatType;
			if (chatType === im_v2_const.ChatType.collab && params.status === AnalyticsStatus.success) {
				sendCallAnalytics({
					tool: getCallTool(),
					category: AnalyticsCategory.collabCall,
					event: AnalyticsEvent.startCallCollab,
					type: params.callType,
					status: params.status,
					...buildOptionalParam('p4', im_v2_lib_analytics.getCollabId(Number(normalizeChatId(params.associatedEntity.id)))),
					...buildPrefixedParam('p5', 'callId', params.callId)
				});
			} else if (chatType === im_v2_const.ChatType.collab && params.status !== AnalyticsStatus.success) {
				return;
			}
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.startCall,
				type: params.callType,
				status: params.status,
				p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
				...buildPrefixedParam('p2', 'chatUserCount', params.associatedEntity?.userCounter),
				p3: params.isCopilotActive ? AnalyticsAIStatus.aiOn : AnalyticsAIStatus.aiOff,
				p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onStartCallError(params) {
			if (params.isOffline) {
				return;
			}
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.startCall,
				type: params.callType,
				status: buildErrorStatus(params.errorCode),
				p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildCallIdParam(params.callId),
				...buildErrorMessageParam(params.errorMessage, params.errorCode, params.errorName)
			});
		}
		onJoinCall(params) {
			const chatType = params.associatedEntity?.advanced?.chatType;
			if (chatType === im_v2_const.ChatType.collab && params.status === AnalyticsStatus.success) {
				sendCallAnalytics({
					tool: getCallTool(),
					category: AnalyticsCategory.collabCall,
					event: AnalyticsEvent.connectCallCollab,
					type: params.callType,
					status: params.status,
					...buildPrefixedParam('p4', 'collabId', params.associatedEntity.advanced.entityId),
					...buildPrefixedParam('p5', 'callId', params.callId)
				});
			} else if (chatType === im_v2_const.ChatType.collab && params.status !== AnalyticsStatus.success) {
				return;
			}
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.connect,
				type: params.callType,
				...buildOptionalParam('c_section', params.section),
				...buildOptionalParam('c_element', params.element),
				status: params.status,
				...this.#buildDeviceParams(params.mediaParams),
				p3: im_v2_lib_analytics.getUserType(),
				p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		#buildDeviceParams(mediaParams) {
			if (!mediaParams) {
				return {};
			}
			return {
				p1: mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
				p2: mediaParams.audio ? AnalyticsDeviceStatus.micOn : AnalyticsDeviceStatus.micOff
			};
		}
		onJoinCallError(params) {
			if (params.isOffline && !params.isRoomClosed) {
				return;
			}
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.connect,
				type: params.callType,
				status: this.#buildJoinErrorStatus(params),
				p4: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildCallIdParam(params.callId),
				...buildErrorMessageParam(params.errorMessage, params.errorCode, params.errorName)
			});
		}
		onDisconnectCall(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.disconnect,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				c_sub_section: params.subSection,
				status: AnalyticsStatus.quit,
				p1: params.mediaParams.video ? AnalyticsDeviceStatus.videoOn : AnalyticsDeviceStatus.videoOff,
				p2: params.mediaParams.audio ? AnalyticsDeviceStatus.micOn : AnalyticsDeviceStatus.micOff,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onFinishCall(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.finishCall,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				status: params.status,
				...buildPrefixedParam('p1', 'callLength', params.callLength),
				...buildPrefixedParam('p3', 'maxUserCount', params.callUsersCount),
				...buildPrefixedParam('p4', 'chatId', normalizeChatId(params.chatId)),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	class CallWindow {
		onInviteUser(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.addUser,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				...buildPrefixedParam('p4', 'chatId', normalizeChatId(params.chatId)),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onToggleCamera(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: params.video ? AnalyticsEvent.cameraOn : AnalyticsEvent.cameraOff,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onToggleMicrophone(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: params.muted ? AnalyticsEvent.micOff : AnalyticsEvent.micOn,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				c_element: params.source ?? AnalyticsElement.micButton,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onClickUser(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickUserFrame,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				c_sub_section: params.layout.toLowerCase(),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onFloorRequest(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.handOn,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onShowChat(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickChat,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onOpenCallSettings(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.openSettings,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	class ChatCallClick {
		onChatHeaderStartCallClick(params) {
			this.#sendTaskCardCallClick(params.dialog, params.callType);
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.messenger,
				event: AnalyticsEvent.clickCallButton,
				type: this.#getCallTypeParam(params.dialog.type),
				c_section: this.#getSectionParamByChatType(params.dialog.type),
				c_sub_section: AnalyticsSubSection.window,
				c_element: this.#getCallElementParam(params.callType),
				...this.#buildCollabParam(params.dialog),
				...buildPrefixedParam('p5', 'chatId', params.dialog.chatId)
			});
		}
		onContextMenuStartCallClick(params) {
			this.#sendTaskCardCallClick(params.context, params.callType);
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.messenger,
				event: AnalyticsEvent.clickCallButton,
				type: this.#getCallTypeParam(params.context.type),
				c_section: this.#getSectionParamByChatType(params.context.type),
				c_sub_section: AnalyticsSubSection.contextMenu,
				c_element: this.#getCallElementParam(params.callType),
				...this.#buildCollabParam(params.context),
				...buildPrefixedParam('p5', 'chatId', params.context.chatId)
			});
		}
		#getCallElementParam(callType) {
			return callType === call_const.CallTypes.video.id ? AnalyticsElement.videocall : AnalyticsElement.audiocall;
		}
		#getCallTypeParam(type) {
			return type === im_v2_const.ChatType.user ? AnalyticsType.private : AnalyticsType.group;
		}
		#buildCollabParam(dialogData) {
			const {
				type,
				chatId
			} = dialogData;
			const isCollab = type === im_v2_const.ChatType.collab;
			const hasChatId = chatId !== undefined;
			if (!isCollab || !hasChatId) {
				return {};
			}
			return buildOptionalParam('p4', im_v2_lib_analytics.getCollabId(chatId));
		}
		#getSectionParamByChatType(chatType) {
			const isTaskChat = chatType === im_v2_const.ChatType.taskComments;
			if (!isTaskChat) {
				return AnalyticsSection.chatWindow;
			}
			return this.#isTaskCardSliderOpen() ? AnalyticsSection.taskCard : AnalyticsSection.taskChat;
		}
		#isTaskCardSliderOpen() {
			const topSlider = BX.SidePanel?.Instance?.getTopSlider();
			return topSlider !== null && topSlider !== undefined && /\/tasks\/task\/view\/\d+\//.test(topSlider.getUrl());
		}
		#getTaskIdParam(dialogData) {
			const isTaskChat = dialogData?.type === im_v2_const.ChatType.taskComments;
			if (!isTaskChat) {
				return '';
			}
			const taskId = Number.parseInt(String(dialogData?.entityLink?.id), 10);
			if (!Number.isInteger(taskId)) {
				return 'taskId_0';
			}
			return `taskId_${taskId}`;
		}
		#sendTaskCardCallClick(dialogData, callType) {
			const isTaskChat = dialogData?.type === im_v2_const.ChatType.taskComments;
			if (!isTaskChat) {
				return;
			}
			const taskIdParam = this.#getTaskIdParam(dialogData);
			if (!taskIdParam) {
				return;
			}
			sendCallAnalytics({
				tool: AnalyticsTool.task,
				category: AnalyticsCategory.chatOperations,
				event: AnalyticsEvent.clickCallButton,
				type: callType === call_const.CallTypes.audio.id ? AnalyticsType.audio : AnalyticsType.video,
				...this.#buildTaskClickPlaceParams(),
				p1: taskIdParam
			});
		}
		#buildTaskClickPlaceParams() {
			return this.#isTaskCardSliderOpen() ? {
				c_sub_section: AnalyticsSubSection.taskCard
			} : {
				c_section: AnalyticsSection.chatTasks
			};
		}
		onStartConferenceClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickStartConf,
				type: AnalyticsType.videoconf,
				c_section: AnalyticsSection.chatWindow,
				c_element: AnalyticsElement.startButton,
				...buildPrefixedParam('p5', 'chatId', params.chatId)
			});
		}
		onChatCreationMessageStartCallClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.messenger,
				event: AnalyticsEvent.clickCallButton,
				type: AnalyticsType.groupCall,
				c_section: AnalyticsSection.chatWindow,
				c_sub_section: AnalyticsSubSection.window,
				c_element: AnalyticsElement.initialBanner,
				...buildPrefixedParam('p5', 'chatId', params.chatId)
			});
		}
		onChatStartConferenceClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickStartConf,
				type: AnalyticsType.videoconf,
				c_section: AnalyticsSection.chatWindow,
				c_element: AnalyticsElement.initialBanner,
				...buildPrefixedParam('p5', 'chatId', params.chatId)
			});
		}
		onJoinConferenceClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickJoin,
				type: AnalyticsType.videoconf,
				c_section: AnalyticsSection.chatList,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onStartCallMessageClick(params) {
			this.#onCallMessageClick(params, AnalyticsElement.startMessage);
		}
		onFinishCallMessageClick(params) {
			this.#onCallMessageClick(params, AnalyticsElement.finishMessage);
		}
		#onCallMessageClick(params, element) {
			this.#sendTaskCardCallClick(params.dialog, call_const.CallTypes.video.id);
			sendCallAnalytics({
				tool: AnalyticsTool.im,
				category: AnalyticsCategory.messenger,
				event: AnalyticsEvent.clickCallButton,
				type: this.#getCallTypeParam(params.dialog.type),
				c_section: this.#getSectionParamByChatType(params.dialog.type),
				c_element: element,
				...this.#buildCollabParam(params.dialog),
				...buildPrefixedParam('p5', 'chatId', params.dialog.chatId)
			});
		}
	}

	class Copilot {
		#callAutoStartRecordSent = [];
		onAIRecordStart(params) {
			if (params?.isAutostart && this.#callAutoStartRecordSent.includes(params.callId)) {
				return;
			}
			this.#callAutoStartRecordSent.push(params.callId);
			sendCallAnalytics({
				tool: AnalyticsTool.ai,
				category: AnalyticsCategory.callsOperations,
				event: AnalyticsEvent.aiRecordStart,
				type: params.callType,
				c_section: AnalyticsSection.callFollowup,
				status: this.#getStatus(params),
				p1: params?.isAutostart ? 'launchType_auto' : 'launchType_manual',
				...buildPrefixedParam('p2', 'chatUserCount', params.chatUserCount),
				...this.#buildUserCountParam(params.userCount),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onAIRecordStatusChanged(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: params.isAIOn ? AnalyticsEvent.aiOn : AnalyticsEvent.aiOff,
				type: params.callType,
				status: this.#getStatus(params),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		#getStatus(params) {
			return params.isFailure ? toAnalyticsErrorStatus(params.errorCode) : AnalyticsStatus.success;
		}
		#buildUserCountParam(userCount) {
			return userCount ? buildPrefixedParam('p3', 'userCount', userCount) : {};
		}
		onOpenFollowUpTab(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.openTab,
				type: params.tabName,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onOpenFollowUpSlider(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.openSlider,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onFollowUpCreateEventClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.clickCreateEvent,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onFollowUpCreateTaskClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.clickCreateTask,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onAIRestrictionsPopupShow(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.viewPopup,
				type: params.popupType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onCopilotNotifyShow(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.viewNotification,
				type: params.isCopilotActive ? AnalyticsType.aiOn : AnalyticsType.turnOnAi,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onAIRecordTimeCodeClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.clickTimeCode,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onAIPlayRecord(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.playRecord,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onClickAIOff(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickAiOff,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onSelectAIOff(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.aiOff,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onSelectAIDelete(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callFollowup,
				event: AnalyticsEvent.delete,
				type: params.callType,
				c_section: AnalyticsSection.call,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	class Documents {
		onDocumentBtnClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callDocs,
				event: AnalyticsEvent.click,
				...buildPrefixedParam('p4', 'callType', params.callType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onDocumentCreate(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callDocs,
				event: AnalyticsEvent.create,
				type: params.type,
				...buildPrefixedParam('p4', 'callType', params.callType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onDocumentClose(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callDocs,
				event: AnalyticsEvent.save,
				type: params.type,
				...buildPrefixedParam('p4', 'callType', params.callType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onDocumentUpload(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callDocs,
				event: AnalyticsEvent.upload,
				type: params.type,
				...buildPrefixedParam('p4', 'callType', params.callType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onLastResumeOpen(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callDocs,
				event: AnalyticsEvent.openResume,
				...buildPrefixedParam('p4', 'callType', params.callType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	class Moderation {
		onCallSettingsChanged(params) {
			let event = '';
			switch (params.typeOfSetting) {
				case 'mic':
					event = AnalyticsEvent.restrictMic;
					break;
				case 'cam':
					event = AnalyticsEvent.restrictCamera;
					break;
				case 'screenshare':
					event = AnalyticsEvent.restrictScreenshare;
					break;
			}
			if (event) {
				sendCallAnalytics({
					tool: getCallTool(),
					category: AnalyticsCategory.call,
					event,
					type: params.callType,
					...buildPrefixedParam('p5', 'callId', params.callId)
				});
			}
		}
		onTurnOffAllParticipansStream(params) {
			let event = '';
			switch (params.typeOfStream) {
				case 'mic':
					event = AnalyticsEvent.allMicOff;
					break;
				case 'cam':
					event = AnalyticsEvent.allCamerasOff;
					break;
				case 'screenshare':
					event = AnalyticsEvent.allScreenshareOff;
					break;
			}
			if (event) {
				sendCallAnalytics({
					tool: getCallTool(),
					category: AnalyticsCategory.call,
					event,
					type: params.callType,
					...buildPrefixedParam('p5', 'callId', params.callId)
				});
			}
		}
		onTurnOffParticipantStream(params) {
			let event = '';
			switch (params.typeOfSetting) {
				case 'mic':
					event = AnalyticsEvent.userMicOff;
					break;
				case 'cam':
					event = AnalyticsEvent.userCameraOff;
					break;
				case 'screenshare':
					event = AnalyticsEvent.userScreenshareOff;
					break;
			}
			if (event) {
				sendCallAnalytics({
					tool: getCallTool(),
					category: AnalyticsCategory.call,
					event,
					type: params.callType,
					...buildPrefixedParam('p5', 'callId', params.callId)
				});
			}
		}
		onAllowPermissionToSpeakResponse(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.approveRequest,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onDisallowPermissionToSpeakResponse(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.denyRequest,
				type: params.callType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	const REASON_TEXT_MAX_LENGTH = 100;
	function toReasonText(reason) {
		if (!reason) {
			return reason;
		}
		return cutKeepingSurrogatePairWhole(dropUnpairedSurrogates(reason.replaceAll('_', '-')), REASON_TEXT_MAX_LENGTH);
	}
	class Reconnect {
		onReconnect(params) {
			const reconnectionReasonInfo = toReasonText(params.reconnectionReasonInfo?.replace('Handling a remote offer failed: InvalidAccessError: ', '*'));
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.reconnect,
				type: params.callType,
				status: params.reconnectionReason,
				p2: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildPrefixedParam('p3', 'msg', reconnectionReasonInfo),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onReconnectResult(params) {
			const reconnectionReason = toReasonText(params.reconnectionReason);
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.reconnectResult,
				type: params.callType,
				status: safeDecode(params.status).replaceAll(/\s+/g, '_'),
				p2: params.isVpnActive ? AnalyticsVpnStatus.vpnOn : AnalyticsVpnStatus.vpnOff,
				...buildPrefixedParam('p3', 'msg', reconnectionReason),
				...buildPrefixedParam('p4', 'attemptCount', params.attemptCount),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	class Recording {
		onRecordBtnClick(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickRecord,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				c_element: AnalyticsElement.recordButton,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onRecordStart(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.recordStart,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
				...buildPrefixedParam('p1', 'recordType', params.recordType),
				...buildPrefixedParam('p3', 'recordType', params.storageType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onRecordPaused(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.recordPaused,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
				...buildPrefixedParam('p3', 'recordType', params.storageType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onRecordResumed(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.recordResumed,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
				...buildPrefixedParam('p3', 'recordType', params.storageType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onRecordDelete(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.recordDelete,
				type: params.callType,
				status: params.errorCode ? buildErrorStatus(params.errorCode) : AnalyticsStatus.success,
				...buildPrefixedParam('p3', 'recordType', params.storageType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onRecordStop(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.recordStop,
				type: params.callType,
				c_section: AnalyticsSection.callWindow,
				c_sub_section: params.subSection,
				c_element: params.element,
				...buildPrefixedParam('p1', 'recordLength', params?.recordTime),
				...buildPrefixedParam('p3', 'recordType', params.storageType),
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
		onCloudRecordPopupShow(params) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.callRecord,
				event: AnalyticsEvent.viewPopup,
				type: params.popupType,
				...buildPrefixedParam('p5', 'callId', params.callId)
			});
		}
	}

	class ScreenShare {
		onScreenShareBtnClick({
			callId,
			callType
		}) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.clickScreenshare,
				type: callType,
				c_section: AnalyticsSection.callWindow,
				...buildPrefixedParam('p5', 'callId', callId)
			});
		}
		onScreenShareStarted({
			callId,
			callType
		}) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.startScreenshare,
				type: callType,
				c_section: AnalyticsSection.callWindow,
				...buildPrefixedParam('p5', 'callId', callId)
			});
		}
		onScreenShareStopped({
			callId,
			callType,
			status,
			screenShareLength
		}) {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.call,
				event: AnalyticsEvent.finishScreenshare,
				type: callType,
				c_section: AnalyticsSection.callWindow,
				status,
				...buildPrefixedParam('p1', 'shareLength', screenShareLength),
				...buildPrefixedParam('p5', 'callId', callId)
			});
		}
	}

	class Sync {
		onOpenSection() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.openSection,
				type: AnalyticsType.sync
			});
		}
		onStartCallClick() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.clickCallButton,
				type: AnalyticsType.video,
				c_section: AnalyticsSection.syncPage,
				c_sub_section: AnalyticsSubSection.mainButton
			});
		}
		onJoinClick() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.clickJoin,
				type: AnalyticsType.video,
				c_section: AnalyticsSection.syncPage
			});
		}
		onJoinCall() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.joinCall,
				type: AnalyticsType.video,
				c_section: AnalyticsSection.syncPage
			});
		}
		onCreateEventClick() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.clickCreateEvent,
				c_section: AnalyticsSection.syncPage
			});
		}
		onOpenSlotsClick() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.clickOpenSlots,
				c_section: AnalyticsSection.syncPage
			});
		}
		onBookingClick() {
			sendCallAnalytics({
				tool: getCallTool(),
				category: AnalyticsCategory.sync,
				event: AnalyticsEvent.clickBooking,
				c_section: AnalyticsSection.syncPage
			});
		}
	}

	class SyncTabBanner {
		onBannerView() {
			this.#sendData(AnalyticsEvent.syncTabBannerView);
		}
		onButtonClick() {
			this.#sendData(AnalyticsEvent.syncTabBannerButtonClick);
		}
		#sendData(event) {
			sendCallAnalytics({
				tool: AnalyticsTool.im,
				category: AnalyticsCategory.syncPopup,
				type: AnalyticsType.syncTabPromo,
				event
			});
		}
	}

	class Analytics {
		static #instance;
		static AnalyticsType = AnalyticsType;
		static AnalyticsStatus = AnalyticsStatus;
		static AnalyticsSection = AnalyticsSection;
		static AnalyticsElement = AnalyticsElement;
		static AnalyticsSubSection = AnalyticsSubSection;
		static AnalyticsStorageType = AnalyticsStorageType;
		copilot = new Copilot();
		sync = new Sync();
		syncTabBanner = new SyncTabBanner();
		#callLifecycle = new CallLifecycle();
		#reconnect = new Reconnect();
		#screenShare = new ScreenShare();
		#recording = new Recording();
		#callWindow = new CallWindow();
		#moderation = new Moderation();
		#documents = new Documents();
		#chatCallClick = new ChatCallClick();
		#background = new Background();
		static getInstance() {
			if (!this.#instance) {
				this.#instance = new this();
			}
			return this.#instance;
		}
		safeDecode(str) {
			return safeDecode(str);
		}
		onScreenShareBtnClick(params) {
			this.#screenShare.onScreenShareBtnClick(params);
		}
		onScreenShareStarted(params) {
			this.#screenShare.onScreenShareStarted(params);
		}
		onScreenShareStopped(params) {
			this.#screenShare.onScreenShareStopped(params);
		}
		onAnswerConference(params) {
			this.#callLifecycle.onAnswerConference(params);
		}
		onDeclineConference(params) {
			this.#callLifecycle.onDeclineConference(params);
		}
		onStartVideoconf(params) {
			this.#callLifecycle.onStartVideoconf(params);
		}
		onJoinVideoconf(params) {
			this.#callLifecycle.onJoinVideoconf(params);
		}
		onStartCall(params) {
			this.#callLifecycle.onStartCall(params);
		}
		onStartCallError(params) {
			this.#callLifecycle.onStartCallError(params);
		}
		onJoinCall(params) {
			this.#callLifecycle.onJoinCall(params);
		}
		onJoinCallError(params) {
			this.#callLifecycle.onJoinCallError(params);
		}
		onReconnect(params) {
			this.#reconnect.onReconnect(params);
		}
		onReconnectResult(params) {
			this.#reconnect.onReconnectResult(params);
		}
		onInviteUser(params) {
			this.#callWindow.onInviteUser(params);
		}
		onDisconnectCall(params) {
			this.#callLifecycle.onDisconnectCall(params);
		}
		onFinishCall(params) {
			this.#callLifecycle.onFinishCall(params);
		}
		onRecordBtnClick(params) {
			this.#recording.onRecordBtnClick(params);
		}
		onRecordStart(params) {
			this.#recording.onRecordStart(params);
		}
		onRecordPaused(params) {
			this.#recording.onRecordPaused(params);
		}
		onRecordResumed(params) {
			this.#recording.onRecordResumed(params);
		}
		onRecordDelete(params) {
			this.#recording.onRecordDelete(params);
		}
		onRecordStop(params) {
			this.#recording.onRecordStop(params);
		}
		onCloudRecordPopupShow(params) {
			this.#recording.onCloudRecordPopupShow(params);
		}
		onToggleCamera(params) {
			this.#callWindow.onToggleCamera(params);
		}
		onToggleMicrophone(params) {
			this.#callWindow.onToggleMicrophone(params);
		}
		onClickUser(params) {
			this.#callWindow.onClickUser(params);
		}
		onFloorRequest(params) {
			this.#callWindow.onFloorRequest(params);
		}
		onShowChat(params) {
			this.#callWindow.onShowChat(params);
		}
		onDocumentBtnClick(params) {
			this.#documents.onDocumentBtnClick(params);
		}
		onDocumentCreate(params) {
			this.#documents.onDocumentCreate(params);
		}
		onDocumentClose(params) {
			this.#documents.onDocumentClose(params);
		}
		onDocumentUpload(params) {
			this.#documents.onDocumentUpload(params);
		}
		onLastResumeOpen(params) {
			this.#documents.onLastResumeOpen(params);
		}
		normalizeChatId(chatId) {
			return normalizeChatId(chatId);
		}
		onChatHeaderStartCallClick(params) {
			this.#chatCallClick.onChatHeaderStartCallClick(params);
		}
		onContextMenuStartCallClick(params) {
			this.#chatCallClick.onContextMenuStartCallClick(params);
		}
		onStartConferenceClick(params) {
			this.#chatCallClick.onStartConferenceClick(params);
		}
		onChatCreationMessageStartCallClick(params) {
			this.#chatCallClick.onChatCreationMessageStartCallClick(params);
		}
		onChatStartConferenceClick(params) {
			this.#chatCallClick.onChatStartConferenceClick(params);
		}
		onJoinConferenceClick(params) {
			this.#chatCallClick.onJoinConferenceClick(params);
		}
		onStartCallMessageClick(params) {
			this.#chatCallClick.onStartCallMessageClick(params);
		}
		onFinishCallMessageClick(params) {
			this.#chatCallClick.onFinishCallMessageClick(params);
		}
		onOpenCallSettings(params) {
			this.#callWindow.onOpenCallSettings(params);
		}
		onCallSettingsChanged(params) {
			this.#moderation.onCallSettingsChanged(params);
		}
		onTurnOffAllParticipansStream(params) {
			this.#moderation.onTurnOffAllParticipansStream(params);
		}
		onTurnOffParticipantStream(params) {
			this.#moderation.onTurnOffParticipantStream(params);
		}
		onAllowPermissionToSpeakResponse(params) {
			this.#moderation.onAllowPermissionToSpeakResponse(params);
		}
		onDisallowPermissionToSpeakResponse(params) {
			this.#moderation.onDisallowPermissionToSpeakResponse(params);
		}
		onBackgroundUnavailable(params) {
			this.#background.onBackgroundUnavailable(params);
		}
		onBackgroundEffectChange(params) {
			this.#background.onBackgroundEffectChange(params);
		}
		onBackgroundError(params) {
			this.#background.onBackgroundError(params);
		}
		onBackgroundPromoShow(params = {}) {
			this.#background.onBackgroundPromoShow(params);
		}
		onBackgroundPromoClose(params = {}) {
			this.#background.onBackgroundPromoClose(params);
		}
		onBackgroundPromoSettingsOpen(params = {}) {
			this.#background.onBackgroundPromoSettingsOpen(params);
		}
	}

	exports.Analytics = Analytics;
	exports.shouldSendToggleMicrophone = shouldSendToggleMicrophone;
	exports.toAnalyticsErrorStatus = toAnalyticsErrorStatus;

})(this.BX.Call.Lib = this.BX.Call.Lib || {}, BX, BX.UI.Analytics, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Call.Const);
//# sourceMappingURL=analytics.bundle.js.map
