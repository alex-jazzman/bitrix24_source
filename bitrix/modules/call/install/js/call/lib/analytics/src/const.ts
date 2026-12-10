export const AnalyticsEvent = Object.freeze({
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
	syncTabBannerButtonClick: 'click_sync',
});

export const AnalyticsTool = Object.freeze({
	im: 'im',
	ai: 'ai',
	task: 'task',
	sync: 'sync',
});

export const AnalyticsCategory = Object.freeze({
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
	syncPopup: 'sync_popup',
});

export const AnalyticsType = Object.freeze({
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
	syncTabPromo: 'synctabpromo',
});

export const AnalyticsSection = Object.freeze({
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
	im: 'im',
});

export const AnalyticsSubSection = Object.freeze({
	finishButton: 'finish_button',
	contextMenu: 'context_menu',
	window: 'window',
	taskCard: 'task_card',
	mainButton: 'main_button',
});

export const AnalyticsElement = Object.freeze({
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
	pushToTalk: 'push_to_talk',
});

export type AnalyticsElementValue = typeof AnalyticsElement[keyof typeof AnalyticsElement];

export const AnalyticsStatus = Object.freeze({
	success: 'success',
	decline: 'decline',
	busy: 'busy',
	noAnswer: 'no_answer',
	quit: 'quit',
	lastUserLeft: 'last_user_left',
	finishedForAll: 'finished_for_all',
	privateToGroup: 'private_to_group',
	// A reconnect series that never got its connection back and is not a media server refusal.
	notRecovered: 'not_recovered',
	// A connection to an interlocutor that never came up at all: not a lost connection, but one
	// that never was.
	notConnected: 'not_connected',
	// The call moved to the media server, so the direct connections ended for good.
	escalated: 'escalated',
});

export const AnalyticsDeviceStatus = Object.freeze({
	videoOn: 'video_on',
	videoOff: 'video_off',
	micOn: 'mic_on',
	micOff: 'mic_off',
});

export const AnalyticsAIStatus = Object.freeze({
	aiOn: 'ai_on',
	aiOff: 'ai_off',
});

export const AnalyticsVpnStatus = Object.freeze({
	vpnOn: 'vpn_on',
	vpnOff: 'vpn_off',
});

export const AnalyticsStorageType = Object.freeze({
	cloud: 'cloud',
	local: 'local',
});

export const AnalyticsBackgroundEffect = Object.freeze({
	blurSoft: 'blur_soft',
	blurHard: 'blur_hard',
	image: 'image',
});
