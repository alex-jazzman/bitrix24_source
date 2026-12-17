/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
this.BX.Call.Component = this.BX.Call.Component || {};
(function (exports, ui_designTokens, ui_designTokens_air, ui_vue3, call_component_ui_avatar, call_component_ui_icon, call_component_ui_popup, main_polyfill_intersectionobserver, ui_vue3_pinia) {
	'use strict';

	const ROW_TEST_ID_PREFIX = 'call-sync-calls-row-';
	const LAYOUT_TEST_ID = 'call-sync-calls-layout';
	const LIST_AREA_TEST_ID = 'call-sync-calls-list';
	const ROW_BUTTON_SELECTOR = ':scope > button:first-child';
	function rowTestId(rowId) {
		return `${ROW_TEST_ID_PREFIX}${rowId}`;
	}
	function rowButtonOf(item) {
		return item?.querySelector(ROW_BUTTON_SELECTOR) ?? null;
	}
	function findRowButton(node, rowId) {
		const item = layoutOf(node)?.querySelector(`[data-testid="${rowTestId(rowId)}"]`) ?? null;
		return rowButtonOf(item);
	}
	function findListArea(node) {
		return layoutOf(node)?.querySelector(`[data-testid="${LIST_AREA_TEST_ID}"]`) ?? null;
	}
	function layoutOf(node) {
		return node.closest(`[data-testid="${LAYOUT_TEST_ID}"]`);
	}

	const CallOutcome = Object.freeze({
		Answered: 'answered',
		Missed: 'missed',
		Declined: 'declined',
		Completed: 'completed',
		NoAnswer: 'noAnswer'
	});
	const CallDirection = {
		Incoming: 'incoming',
		Outgoing: 'outgoing'
	};
	const CallKind = Object.freeze({
		Chat: 'chat',
		Conference: 'conference',
		Telephony: 'telephony'
	});

	const CallTimeFormatKey = 'callTimeFormat';

	const CopilotNameKey = 'copilotName';

	const ICON_SIZE = 14;
	const FollowUpMark = ui_vue3.defineComponent({
		name: 'CallSyncCallsRowAvatarFollowUpMark',
		components: {
			CallIcon: call_component_ui_icon.CallIcon
		},
		props: {
			testId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				ICON_SIZE
			};
		},
		template: `
		<div class="call-sync-calls-row-avatar__follow-up" :data-testid="testId">
			<CallIcon icon="copilot" color="white" :size="ICON_SIZE"/>
		</div>
	`
	});

	const SILHOUETTE_ICON_SIZE = 24;
	const CallRowAvatar = ui_vue3.defineComponent({
		name: 'CallSyncCallsRowAvatar',
		components: {
			CallAvatar: call_component_ui_avatar.CallAvatar,
			CallIcon: call_component_ui_icon.CallIcon,
			FollowUpMark
		},
		props: {
			testId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			avatar: {
				type: String,
				default: null
			},
			color: {
				type: String,
				default: null
			},
			hasFollowUp: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				SILHOUETTE_ICON_SIZE
			};
		},
		computed: {
			hasOwnLook() {
				return this.avatar !== null || this.color !== null;
			},
			followUpTestId() {
				return `${this.testId}-follow-up`;
			}
		},
		template: `
		<CallAvatar
			v-if="hasOwnLook"
			class="call-sync-calls-row-avatar"
			:test-id="testId"
			:label="title"
			:image="avatar"
			:color="color"
			aria-hidden="true"
		>
			<template v-if="hasFollowUp" #corner>
				<FollowUpMark :test-id="followUpTestId"/>
			</template>
		</CallAvatar>
		<div v-else class="call-sync-calls-row-avatar --empty" :data-testid="testId" aria-hidden="true">
			<CallIcon icon="person" color="gray" :size="SILHOUETTE_ICON_SIZE"/>
			<div v-if="hasFollowUp" class="call-sync-calls-row-avatar__corner">
				<FollowUpMark :test-id="followUpTestId"/>
			</div>
		</div>
	`
	});

	const SHARED_VOICE_BEAT_MS = 1600;
	const PHRASES_IN_FLIGHT = 3;
	const PHRASES_HELD = 2;
	const AnnounceOutboxKey = Symbol('announceOutbox');
	function createAnnounceOutbox(options) {
		const beatMs = options.beatMs ?? SHARED_VOICE_BEAT_MS;
		const held = [];
		let owed = 0;
		let beat = null;
		function handOver(phrase) {
			owed += 1;
			options.speak(phrase);
			if (beat === null) {
				beat = setTimeout(onBeat, beatMs);
			}
		}
		function onBeat() {
			beat = null;
			owed -= 1;
			while (held.length > 0 && owed < PHRASES_IN_FLIGHT) {
				handOver(held.shift());
			}
			if (owed > 0 && beat === null) {
				beat = setTimeout(onBeat, beatMs);
			}
		}
		return {
			write(phrase) {
				if (held.length === 0 && owed < PHRASES_IN_FLIGHT) {
					handOver(phrase);
					return;
				}
				held.push(phrase);
				while (held.length > PHRASES_HELD) {
					held.shift();
				}
			},
			dropHeldPhrases() {
				held.length = 0;
			},
			destroy() {
				held.length = 0;
				owed = 0;
				if (beat !== null) {
					clearTimeout(beat);
					beat = null;
				}
			}
		};
	}

	const CallParticipantsGatewayKey = 'callParticipantsGateway';

	const UserProfileOpenerKey = 'userProfileOpener';

	const ROSTER_LIMIT = 20;
	const MAX_HEIGHT = 320;
	const BIND_OPTIONS = {
		position: 'bottom'
	};
	const FRAME_CLASS = 'call-sync-calls-participants-popup-frame';
	const ParticipantsPopup = ui_vue3.defineComponent({
		name: 'CallSyncCallsParticipantsPopup',
		components: {
			CallAvatar: call_component_ui_avatar.CallAvatar,
			CallPopup: call_component_ui_popup.CallPopup
		},
		inject: {
			loc: {
				default: () => key => key
			},
			participantsGateway: {
				from: CallParticipantsGatewayKey,
				default: null
			},
			profileOpener: {
				from: UserProfileOpenerKey,
				default: null
			},
			announceOutbox: {
				from: AnnounceOutboxKey,
				default: null
			}
		},
		props: {
			sourceCallId: {
				type: Number,
				required: true
			},
			participants: {
				type: Array,
				required: true
			},
			total: {
				type: Number,
				default: 0
			},
			bindElement: {
				type: HTMLElement,
				default: null
			},
			focusTrap: {
				type: [Boolean, Object],
				default: false
			},
			quiet: {
				type: Boolean,
				default: false
			}
		},
		emits: ['close', 'profile-opening', 'pointer-enter', 'pointer-leave'],
		setup() {
			return {
				bindOptions: BIND_OPTIONS,
				maxHeight: MAX_HEIGHT,
				frameClass: FRAME_CLASS
			};
		},
		data() {
			return {
				roster: null,
				isRosterLoading: false,
				hasRosterError: false,
				isAlive: true
			};
		},
		computed: {
			gateway() {
				return this.participantsGateway;
			},
			opener() {
				return this.profileOpener;
			},
			outbox() {
				return this.announceOutbox;
			},
			titleLabel() {
				return this.getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_TITLE');
			},
			isGuestList() {
				return this.opener === null;
			},
			shownParticipants() {
				return (this.roster ?? this.participants).slice(0, ROSTER_LIMIT);
			},
			carriesWholeRoster() {
				return this.total > 0 && this.participants.length >= this.total;
			},
			moreCount() {
				const isReadAtLimit = this.roster !== null && this.roster.length >= ROSTER_LIMIT;
				if (!isReadAtLimit) {
					return 0;
				}
				return Math.max(this.total - this.shownParticipants.length, 0);
			},
			moreLabel() {
				return this.getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_MORE', {
					'#VALUE#': String(this.moreCount)
				});
			},
			rosterRequest() {
				return {
					sourceCallId: this.sourceCallId,
					participantsTotal: this.total
				};
			},
			items() {
				const opener = this.opener;
				return this.shownParticipants.map(participant => ({
					participant,
					link: opener === null ? '' : opener.linkOf(participant.id)
				}));
			}
		},
		watch: {
			rosterRequest() {
				void this.loadRoster();
			}
		},
		created() {
			void this.loadRoster();
		},
		beforeUnmount() {
			this.isAlive = false;
		},
		methods: {
			getMessage(messageId, replacements) {
				return this.loc(messageId, replacements);
			},
			say(messageId, replacements) {
				if (!this.quiet) {
					this.outbox?.write(this.getMessage(messageId, replacements));
				}
			},
			itemTestId(userId) {
				return `call-sync-calls-participants-popup-item-${userId}`;
			},
			nameTestId(userId) {
				return `call-sync-calls-participants-popup-name-${userId}`;
			},
			avatarTestId(userId) {
				return `call-sync-calls-participants-popup-avatar-${userId}`;
			},
			isOfRequest(request) {
				const isSameCall = this.sourceCallId === request.sourceCallId && this.total === request.participantsTotal;
				return this.isAlive && isSameCall;
			},
			async loadRoster() {
				const gateway = this.gateway;
				this.hasRosterError = false;
				if (this.carriesWholeRoster || gateway === null) {
					this.isRosterLoading = false;
					this.roster = this.participants;
					return;
				}
				const request = this.rosterRequest;
				this.isRosterLoading = true;
				this.say('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_LOADING');
				const roster = await gateway.fetchParticipants(request).catch(() => null);
				if (!this.isOfRequest(request)) {
					return;
				}
				this.isRosterLoading = false;
				if (roster === null) {
					this.hasRosterError = true;
					this.say('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_ERROR');
				} else {
					const count = Math.max(this.total, roster.length);
					this.roster = roster;
					this.say('CALL_SYNC_CALLS_ROW_PARTICIPANTS', {
						'#VALUE#': String(count)
					});
				}
				this.requestReposition();
			},
			contains(node) {
				return this.$refs.popup?.contains(node) ?? false;
			},
			requestReposition() {
				void this.$nextTick(() => {
					this.$refs.popup?.adjustPosition();
				});
			},
			handleItemClick(event, userId) {
				const hasModifier = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
				if (hasModifier) {
					return;
				}
				event.preventDefault();
				this.$emit('profile-opening');
				this.opener?.open(userId);
			}
		},
		template: `
		<CallPopup
			ref="popup"
			open
			:bind-element="bindElement"
			:bind-options="bindOptions"
			:max-height="maxHeight"
			:focus-trap="focusTrap"
			:close-by-esc="false"
			:aria-label="titleLabel"
			:class-name="frameClass"
			@hidden="$emit('close')"
			@pointer-enter="$emit('pointer-enter')"
			@pointer-leave="$emit('pointer-leave')"
		>
			<div
				class="call-sync-calls-participants-popup"
				data-testid="call-sync-calls-participants-popup"
				:tabindex="isGuestList ? 0 : null"
				:role="isGuestList ? 'group' : null"
				:aria-label="isGuestList ? titleLabel : null"
			>
				<span
					class="call-sync-calls-participants-popup__title"
					data-testid="call-sync-calls-participants-popup-title"
					aria-hidden="true"
				>{{ titleLabel }}</span>
				<ul
					class="call-sync-calls-participants-popup__list"
					data-testid="call-sync-calls-participants-popup-list"
					role="list"
				>
					<li
						v-for="item in items"
						:key="item.participant.id"
						class="call-sync-calls-participants-popup__item"
						:data-testid="itemTestId(item.participant.id)"
					>
						<a
							v-if="item.link"
							class="call-sync-calls-participants-popup__body"
							:data-testid="nameTestId(item.participant.id)"
							:href="item.link"
							@click="handleItemClick($event, item.participant.id)"
						>
							<CallAvatar
								tag="span"
								lazy-image
								class="call-sync-calls-participants-popup__avatar"
								aria-hidden="true"
								:test-id="avatarTestId(item.participant.id)"
								:label="item.participant.name"
								:image="item.participant.avatar"
								:color="item.participant.color"
							/>
							<span class="call-sync-calls-participants-popup__name">{{ item.participant.name }}</span>
						</a>
						<span
							v-else
							class="call-sync-calls-participants-popup__body"
							:data-testid="nameTestId(item.participant.id)"
						>
							<CallAvatar
								tag="span"
								lazy-image
								class="call-sync-calls-participants-popup__avatar"
								aria-hidden="true"
								:test-id="avatarTestId(item.participant.id)"
								:label="item.participant.name"
								:image="item.participant.avatar"
								:color="item.participant.color"
							/>
							<span class="call-sync-calls-participants-popup__name">{{ item.participant.name }}</span>
						</span>
					</li>
				</ul>
				<span
					v-if="moreCount > 0"
					class="call-sync-calls-participants-popup__note"
					data-testid="call-sync-calls-participants-popup-more"
				>{{ moreLabel }}</span>
				<span
					v-if="isRosterLoading"
					class="call-sync-calls-participants-popup__note"
					data-testid="call-sync-calls-participants-popup-loading"
				>{{ getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_LOADING') }}</span>
				<span
					v-if="hasRosterError"
					class="call-sync-calls-participants-popup__note --error"
					data-testid="call-sync-calls-participants-popup-error"
				>{{ getMessage('CALL_SYNC_CALLS_PARTICIPANTS_POPUP_ERROR') }}</span>
			</div>
		</CallPopup>
	`
	});

	const PREVIEW_LIMIT = 7;
	const ParticipantsStack = ui_vue3.defineComponent({
		name: 'CallSyncCallsParticipantsStack',
		components: {
			CallAvatar: call_component_ui_avatar.CallAvatar
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			testId: {
				type: String,
				required: true
			},
			labelId: {
				type: String,
				required: true
			},
			participants: {
				type: Array,
				required: true
			},
			total: {
				type: Number,
				required: true
			},
			expanded: {
				type: Boolean,
				default: false
			}
		},
		emits: ['press'],
		computed: {
			visibleParticipants() {
				return this.participants.slice(0, PREVIEW_LIMIT);
			},
			participantsCount() {
				return Math.max(this.total, this.participants.length);
			},
			moreCount() {
				return this.participantsCount - this.visibleParticipants.length;
			},
			participantsLabel() {
				const count = String(this.participantsCount);
				return this.loc('CALL_SYNC_CALLS_ROW_PARTICIPANTS', {
					'#VALUE#': count
				});
			}
		},
		methods: {
			faceTestId(userId) {
				return `${this.testId}-${userId}`;
			}
		},
		template: `
		<button
			type="button"
			class="call-sync-calls-participants-stack"
			:data-testid="testId"
			tabindex="-1"
			aria-haspopup="dialog"
			:aria-expanded="expanded ? 'true' : 'false'"
			@click="$emit('press', $event)"
		>
			<span class="call-sync-calls-participants-stack__faces" aria-hidden="true">
				<CallAvatar
					v-for="participant in visibleParticipants"
					:key="participant.id"
					tag="span"
					class="call-sync-calls-participants-stack__face"
					:test-id="faceTestId(participant.id)"
					:label="participant.name"
					:image="participant.avatar"
					:color="participant.color"
				/>
				<span
					v-if="moreCount > 0"
					class="call-sync-calls-participants-stack__more"
					:data-testid="testId + '-more'"
				>+{{ moreCount }}</span>
			</span>
			<span
				:id="labelId"
				class="call-sync-calls-visually-hidden"
				:data-testid="testId + '-label'"
			>{{ participantsLabel }}</span>
		</button>
	`
	});

	const SECONDS_IN_HOUR = 3600;
	const SECONDS_IN_MINUTE = 60;
	const FALLBACK_COPILOT_NAME = 'CoPilot';
	const OPEN_DELAY_MS = 400;
	const CLOSE_DELAY_MS = 200;
	const NO_TIMER = 0;
	const PRESS_FOCUS_TRAP = Object.freeze({
		initialFocus: 'container'
	});
	const OUTCOME_PHRASES = {
		[CallOutcome.Answered]: 'CALL_SYNC_CALLS_ROW_OUTCOME_ANSWERED',
		[CallOutcome.Missed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_MISSED',
		[CallOutcome.Declined]: 'CALL_SYNC_CALLS_ROW_OUTCOME_DECLINED',
		[CallOutcome.Completed]: 'CALL_SYNC_CALLS_ROW_OUTCOME_COMPLETED',
		[CallOutcome.NoAnswer]: 'CALL_SYNC_CALLS_ROW_OUTCOME_NO_ANSWER'
	};
	const ACTION_PHRASES = {
		[CallKind.Chat]: 'CALL_SYNC_CALLS_ROW_ACTION_OPEN_CHAT_ARIA',
		[CallKind.Conference]: 'CALL_SYNC_CALLS_ROW_ACTION_OPEN_CHAT_ARIA',
		[CallKind.Telephony]: 'CALL_SYNC_CALLS_ROW_ACTION_CALL_ARIA'
	};
	function hasParticipantsStack(row) {
		return row.participants.length > 0;
	}
	const CallRow = ui_vue3.defineComponent({
		name: 'CallSyncCallsRow',
		components: {
			CallRowAvatar,
			ParticipantsPopup,
			ParticipantsStack
		},
		inject: {
			loc: {
				default: () => key => key
			},
			timeFormat: {
				from: CallTimeFormatKey,
				default: () => () => ''
			},
			copilotName: {
				from: CopilotNameKey,
				default: ''
			}
		},
		props: {
			row: {
				type: Object,
				required: true
			},
			selected: {
				type: Boolean,
				default: false
			},
			tabStop: {
				type: Boolean,
				default: false
			}
		},
		emits: ['select', 'activate'],
		setup() {
			return {
				actionId: ui_vue3.useId(),
				participantsLabelId: ui_vue3.useId(),
				captionId: ui_vue3.useId(),
				timeId: ui_vue3.useId(),
				followUpId: ui_vue3.useId(),
				unseenId: ui_vue3.useId()
			};
		},
		data() {
			return {
				isLayerOpen: false,
				isLayerPinned: false,
				layerBindElement: null,
				layerFocusTrap: false,
				openTimer: NO_TIMER,
				closeTimer: NO_TIMER
			};
		},
		computed: {
			testId() {
				return rowTestId(this.row.id);
			},
			avatarTestId() {
				return `call-sync-calls-row-avatar-${this.row.id}`;
			},
			titleTestId() {
				return `call-sync-calls-row-title-${this.row.id}`;
			},
			followUpTestId() {
				return `call-sync-calls-row-follow-up-${this.row.id}`;
			},
			captionTestId() {
				return `call-sync-calls-row-caption-${this.row.id}`;
			},
			participantsTestId() {
				return `call-sync-calls-row-participants-${this.row.id}`;
			},
			hasParticipants() {
				return hasParticipantsStack(this.row);
			},
			timeTestId() {
				return `call-sync-calls-row-time-${this.row.id}`;
			},
			asideTestId() {
				return `call-sync-calls-row-aside-${this.row.id}`;
			},
			unseenTestId() {
				return `call-sync-calls-row-unseen-${this.row.id}`;
			},
			hasAside() {
				return this.timeLabel !== '' || this.row.isUnseen;
			},
			rowModifiers() {
				return {
					'--missed': this.row.outcome === CallOutcome.Missed,
					'--selected': this.selected,
					'--with-participants': this.hasParticipants
				};
			},
			labelledBy() {
				const ids = [this.actionId];
				if (this.hasParticipants) {
					ids.push(this.participantsLabelId);
				}
				ids.push(this.captionId);
				if (this.timeLabel !== '') {
					ids.push(this.timeId);
				}
				if (this.row.hasFollowUp) {
					ids.push(this.followUpId);
				}
				if (this.row.isUnseen) {
					ids.push(this.unseenId);
				}
				return ids.join(' ');
			},
			actionLabel() {
				return this.getMessage(ACTION_PHRASES[this.row.kind], {
					'#VALUE#': this.row.title
				});
			},
			outcomeLabel() {
				return this.getMessage(OUTCOME_PHRASES[this.row.outcome]);
			},
			durationLabel() {
				const duration = this.row.duration;
				if (duration === null || duration <= 0) {
					return '';
				}
				const hours = Math.floor(duration / SECONDS_IN_HOUR);
				const minutes = Math.floor(duration % SECONDS_IN_HOUR / SECONDS_IN_MINUTE);
				const seconds = duration % SECONDS_IN_MINUTE;
				const parts = [];
				if (hours > 0) {
					parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_HOURS', {
						'#VALUE#': String(hours)
					}));
				}
				if (minutes > 0) {
					parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_MINUTES', {
						'#VALUE#': String(minutes)
					}));
				}
				if (seconds > 0) {
					parts.push(this.getMessage('CALL_SYNC_CALLS_ROW_DURATION_SECONDS', {
						'#VALUE#': String(seconds)
					}));
				}
				return parts.join(' ');
			},
			followUpLabel() {
				const copilotName = this.copilotName || FALLBACK_COPILOT_NAME;
				return this.getMessage('CALL_SYNC_CALLS_ROW_FOLLOW_UP', {
					'#COPILOT_NAME#': copilotName
				});
			},
			timeLabel() {
				if (this.row.statusTime === null) {
					return '';
				}
				return this.timeFormat(this.row.statusTime);
			}
		},
		beforeUnmount() {
			this.cancelTimers();
			this.stopListeningToEscape();
			this.stopListeningToEscapeKeyUp();
		},
		methods: {
			getMessage(messageId, replacements) {
				return this.loc(messageId, replacements);
			},
			contains(node) {
				const layer = this.$refs.layer;
				return this.$el.contains(node) || (layer?.contains(node) ?? false);
			},
			handleClick() {
				this.$emit('select', this.row.id);
			},
			handleFocusIn() {
				this.$emit('activate', this.row.id);
			},
			handleButtonArrowRight(event) {
				const stack = this.stackNode();
				if (stack === null) {
					return;
				}
				event.preventDefault();
				stack.focus();
			},
			handleStackArrowLeft(event) {
				event.preventDefault();
				this.$refs.button?.focus();
			},
			handleParticipantsPress() {
				this.cancelTimers();
				if (!this.isLayerOpen) {
					this.openLayer(true);
					return;
				}
				if (this.isLayerPinned) {
					this.closeLayer();
					return;
				}
				this.pinLayer();
			},
			stackNode() {
				const stack = this.$refs.stack;
				return stack?.$el instanceof HTMLElement ? stack.$el : null;
			},
			openLayer(isPinned) {
				const stack = this.stackNode();
				if (stack === null) {
					return;
				}
				this.layerBindElement = stack;
				this.layerFocusTrap = isPinned ? PRESS_FOCUS_TRAP : false;
				this.isLayerPinned = isPinned;
				this.isLayerOpen = true;
				this.listenToEscape();
			},
			pinLayer() {
				this.layerFocusTrap = PRESS_FOCUS_TRAP;
				this.isLayerPinned = true;
			},
			closeLayer() {
				this.cancelTimers();
				this.stopListeningToEscape();
				this.isLayerOpen = false;
				this.isLayerPinned = false;
				this.layerBindElement = null;
			},
			closeLayerReturningFocus(focused) {
				const layer = this.$refs.layer;
				const isFocusInLayer = focused instanceof Node && (layer?.contains(focused) ?? false);
				this.closeLayer();
				if (isFocusInLayer) {
					this.stackNode()?.focus();
				}
			},
			handleProfileOpening() {
				this.closeLayerReturningFocus(document.activeElement);
			},
			handleStackEnter() {
				this.cancelCloseTimer();
				const isOpenOrOpening = this.isLayerOpen || this.openTimer !== NO_TIMER;
				if (isOpenOrOpening) {
					return;
				}
				this.openTimer = window.setTimeout(() => {
					this.openTimer = NO_TIMER;
					this.openLayer(false);
				}, OPEN_DELAY_MS);
			},
			handleStackLeave() {
				this.cancelOpenTimer();
				this.scheduleClose();
			},
			handleLayerEnter() {
				this.cancelCloseTimer();
			},
			handleLayerLeave() {
				this.scheduleClose();
			},
			scheduleClose() {
				const isClosingOrClosed = !this.isLayerOpen || this.closeTimer !== NO_TIMER;
				if (isClosingOrClosed || this.isLayerPinned) {
					return;
				}
				this.closeTimer = window.setTimeout(() => {
					this.closeTimer = NO_TIMER;
					this.closeLayer();
				}, CLOSE_DELAY_MS);
			},
			cancelOpenTimer() {
				clearTimeout(this.openTimer);
				this.openTimer = NO_TIMER;
			},
			cancelCloseTimer() {
				clearTimeout(this.closeTimer);
				this.closeTimer = NO_TIMER;
			},
			cancelTimers() {
				this.cancelOpenTimer();
				this.cancelCloseTimer();
			},
			listenToEscape() {
				window.addEventListener('keydown', this.handleDocumentEscape, true);
			},
			stopListeningToEscape() {
				window.removeEventListener('keydown', this.handleDocumentEscape, true);
			},
			handleDocumentEscape(event) {
				if (event.key !== 'Escape' || !this.isLayerOpen) {
					return;
				}
				event.stopPropagation();
				event.preventDefault();
				this.listenToEscapeKeyUp();
				this.closeLayerReturningFocus(event.target);
			},
			listenToEscapeKeyUp() {
				window.addEventListener('keyup', this.handleEscapeKeyUp, true);
			},
			stopListeningToEscapeKeyUp() {
				window.removeEventListener('keyup', this.handleEscapeKeyUp, true);
			},
			handleEscapeKeyUp(event) {
				if (event.key !== 'Escape') {
					return;
				}
				event.stopPropagation();
				this.stopListeningToEscapeKeyUp();
			}
		},
		template: `
		<li
			class="call-sync-calls-row"
			:class="rowModifiers"
			:data-testid="testId"
			@focusin="handleFocusIn"
		>
			<button
				ref="button"
				type="button"
				class="call-sync-calls-row__button"
				:tabindex="tabStop ? 0 : -1"
				:aria-current="selected ? 'true' : null"
				:aria-labelledby="labelledBy"
				@click="handleClick"
				@keydown.right.exact="handleButtonArrowRight"
			/>
			<span class="call-sync-calls-row__content">
				<CallRowAvatar
					:test-id="avatarTestId"
					:title="row.title"
					:avatar="row.avatar"
					:color="row.color"
					:has-follow-up="row.hasFollowUp"
				/>
				<span class="call-sync-calls-row__text">
					<span
						:id="actionId"
						class="call-sync-calls-visually-hidden"
						aria-hidden="true"
					>{{ actionLabel }}</span>
					<span
						class="call-sync-calls-row__title"
						:data-testid="titleTestId"
						aria-hidden="true"
					>{{ row.title }}</span>
					<ParticipantsStack
						v-if="hasParticipants"
						ref="stack"
						:test-id="participantsTestId"
						:label-id="participantsLabelId"
						:participants="row.participants"
						:total="row.participantsTotal"
						:expanded="isLayerOpen"
						@press="handleParticipantsPress"
						@keydown.left.exact="handleStackArrowLeft"
						@mouseenter="handleStackEnter"
						@mouseleave="handleStackLeave"
					/>
					<span
						v-if="row.hasFollowUp"
						:id="followUpId"
						class="call-sync-calls-visually-hidden"
						:data-testid="followUpTestId"
						aria-hidden="true"
					>{{ followUpLabel }}</span>
					<span
						:id="captionId"
						class="call-sync-calls-row__caption"
						:data-testid="captionTestId"
						aria-hidden="true"
					>
						<span>{{ outcomeLabel }}</span>
						<template v-if="durationLabel">
							<span class="call-sync-calls-row__separator" aria-hidden="true"/>
							<span>{{ durationLabel }}</span>
						</template>
					</span>
				</span>
				<span v-if="hasAside" class="call-sync-calls-row__aside" :data-testid="asideTestId">
					<span
						v-if="timeLabel"
						:id="timeId"
						class="call-sync-calls-row__time"
						:data-testid="timeTestId"
						aria-hidden="true"
					>{{ timeLabel }}</span>
					<span v-if="row.isUnseen" class="call-sync-calls-row__unseen" :data-testid="unseenTestId">
						<span aria-hidden="true">1</span>
						<span
							:id="unseenId"
							class="call-sync-calls-visually-hidden"
							aria-hidden="true"
						>{{ getMessage('CALL_SYNC_CALLS_ROW_UNSEEN_ARIA') }}</span>
					</span>
				</span>
			</span>
			<ParticipantsPopup
				v-if="isLayerOpen"
				ref="layer"
				:source-call-id="row.sourceCallId"
				:participants="row.participants"
				:total="row.participantsTotal"
				:bind-element="layerBindElement"
				:focus-trap="layerFocusTrap"
				:quiet="!isLayerPinned"
				@close="closeLayer"
				@profile-opening="handleProfileOpening"
				@pointer-enter="handleLayerEnter"
				@pointer-leave="handleLayerLeave"
			/>
		</li>
	`
	});

	const EmptyState = ui_vue3.defineComponent({
		name: 'CallSyncCallsEmptyState',
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			title: {
				type: String,
				default: undefined
			},
			description: {
				type: String,
				default: undefined
			},
			testId: {
				type: String,
				default: 'call-sync-calls-empty-state'
			}
		},
		setup() {
			return {
				titleId: ui_vue3.useId()
			};
		},
		computed: {
			shownTitle() {
				return this.title ?? this.getMessage('CALL_SYNC_CALLS_EMPTY_STATE_TITLE');
			},
			shownDescription() {
				return this.description ?? this.getMessage('CALL_SYNC_CALLS_EMPTY_STATE_DESCRIPTION');
			}
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			}
		},
		template: `
		<div
			class="call-sync-calls-empty-state"
			:data-testid="testId"
			role="region"
			:aria-labelledby="titleId"
			tabindex="-1"
		>
			<div class="call-sync-calls-empty-state__content">
				<div class="call-sync-calls-empty-state__image"/>
				<p
					:id="titleId"
					class="call-sync-calls-empty-state__title"
					:data-testid="testId + '-title'"
				>{{ shownTitle }}</p>
				<p
					class="call-sync-calls-empty-state__description"
					:data-testid="testId + '-description'"
				>{{ shownDescription }}</p>
			</div>
		</div>
	`
	});

	const ListSkeleton = ui_vue3.defineComponent({
		name: 'CallSyncCallsListSkeleton',
		props: {
			testId: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="call-sync-calls-list-skeleton" :data-testid="testId" aria-hidden="true"/>
	`
	});

	const SEEN_SEND_WINDOW_MS = 1000;
	function createSeenQueue(options) {
		const windowMs = options.windowMs ?? SEEN_SEND_WINDOW_MS;
		const pending = new Set();
		let sendTimer = null;
		function flushNow() {
			if (sendTimer !== null) {
				clearTimeout(sendTimer);
				sendTimer = null;
			}
			if (pending.size === 0) {
				return;
			}
			const rowIds = [...pending];
			pending.clear();
			options.flush(rowIds);
		}
		return {
			push(rowId) {
				pending.add(rowId);
				if (sendTimer !== null) {
					return;
				}
				sendTimer = setTimeout(() => flushNow(), windowMs);
			},
			flushNow,
			destroy() {
				flushNow();
			}
		};
	}

	const SEEN_DWELL_MS = 3000;
	const FULL_VISIBILITY = 1;
	function createDwellTimers(dwellMs, onSettled) {
		const timers = new Map();
		function cancel(rowId) {
			const timer = timers.get(rowId);
			if (timer === undefined) {
				return;
			}
			clearTimeout(timer);
			timers.delete(rowId);
		}
		return {
			restart(rowId) {
				cancel(rowId);
				timers.set(rowId, setTimeout(() => {
					timers.delete(rowId);
					onSettled(rowId);
				}, dwellMs));
			},
			cancel,
			cancelAll() {
				timers.forEach(timer => clearTimeout(timer));
				timers.clear();
			}
		};
	}
	function defaultObserverFactory(callback, options) {
		return new IntersectionObserver(callback, options);
	}
	function createSeenWatcher(options) {
		const createObserver = options.createObserver ?? defaultObserverFactory;
		const timers = createDwellTimers(options.dwellMs ?? SEEN_DWELL_MS, options.onSettled);
		let observer = null;
		const ids = new WeakMap();
		const watched = new Set();
		let buffered = [];
		function handleEntries(entries) {
			entries.forEach(entry => {
				const rowId = ids.get(entry.target);
				if (rowId === undefined) {
					return;
				}
				if (entry.intersectionRatio < FULL_VISIBILITY) {
					timers.cancel(rowId);
					return;
				}
				timers.restart(rowId);
			});
		}
		function handleVisibilityChange() {
			if (document.hidden) {
				timers.cancelAll();
				return;
			}
			const current = observer;
			if (current === null) {
				return;
			}
			watched.forEach(node => {
				current.unobserve(node);
				current.observe(node);
			});
		}
		return {
			start(root) {
				observer = createObserver(entries => handleEntries(entries), {
					root,
					threshold: FULL_VISIBILITY
				});
				document.addEventListener('visibilitychange', handleVisibilityChange);
				const pending = buffered;
				buffered = [];
				pending.forEach(node => observer?.observe(node));
			},
			observe(node, rowId) {
				ids.set(node, rowId);
				watched.add(node);
				if (observer === null) {
					buffered.push(node);
					return;
				}
				observer.observe(node);
			},
			unobserve(node) {
				const rowId = ids.get(node);
				if (rowId !== undefined) {
					timers.cancel(rowId);
				}
				watched.delete(node);
				buffered = buffered.filter(item => item !== node);
				observer?.unobserve(node);
			},
			destroy() {
				observer?.disconnect();
				observer = null;
				timers.cancelAll();
				document.removeEventListener('visibilitychange', handleVisibilityChange);
				watched.clear();
				buffered = [];
			}
		};
	}

	function createSeenMarker(options) {
		const queue = createSeenQueue({
			windowMs: options.windowMs,
			flush: options.sendBatch
		});
		const watcher = createSeenWatcher({
			dwellMs: options.dwellMs,
			createObserver: options.createObserver,
			onSettled: rowId => {
				options.lowerOnScreen([rowId]).forEach(id => queue.push(id));
			}
		});
		return {
			start(root) {
				watcher.start(root);
			},
			observe(node, rowId) {
				watcher.observe(node, rowId);
			},
			unobserve(node) {
				watcher.unobserve(node);
			},
			destroy() {
				watcher.destroy();
				queue.destroy();
			}
		};
	}

	const CallListFilter = {
		All: 'all',
		Incoming: 'incoming',
		Outgoing: 'outgoing',
		Missed: 'missed'
	};

	function appliedSearch(search) {
		return search.trim();
	}
	function isSameQuery(left, right) {
		return left.filter === right.filter && appliedSearch(left.search) === appliedSearch(right.search);
	}
	function isNarrowedQuery(query) {
		return query.filter !== CallListFilter.All || appliedSearch(query.search) !== '';
	}

	function matchesCallListFilter(row, filter) {
		const isMissed = row.outcome === CallOutcome.Missed;
		switch (filter) {
			case CallListFilter.Outgoing:
				return row.direction === CallDirection.Outgoing && !isMissed;
			case CallListFilter.Incoming:
				return row.direction === CallDirection.Incoming && !isMissed;
			case CallListFilter.Missed:
				return isMissed;
			default:
				return true;
		}
	}

	const PAGE_SIZE = 25;
	function isSameCursor(left, right) {
		return left.lastId === right.lastId && left.lastStatusTime === right.lastStatusTime;
	}
	function pageQueryOf(query, cursor, limit = PAGE_SIZE) {
		return {
			filter: query.filter,
			search: query.search,
			cursor: cursor === null ? null : {
				...cursor
			},
			limit
		};
	}
	function answerOverHeldRows(answered, held) {
		const answeredIds = new Set(answered.map(row => row.id));
		return [...answered, ...held.filter(row => !answeredIds.has(row.id))];
	}
	function positionOf(cursor) {
		const time = new Date(cursor.lastStatusTime);
		return {
			id: cursor.lastId,
			statusTime: Number.isNaN(time.getTime()) ? null : time
		};
	}
	function secondOf(row) {
		return row.statusTime === null ? Infinity : Math.floor(row.statusTime.getTime() / 1000);
	}
	function goesBefore(row, other) {
		if (row.statusTime === null) {
			return true;
		}
		const second = secondOf(row);
		const otherSecond = secondOf(other);
		if (second !== otherSecond) {
			return second > otherSecond;
		}
		const isSync = row.id < 0;
		if (isSync !== other.id < 0) {
			return !isSync;
		}
		return isSync ? row.id < other.id : row.id > other.id;
	}
	function placedAmong(row, rows) {
		const index = rows.findIndex(item => goesBefore(row, item));
		const place = index === -1 ? rows.length : index;
		return [...rows.slice(0, place), row, ...rows.slice(place)];
	}
	const useCallHistoryStore = ui_vue3_pinia.defineStore('call-history', {
		state: () => ({
			rows: [],
			cursor: null,
			hasMore: false,
			isLoading: false,
			hasAnswered: false,
			hasError: false,
			isLoadingNextPage: false,
			hasNextPageError: false,
			filter: CallListFilter.All,
			search: '',
			appliedQuery: null,
			loadedQuery: null,
			isReloading: false,
			hasReloadError: false,
			gateway: null,
			seenGateway: null,
			seenByUs: new Set(),
			seenByUsBeforeLoad: null,
			deletedWhileNextPageLoads: new Set(),
			feed: null,
			feedUnsubscribe: null,
			feedListener: null,
			feedQueue: [],
			isRefreshingFromFeed: false,
			needsAnotherRefresh: false,
			needsRefreshAfterNextPage: false,
			loadAskedByFeed: false
		}),
		getters: {
			canLoadNextPage: state => state.hasMore && state.cursor !== null && !state.isLoading && !state.isLoadingNextPage && !state.hasError
			&& !state.hasNextPageError
			&& !state.isReloading && !state.hasReloadError,
			isEmpty: state => state.hasAnswered && !state.hasError && state.rows.length === 0 && !state.hasMore
		},
		actions: {
			setGateway(gateway) {
				this.gateway = ui_vue3.markRaw(gateway);
			},
			setSeenGateway(gateway) {
				this.seenGateway = gateway === null ? null : ui_vue3.markRaw(gateway);
			},
			setFilter(filter) {
				this.filter = filter;
			},
			setSearch(search) {
				this.search = search;
			},
			async loadFirstPage() {
				const gateway = this.gateway;
				if (gateway === null) {
					return;
				}
				this.appliedQuery = {
					filter: this.filter,
					search: appliedSearch(this.search)
				};
				const query = this.appliedQuery;
				this.putOutFeedRefresh();
				this.rememberMarksBeforeLoad();
				this.isReloading = false;
				this.hasReloadError = false;
				this.isLoading = true;
				this.hasError = false;
				this.hasNextPageError = false;
				try {
					const page = await gateway.fetchPage(pageQueryOf(query, null));
					if (this.appliedQuery !== query) {
						return;
					}
					this.rows = page.rows;
					this.cursor = page.cursor;
					this.hasMore = page.hasMore;
					this.hasAnswered = true;
					this.loadedQuery = query;
				} catch {
					if (this.appliedQuery !== query) {
						return;
					}
					this.rows = [];
					this.cursor = null;
					this.hasMore = false;
					this.hasError = true;
					this.loadedQuery = null;
				} finally {
					if (this.appliedQuery === query) {
						this.isLoading = false;
					}
				}
				this.settleFeedQueueOfReader(this.hasError);
			},
			async retryFirstPage() {
				if (!this.hasError) {
					return;
				}
				await this.loadFirstPage();
			},
			async reloadList() {
				const snapshot = {
					filter: this.filter,
					search: appliedSearch(this.search)
				};
				const isRequestOnItsWay = this.isLoading || this.isReloading;
				const awaitedQuery = isRequestOnItsWay ? this.appliedQuery : this.loadedQuery;
				const hasRefusal = this.hasError || this.hasReloadError;
				if (!hasRefusal && awaitedQuery !== null && isSameQuery(snapshot, awaitedQuery)) {
					return;
				}
				if (this.loadedQuery === null) {
					await this.loadFirstPage();
					return;
				}
				const gateway = this.gateway;
				if (gateway === null) {
					return;
				}
				this.appliedQuery = snapshot;
				const query = this.appliedQuery;
				this.putOutFeedRefresh();
				this.rememberMarksBeforeLoad();
				this.isLoading = false;
				this.isReloading = true;
				this.hasReloadError = false;
				this.hasNextPageError = false;
				try {
					const page = await gateway.fetchPage(pageQueryOf(query, null));
					if (this.appliedQuery !== query) {
						return;
					}
					this.rows = page.rows;
					this.cursor = page.cursor;
					this.hasMore = page.hasMore;
					this.hasAnswered = true;
					this.loadedQuery = query;
				} catch {
					if (this.appliedQuery !== query) {
						return;
					}
					this.hasReloadError = true;
				} finally {
					if (this.appliedQuery === query) {
						this.isReloading = false;
					}
				}
				this.settleFeedQueueOfReader(this.hasReloadError);
			},
			async loadNextPage() {
				const gateway = this.gateway;
				const cursor = this.cursor;
				const query = this.appliedQuery;
				if (!this.canLoadNextPage || gateway === null || cursor === null || query === null) {
					return;
				}
				this.isLoadingNextPage = true;
				this.loadAskedByFeed = false;
				try {
					const page = await gateway.fetchPage(pageQueryOf(query, cursor));
					if (this.appliedQuery !== query) {
						return;
					}
					const knownIds = new Set(this.rows.map(row => row.id));
					const newRows = page.rows.filter(row => !knownIds.has(row.id));
					const deletedIds = this.deletedWhileNextPageLoads;
					const rowsToAppend = newRows.filter(row => !deletedIds.has(row.id));
					const hasMoved = newRows.length > 0 && page.cursor !== null && !isSameCursor(page.cursor, cursor);
					this.rows = [...this.rows, ...rowsToAppend];
					this.cursor = page.cursor;
					this.hasMore = hasMoved && page.hasMore;
				} catch {
					if (this.appliedQuery !== query) {
						return;
					}
					this.hasNextPageError = true;
				} finally {
					this.isLoadingNextPage = false;
					this.deletedWhileNextPageLoads.clear();
					if (!this.isLoading && !this.isReloading) {
						this.drainFeedQueue();
					}
				}
				if (this.needsRefreshAfterNextPage) {
					this.needsRefreshAfterNextPage = false;
					void this.refreshFromFeed();
				}
			},
			async retryNextPage() {
				if (!this.hasNextPageError || this.isLoading) {
					return;
				}
				this.hasNextPageError = false;
				await this.loadNextPage();
			},
			closePendingRequests() {
				this.gateway?.closePendingRequests();
			},
			lowerUnseen(rowIds) {
				const wanted = new Set(rowIds);
				return this.lowerUnseenWhere(row => wanted.has(row.id));
			},
			lowerUnseenWhere(isWanted, {
				rememberAsSeen = true
			} = {}) {
				const lowered = [];
				const rows = this.rows.map(row => {
					if (!row.isUnseen || !isWanted(row)) {
						return row;
					}
					if (rememberAsSeen) {
						this.seenByUs.add(row.id);
					}
					lowered.push(row.id);
					return {
						...row,
						isUnseen: false
					};
				});
				if (lowered.length > 0) {
					this.rows = rows;
				}
				return lowered;
			},
			sendSeen(rowIds) {
				const gateway = this.seenGateway;
				if (gateway === null || rowIds.length === 0) {
					return;
				}
				void gateway.markAsSeen(rowIds).catch(() => {
				});
			},
			lowerSeenByUs(row) {
				if (!row.isUnseen || !this.seenByUs.has(row.id)) {
					return row;
				}
				return {
					...row,
					isUnseen: false
				};
			},
			setFeed(feed) {
				this.feed = feed === null ? null : ui_vue3.markRaw(feed);
			},
			subscribeToFeed(listener = null) {
				const feed = this.feed;
				if (feed === null || this.feedUnsubscribe !== null) {
					return;
				}
				this.feedListener = listener === null ? null : ui_vue3.markRaw(listener);
				this.feedUnsubscribe = feed.subscribe({
					onRowAdded: row => this.applyRowAdded(row),
					onRowUpdated: row => this.applyRowUpdated(row),
					onCounterUpdate: update => {
						this.applyCounterUpdate(update.counterValue, update.rowIds);
					},
					onRowsDeleted: rowIds => this.applyRowsDeleted(rowIds)
				});
			},
			unsubscribeFromFeed() {
				const unsubscribe = this.feedUnsubscribe;
				if (unsubscribe === null) {
					return;
				}
				this.feedUnsubscribe = null;
				this.feedListener = null;
				this.feedQueue = [];
				unsubscribe();
			},
			applyCounterUpdate(counterValue, rowIds, {
				isFromQueue = false
			} = {}) {
				const wanted = new Set(rowIds);
				const isCounted = row => counterValue === 0 || wanted.has(row.id);
				if (!isFromQueue) {
					this.lowerUnseenWhere(isCounted);
				}
				if (this.appliedQuery === null || this.isFeedHeldBack()) {
					this.feedQueue.push({
						kind: 'counter',
						counterValue,
						rowIds
					});
					return;
				}
				if (isFromQueue) {
					this.lowerUnseenWhere(isCounted, {
						rememberAsSeen: false
					});
				}
			},
			applyRowAdded(row) {
				if (this.hasError || this.hasReloadError) {
					return;
				}
				const applied = this.appliedQuery;
				if (applied === null || this.isFeedHeldBack()) {
					this.feedQueue.push({
						kind: 'added',
						row
					});
					return;
				}
				if (this.rows.some(item => item.id === row.id)) {
					this.applyRowOnScreen(row, applied.filter);
					return;
				}
				if (!matchesCallListFilter(row, applied.filter)) {
					return;
				}
				if (applied.search !== '') {
					void this.refreshFromFeed();
					return;
				}
				if (this.isLeftToNextPage(row)) {
					if (this.isLoadingNextPage) {
						this.feedQueue.push({
							kind: 'added',
							row
						});
					}
					return;
				}
				this.rows = placedAmong(this.lowerSeenByUs(row), this.rows);
				this.feedListener?.onRowsAdded(1);
			},
			applyRowUpdated(row) {
				if (this.hasError || this.hasReloadError) {
					return;
				}
				const applied = this.appliedQuery;
				if (applied === null || this.isFeedHeldBack()) {
					this.feedQueue.push({
						kind: 'updated',
						row
					});
					return;
				}
				if (!this.rows.some(item => item.id === row.id)) {
					this.applyRowAdded(row);
					return;
				}
				this.applyRowOnScreen(row, applied.filter);
			},
			applyRowsDeleted(rowIds) {
				if (this.hasError || this.hasReloadError) {
					return;
				}
				if (this.appliedQuery === null || this.isFeedHeldBack()) {
					this.feedQueue.push({
						kind: 'deleted',
						rowIds
					});
					return;
				}
				const deleted = new Set(rowIds);
				deleted.forEach(rowId => {
					this.seenByUs.delete(rowId);
				});
				if (this.isLoadingNextPage) {
					deleted.forEach(rowId => {
						this.deletedWhileNextPageLoads.add(rowId);
					});
				}
				this.takeRowsOffByFeed(this.rows.filter(row => deleted.has(row.id)).map(row => row.id));
			},
			applyRowOnScreen(row, filter) {
				if (!matchesCallListFilter(row, filter)) {
					this.takeRowsOffByFeed([row.id]);
					return;
				}
				const replacement = this.lowerSeenByUs(row);
				const current = this.rows.find(item => item.id === row.id);
				const hasMoved = current !== undefined && row.statusTime !== null && secondOf(row) !== secondOf(current);
				if (!hasMoved) {
					this.rows = this.rows.map(item => item.id === row.id ? replacement : item);
					return;
				}
				if (this.isLeftToNextPage(row)) {
					if (this.isLoadingNextPage) {
						this.feedQueue.push({
							kind: 'updated',
							row
						});
						return;
					}
					this.takeRowsOffByFeed([row.id]);
					return;
				}
				this.rows = placedAmong(replacement, this.rows.filter(item => item.id !== row.id));
			},
			isLeftToNextPage(row) {
				const cursor = this.cursor;
				return this.hasMore && cursor !== null && !goesBefore(row, positionOf(cursor));
			},
			isFeedHeldBack() {
				return this.isLoading || this.isReloading || this.isLoadingNextPage && this.feedQueue.length > 0;
			},
			takeRowsOffByFeed(rowIds) {
				if (rowIds.length === 0) {
					return;
				}
				rowIds.forEach(rowId => {
					this.feedListener?.onRowRemoved(rowId);
				});
				const leaving = new Set(rowIds);
				this.rows = this.rows.filter(item => !leaving.has(item.id));
			},
			drainFeedQueue() {
				const events = this.feedQueue;
				this.feedQueue = [];
				events.forEach(event => {
					if (event.kind === 'counter') {
						this.applyCounterUpdate(event.counterValue, event.rowIds, {
							isFromQueue: true
						});
						return;
					}
					if (event.kind === 'deleted') {
						this.applyRowsDeleted(event.rowIds);
						return;
					}
					if (event.kind === 'added') {
						this.applyRowAdded(event.row);
						return;
					}
					this.applyRowUpdated(event.row);
				});
			},
			putOutFeedRefresh() {
				this.isRefreshingFromFeed = false;
				this.needsAnotherRefresh = false;
				this.needsRefreshAfterNextPage = false;
				this.loadAskedByFeed = false;
			},
			settleFeedQueueOfReader(isRefused) {
				const marksBeforeLoad = this.seenByUsBeforeLoad;
				this.seenByUsBeforeLoad = null;
				if (isRefused) {
					this.feedQueue = this.feedQueue.filter(event => event.kind === 'counter');
					this.drainFeedQueue();
					return;
				}
				this.drainFeedQueue();
				marksBeforeLoad?.forEach(rowId => {
					this.seenByUs.delete(rowId);
				});
			},
			rememberMarksBeforeLoad() {
				if (this.seenByUsBeforeLoad === null) {
					this.seenByUsBeforeLoad = new Set(this.seenByUs);
				}
			},
			refreshWindowSize() {
				return Math.max(this.rows.length, PAGE_SIZE);
			},
			canRefreshFromFeed() {
				return this.gateway !== null && !this.isLoading && !this.isReloading && !this.isLoadingNextPage;
			},
			async refreshFromFeed() {
				const query = this.appliedQuery;
				const gateway = this.gateway;
				if (query === null || gateway === null) {
					return;
				}
				if (this.isRefreshingFromFeed) {
					this.needsAnotherRefresh = true;
					return;
				}
				if (!this.canRefreshFromFeed()) {
					if (this.isLoadingNextPage) {
						this.needsRefreshAfterNextPage = true;
					}
					return;
				}
				const idsBefore = new Set(this.rows.map(row => row.id));
				const windowSize = this.refreshWindowSize();
				const isWholeWindow = windowSize <= gateway.maxPageSize;
				const limit = isWholeWindow ? windowSize : gateway.maxPageSize;
				this.isRefreshingFromFeed = true;
				this.isLoading = true;
				this.loadAskedByFeed = true;
				let page = null;
				try {
					page = await gateway.fetchPage(pageQueryOf(query, null, limit));
				} catch {
				}
				if (this.appliedQuery !== query) {
					return;
				}
				try {
					if (page !== null) {
						const answered = page.rows.map(row => this.lowerSeenByUs(row));
						if (isWholeWindow) {
							this.rows = answered;
							this.cursor = page.cursor;
							this.hasMore = page.hasMore;
						} else {
							this.rows = answerOverHeldRows(answered, this.rows);
						}
						this.hasAnswered = true;
						this.loadedQuery = query;
					}
					this.isLoading = false;
					const added = this.rows.filter(row => !idsBefore.has(row.id)).length;
					if (added > 0) {
						this.feedListener?.onRowsAdded(added);
					}
					this.drainFeedQueue();
				} finally {
					this.isRefreshingFromFeed = false;
					if (this.needsAnotherRefresh) {
						this.needsAnotherRefresh = false;
						void this.refreshFromFeed();
					}
				}
			}
		}
	});

	const useSyncCallsPageStore = ui_vue3_pinia.defineStore('call-sync-calls-page', {
		state: () => ({
			selectedRowId: null,
			selectedDialogId: null
		}),
		actions: {
			selectRow(rowId, dialogId) {
				this.selectedRowId = rowId;
				this.selectedDialogId = dialogId;
			},
			clearSelection() {
				this.selectedRowId = null;
				this.selectedDialogId = null;
			}
		}
	});

	const PhoneCallStarterKey = 'phoneCallStarter';

	const ScreenReaderAnnouncerKey = 'screenReaderAnnouncer';

	function isNextPageThresholdReached(scrollTop, scrollHeight, clientHeight) {
		const bottomOfVisibleContent = scrollTop + clientHeight;
		const oneScreenBeforeTheEnd = scrollHeight - clientHeight;
		return bottomOfVisibleContent >= oneScreenBeforeTheEnd;
	}

	const ROW_HEIGHT = 75;
	const ROW_HEIGHT_TALL = 105;
	const OVERSCAN_ROWS = 5;
	function createRowOffsets(heights) {
		const offsets = [0];
		for (const height of heights) {
			offsets.push(offsets[offsets.length - 1] + height);
		}
		return offsets;
	}
	function createVirtualWindow(offsets, scrollTop, viewportHeight) {
		const total = offsets.length - 1;
		if (total <= 0) {
			return {
				start: 0,
				end: 0,
				offsetTop: 0,
				offsetBottom: 0
			};
		}
		const topRow = rowAt(offsets, scrollTop);
		const inSightEnd = rowsFilling(offsets, offsets[topRow + 1] + viewportHeight);
		const lastStart = rowAt(offsets, offsets[total - 1] - viewportHeight) - 2 * OVERSCAN_ROWS;
		const firstEnd = rowsFilling(offsets, offsets[1] + viewportHeight) + 2 * OVERSCAN_ROWS;
		const start = Math.max(0, Math.min(lastStart, topRow - OVERSCAN_ROWS));
		const end = Math.min(total, Math.max(firstEnd, inSightEnd + OVERSCAN_ROWS));
		return {
			start,
			end,
			offsetTop: offsets[start],
			offsetBottom: offsets[total] - offsets[end]
		};
	}
	function rowAt(offsets, point) {
		let low = 0;
		let high = offsets.length - 2;
		while (low < high) {
			const middle = Math.ceil((low + high) / 2);
			if (offsets[middle] <= point) {
				low = middle;
			} else {
				high = middle - 1;
			}
		}
		return low;
	}
	function rowsFilling(offsets, point) {
		let low = 0;
		let high = offsets.length - 1;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (offsets[middle] >= point) {
				high = middle;
			} else {
				low = middle + 1;
			}
		}
		return low;
	}

	function anchorOf(rows, previousRows, topRow) {
		const indexById = new Map(rows.map((row, index) => [row.id, index]));
		for (let previousIndex = topRow.index; previousIndex < previousRows.length; previousIndex++) {
			const index = indexById.get(previousRows[previousIndex].id);
			if (index !== undefined) {
				return {
					index,
					scrolledPast: previousIndex === topRow.index ? topRow.scrolledPast : 0
				};
			}
		}
		return null;
	}
	function useVirtualWindow(area, source, heightOf) {
		const scrollTop = ui_vue3.ref(0);
		const viewportHeight = ui_vue3.ref(0);
		let anchoredScrollTop = null;
		const offsets = ui_vue3.computed(() => createRowOffsets(source().map(row => heightOf(row))));
		const bounds = ui_vue3.computed(() => createVirtualWindow(offsets.value, scrollTop.value, viewportHeight.value));
		const start = ui_vue3.computed(() => bounds.value.start);
		const end = ui_vue3.computed(() => bounds.value.end);
		const offsetTop = ui_vue3.computed(() => bounds.value.offsetTop);
		const offsetBottom = ui_vue3.computed(() => bounds.value.offsetBottom);
		function measure() {
			const node = area.value;
			if (node === null) {
				return;
			}
			scrollTop.value = node.scrollTop;
			viewportHeight.value = node.clientHeight;
		}
		const resizeObserver = new ResizeObserver(() => {
			measure();
		});
		ui_vue3.onMounted(() => {
			measure();
			if (area.value !== null) {
				resizeObserver.observe(area.value);
			}
		});
		ui_vue3.onBeforeUnmount(() => {
			resizeObserver.disconnect();
		});
		function topRowOf(rows, scrolled) {
			let top = 0;
			for (const [index, row] of rows.entries()) {
				const bottom = top + heightOf(row);
				if (bottom > scrolled) {
					return {
						id: row.id,
						index,
						scrolledPast: scrolled - top
					};
				}
				top = bottom;
			}
			return null;
		}
		function anchorRowAtTop(rows, previousRows) {
			const node = area.value;
			if (node === null || node.scrollTop <= 0) {
				return;
			}
			const topRow = topRowOf(previousRows, node.scrollTop);
			if (topRow === null) {
				return;
			}
			const anchor = anchorOf(rows, previousRows, topRow);
			if (anchor === null) {
				return;
			}
			anchoredScrollTop = offsets.value[anchor.index] + anchor.scrolledPast;
			scrollTop.value = anchoredScrollTop;
		}
		function restoreAnchoredScroll() {
			const node = area.value;
			if (node !== null && anchoredScrollTop !== null && node.scrollTop !== anchoredScrollTop) {
				node.scrollTop = anchoredScrollTop;
			}
			anchoredScrollTop = null;
		}
		ui_vue3.watch(source, anchorRowAtTop, {
			flush: 'pre'
		});
		ui_vue3.watch(source, () => {
			restoreAnchoredScroll();
			measure();
		}, {
			flush: 'post'
		});
		return {
			virtualWindow: ui_vue3.computed(() => ({
				rows: source().slice(start.value, end.value),
				start: start.value,
				offsetTop: offsetTop.value,
				offsetBottom: offsetBottom.value
			})),
			measureWindow: measure
		};
	}

	function markerOf(binding) {
		const host = binding.instance;
		return host?.seenMarker ?? null;
	}
	const ListLoad = {
		FirstPage: 'first-page',
		Reload: 'reload'
	};
	const NOTHING_FOUND_TEST_ID = 'call-sync-calls-nothing-found';
	const COMPOSITION_ANNOUNCE_WINDOW = Math.max(SHARED_VOICE_BEAT_MS, 1000);
	function phraseOfComposition(added, removed) {
		if (added > 0 && removed > 0) {
			return {
				messageId: 'CALL_SYNC_CALLS_LIST_CHANGED'
			};
		}
		if (added > 1) {
			return {
				messageId: 'CALL_SYNC_CALLS_LIST_ROWS_ADDED',
				replacements: {
					'#VALUE#': String(added)
				}
			};
		}
		if (added === 1) {
			return {
				messageId: 'CALL_SYNC_CALLS_LIST_ROW_ADDED'
			};
		}
		if (removed > 1) {
			return {
				messageId: 'CALL_SYNC_CALLS_LIST_ROWS_REMOVED',
				replacements: {
					'#VALUE#': String(removed)
				}
			};
		}
		if (removed === 1) {
			return {
				messageId: 'CALL_SYNC_CALLS_LIST_ROW_REMOVED'
			};
		}
		return null;
	}
	function rowHeightOf(row) {
		return hasParticipantsStack(row) ? ROW_HEIGHT_TALL : ROW_HEIGHT;
	}
	function isFocusLost() {
		return document.activeElement === document.body;
	}
	const CallList = ui_vue3.defineComponent({
		name: 'CallSyncCallsList',
		components: {
			CallRow,
			EmptyState,
			ListSkeleton
		},
		directives: {
			unseen: {
				mounted(el, binding) {
					if (binding.value === null) {
						return;
					}
					markerOf(binding)?.observe(el, binding.value);
				},
				updated(el, binding) {
					if (binding.value === binding.oldValue) {
						return;
					}
					const marker = markerOf(binding);
					marker?.unobserve(el);
					if (binding.value !== null) {
						marker?.observe(el, binding.value);
					}
				},
				beforeUnmount(el, binding) {
					markerOf(binding)?.unobserve(el);
				}
			}
		},
		inject: {
			loc: {
				default: () => key => key
			},
			phoneCallStarter: {
				from: PhoneCallStarterKey,
				default: null
			}
		},
		setup() {
			const announcer = ui_vue3.inject(ScreenReaderAnnouncerKey, null);
			const callHistoryStore = useCallHistoryStore();
			const area = ui_vue3.ref(null);
			const {
				virtualWindow,
				measureWindow
			} = useVirtualWindow(area, () => callHistoryStore.rows, rowHeightOf);
			const announceOutbox = announcer === null ? null : createAnnounceOutbox({
				speak: phrase => {
					announcer.announce(phrase);
				}
			});
			if (announceOutbox !== null) {
				ui_vue3.provide(AnnounceOutboxKey, announceOutbox);
			}
			return {
				callHistoryStore,
				syncCallsPageStore: useSyncCallsPageStore(),
				area,
				virtualWindow,
				measureWindow,
				errorMessageId: ui_vue3.useId(),
				nextPageErrorMessageId: ui_vue3.useId(),
				reloadErrorMessageId: ui_vue3.useId(),
				announceOutbox
			};
		},
		data() {
			return {
				rowsBeforeNextPage: 0,
				queryOfNextPage: null,
				activeRowId: null,
				seenMarker: null,
				rowsByFeedDuringNextPage: null,
				rowsAddedByFeed: 0,
				rowsRemovedByFeed: 0,
				compositionWindow: null,
				shouldMeasureThresholdAfterRender: false
			};
		},
		computed: {
			rows() {
				return this.callHistoryStore.rows;
			},
			selectedRowId() {
				return this.syncCallsPageStore.selectedRowId;
			},
			appliedQuery() {
				return this.callHistoryStore.appliedQuery;
			},
			listLoad() {
				if (this.callHistoryStore.isReloading) {
					return ListLoad.Reload;
				}
				const isWaitingForFirstAnswer = this.rows.length === 0 && !this.callHistoryStore.hasError && !this.callHistoryStore.hasAnswered;
				return isWaitingForFirstAnswer ? ListLoad.FirstPage : null;
			},
			showsSkeleton() {
				return this.listLoad !== null;
			},
			showsError() {
				return this.callHistoryStore.hasError;
			},
			showsEmptyState() {
				return this.callHistoryStore.isEmpty;
			},
			isEmptyStateDrawn() {
				return this.showsEmptyState && !this.showsSkeleton;
			},
			showsNothingFound() {
				const query = this.callHistoryStore.loadedQuery;
				return this.showsEmptyState && query !== null && isNarrowedQuery(query);
			},
			emptyStateProps() {
				if (!this.showsNothingFound) {
					return {};
				}
				return {
					title: this.getMessage('CALL_SYNC_CALLS_NOTHING_FOUND_TITLE'),
					description: this.getMessage('CALL_SYNC_CALLS_NOTHING_FOUND_DESCRIPTION'),
					testId: NOTHING_FOUND_TEST_ID
				};
			},
			emptyStateTitleId() {
				return this.showsNothingFound ? 'CALL_SYNC_CALLS_NOTHING_FOUND_TITLE' : 'CALL_SYNC_CALLS_EMPTY_STATE_TITLE';
			},
			showsReloadError() {
				return this.callHistoryStore.hasReloadError;
			},
			isLoadingNextPage() {
				return this.callHistoryStore.isLoadingNextPage;
			},
			showsNextPageSkeleton() {
				return this.isLoadingNextPage && !this.showsSkeleton;
			},
			showsNextPageError() {
				return this.callHistoryStore.hasNextPageError;
			},
			canLoadNextPage() {
				return this.callHistoryStore.canLoadNextPage;
			},
			isWorking() {
				return this.showsSkeleton || this.isLoadingNextPage;
			},
			isActiveRowInWindow() {
				const activeRowId = this.activeRowId;
				if (activeRowId === null) {
					return false;
				}
				return this.virtualWindow.rows.some(row => row.id === activeRowId);
			}
		},
		watch: {
			virtualWindow: {
				handler(nextWindow) {
					this.handFocusOffRowsLeaving(nextWindow.rows);
					this.dropActiveRowLeaving(nextWindow.rows);
				},
				flush: 'pre'
			},
			appliedQuery() {
				this.dropCompositionWindow();
				this.announceOutbox?.dropHeldPhrases();
			},
			isWorking: {
				handler(isWorking) {
					if (isWorking) {
						this.say('CALL_SYNC_CALLS_LIST_LOADING');
					}
				},
				immediate: true
			},
			listLoad(load, previousLoad) {
				if (load === ListLoad.Reload) {
					this.handFocusOffReplacedRows();
					this.scrollAreaToTop();
					return;
				}
				if (load !== null) {
					return;
				}
				if (previousLoad === ListLoad.Reload) {
					this.sayReloadEnd();
					return;
				}
				this.sayFirstPageEnd();
			},
			isLoadingNextPage(isLoading) {
				if (isLoading) {
					this.rowsBeforeNextPage = this.rows.length;
					this.queryOfNextPage = this.appliedQuery;
					this.rowsByFeedDuringNextPage = 0;
					return;
				}
				const rowsByFeed = this.rowsByFeedDuringNextPage ?? 0;
				this.rowsByFeedDuringNextPage = null;
				if (this.showsNextPageError || this.appliedQuery !== this.queryOfNextPage) {
					return;
				}
				const appended = this.rows.length - this.rowsBeforeNextPage - rowsByFeed;
				if (appended > 0) {
					this.say('CALL_SYNC_CALLS_LIST_NEXT_PAGE_LOADED', {
						'#VALUE#': String(appended)
					});
					return;
				}
				this.sayListLoadedOrEmpty();
			},
			canLoadNextPage(isOpen) {
				if (!isOpen || this.callHistoryStore.loadAskedByFeed) {
					return;
				}
				void this.$nextTick(() => {
					this.loadNextPageIfThresholdReached();
				});
			},
			rows: {
				handler() {
					if (!this.shouldMeasureThresholdAfterRender) {
						return;
					}
					this.shouldMeasureThresholdAfterRender = false;
					this.loadNextPageIfThresholdReached();
				},
				flush: 'post'
			},
			showsEmptyState: {
				handler(showsEmptyState) {
					if (showsEmptyState) {
						void this.moveFocusOntoEmptyState();
					}
				},
				flush: 'post'
			},
			isEmptyStateDrawn: {
				handler(isEmptyStateDrawn) {
					if (!isEmptyStateDrawn) {
						this.handFocusOffEmptyStateLeaving();
					}
				},
				flush: 'pre'
			}
		},
		created() {
			this.seenMarker = ui_vue3.markRaw(createSeenMarker({
				lowerOnScreen: rowIds => this.callHistoryStore.lowerUnseen(rowIds),
				sendBatch: rowIds => this.callHistoryStore.sendSeen(rowIds)
			}));
		},
		mounted() {
			const area = this.$refs.area;
			if (area !== undefined) {
				this.seenMarker?.start(area);
			}
			void this.callHistoryStore.loadFirstPage();
			this.callHistoryStore.subscribeToFeed({
				onRowRemoved: () => this.handleRowRemovedByFeed(),
				onRowsAdded: count => this.handleRowsAddedByFeed(count)
			});
		},
		beforeUnmount() {
			this.callHistoryStore.unsubscribeFromFeed();
			this.callHistoryStore.closePendingRequests();
			this.dropCompositionWindow();
			this.announceOutbox?.destroy();
			this.seenMarker?.destroy();
			this.seenMarker = null;
		},
		methods: {
			getMessage(messageId, replacements) {
				return this.loc(messageId, replacements);
			},
			say(messageId, replacements) {
				this.announceOutbox?.write(this.getMessage(messageId, replacements));
			},
			sayFirstPageEnd() {
				if (this.showsError) {
					return;
				}
				this.sayListLoadedOrEmpty();
			},
			sayListLoadedOrEmpty() {
				if (this.showsEmptyState) {
					this.tellEmptyAnswer();
					return;
				}
				this.say('CALL_SYNC_CALLS_LIST_LOADED');
			},
			sayReloadEnd() {
				if (this.showsReloadError) {
					this.say('CALL_SYNC_CALLS_LIST_RELOAD_ERROR');
					return;
				}
				if (this.showsEmptyState) {
					this.tellEmptyAnswer();
					return;
				}
				this.say('CALL_SYNC_CALLS_LIST_RELOADED', {
					'#VALUE#': String(this.rows.length)
				});
			},
			tellEmptyAnswer() {
				if (document.activeElement === this.$refs.area) {
					void this.moveFocusOntoEmptyState();
					return;
				}
				this.say(this.emptyStateTitleId);
			},
			scrollAreaToTop() {
				const area = this.$refs.area;
				if (area === undefined) {
					return;
				}
				area.scrollTop = 0;
				this.measureWindow();
			},
			loadNextPageIfThresholdReached() {
				if (!this.callHistoryStore.canLoadNextPage) {
					return;
				}
				const area = this.$refs.area;
				if (area === undefined || !isNextPageThresholdReached(area.scrollTop, area.scrollHeight, area.clientHeight)) {
					return;
				}
				void this.callHistoryStore.loadNextPage();
			},
			async handleRetry() {
				const heldFocus = document.activeElement === this.$refs.retry;
				if (heldFocus) {
					this.focusArea();
				}
				await this.callHistoryStore.retryFirstPage();
				await this.$nextTick();
				if (!heldFocus || !this.isFocusLeftToList()) {
					return;
				}
				if (this.showsError) {
					this.$refs.retry?.focus();
					return;
				}
				this.focusAnswer();
			},
			async handleReloadRetry() {
				const heldFocus = document.activeElement === this.$refs.reloadRetry;
				if (heldFocus) {
					this.focusArea();
				}
				await this.callHistoryStore.reloadList();
				await this.$nextTick();
				if (!heldFocus || !this.isFocusLeftToList()) {
					return;
				}
				if (this.showsReloadError) {
					this.$refs.reloadRetry?.focus();
					return;
				}
				this.focusAnswer();
			},
			async handleNextPageRetry() {
				const heldFocus = document.activeElement === this.$refs.nextPageRetry;
				if (heldFocus) {
					this.focusArea();
				}
				await this.callHistoryStore.retryNextPage();
				await this.$nextTick();
				if (!heldFocus || !this.isFocusLeftToList()) {
					return;
				}
				if (this.showsNextPageError) {
					this.$refs.nextPageRetry?.focus();
					return;
				}
				this.focusArea();
			},
			focusAnswer() {
				if (this.showsEmptyState) {
					const emptyState = this.$refs.emptyState;
					emptyState?.$el?.focus();
					return;
				}
				this.focusArea();
			},
			async moveFocusOntoEmptyState() {
				if (document.activeElement !== this.$refs.area) {
					return;
				}
				await this.$nextTick();
				if (!this.showsEmptyState || document.activeElement !== this.$refs.area) {
					return;
				}
				this.focusAnswer();
			},
			focusArea() {
				this.$refs.area?.focus();
			},
			isFocusLeftToList() {
				return isFocusLost() || document.activeElement === this.$refs.area;
			},
			handleRowsAddedByFeed(count) {
				this.countFeedRowsIntoNextPage(count);
				this.gatherComposition(count, 0);
			},
			handleRowRemovedByFeed() {
				this.shouldMeasureThresholdAfterRender = true;
				this.countFeedRowsIntoNextPage(-1);
				this.gatherComposition(0, 1);
			},
			countFeedRowsIntoNextPage(delta) {
				if (this.rowsByFeedDuringNextPage !== null) {
					this.rowsByFeedDuringNextPage += delta;
				}
			},
			gatherComposition(added, removed) {
				if (this.announceOutbox === null || document.hidden) {
					return;
				}
				this.rowsAddedByFeed += added;
				this.rowsRemovedByFeed += removed;
				this.openCompositionWindow();
			},
			openCompositionWindow() {
				if (this.compositionWindow !== null) {
					return;
				}
				this.compositionWindow = setTimeout(() => {
					this.closeCompositionWindow();
				}, COMPOSITION_ANNOUNCE_WINDOW);
			},
			closeCompositionWindow() {
				const phrase = phraseOfComposition(this.rowsAddedByFeed, this.rowsRemovedByFeed);
				this.compositionWindow = null;
				this.rowsAddedByFeed = 0;
				this.rowsRemovedByFeed = 0;
				if (phrase === null || document.hidden) {
					return;
				}
				this.say(phrase.messageId, phrase.replacements);
			},
			dropCompositionWindow() {
				if (this.compositionWindow !== null) {
					clearTimeout(this.compositionWindow);
					this.compositionWindow = null;
				}
				this.rowsAddedByFeed = 0;
				this.rowsRemovedByFeed = 0;
			},
			handleSelect(rowId) {
				const row = this.virtualWindow.rows.find(item => item.id === rowId);
				if (row === undefined) {
					return;
				}
				if (row.kind === CallKind.Telephony) {
					this.phoneCallStarter?.start(row.phoneNumber);
					return;
				}
				this.syncCallsPageStore.selectRow(row.id, row.dialogId);
			},
			handleRowActivate(rowId) {
				this.activeRowId = rowId;
			},
			moveFocus(event, step) {
				const target = event.target;
				const item = target?.closest('li') ?? null;
				if (item === null) {
					return;
				}
				const neighbour = step > 0 ? item.nextElementSibling : item.previousElementSibling;
				const button = rowButtonOf(neighbour);
				if (button === null) {
					return;
				}
				event.preventDefault();
				button.focus();
			},
			focusFirstRowInView(event) {
				const area = this.$refs.area;
				const items = this.$refs.items ?? null;
				if (area === undefined || items === null) {
					return;
				}
				const areaTop = area.getBoundingClientRect().top;
				const firstInView = [...items.children].find(item => {
					return item.getBoundingClientRect().bottom > areaTop;
				});
				const button = rowButtonOf(firstInView ?? null);
				if (button === null) {
					return;
				}
				event.preventDefault();
				button.focus();
			},
			focusedRowId() {
				const focused = document.activeElement;
				const drawnRows = this.$refs.drawnRows ?? [];
				if (focused === null) {
					return null;
				}
				return drawnRows.find(drawnRow => drawnRow.contains(focused))?.row.id ?? null;
			},
			handFocusOffRowsLeaving(windowRows) {
				const focusedRowId = this.focusedRowId();
				if (focusedRowId === null) {
					return;
				}
				const staysInWindow = windowRows.some(row => row.id === focusedRowId);
				if (staysInWindow) {
					return;
				}
				this.$refs.area?.focus({
					preventScroll: true
				});
			},
			handFocusOffEmptyStateLeaving() {
				const emptyState = this.$refs.emptyState;
				const block = emptyState?.$el;
				if (block === undefined || !block.contains(document.activeElement)) {
					return;
				}
				this.$refs.area?.focus({
					preventScroll: true
				});
			},
			dropActiveRowLeaving(windowRows) {
				const activeRowId = this.activeRowId;
				const isActiveRowLeaving = activeRowId !== null && !windowRows.some(row => row.id === activeRowId);
				if (isActiveRowLeaving) {
					this.activeRowId = null;
				}
			},
			handFocusOffReplacedRows() {
				if (this.focusedRowId() !== null) {
					this.$refs.area?.focus({
						preventScroll: true
					});
				}
				this.activeRowId = null;
			}
		},
		template: `
		<div
			v-if="showsReloadError"
			class="call-sync-calls-reload-error"
			data-testid="call-sync-calls-reload-error"
		>
			<span :id="reloadErrorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_RELOAD_ERROR') }}</span>
			<button
				ref="reloadRetry"
				type="button"
				class="call-sync-calls-reload-error__retry"
				data-testid="call-sync-calls-reload-retry"
				:aria-describedby="reloadErrorMessageId"
				@click="handleReloadRetry"
			>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
		</div>
		<div
			ref="area"
			class="call-sync-calls-list"
			data-testid="call-sync-calls-list"
			role="region"
			:aria-label="getMessage('CALL_SYNC_CALLS_LIST_LABEL')"
			:tabindex="isActiveRowInWindow ? -1 : 0"
			:aria-busy="isWorking ? 'true' : null"
			@scroll="measureWindow(); loadNextPageIfThresholdReached()"
			@keydown.down.self.exact="focusFirstRowInView"
			@keydown.up.self.exact="focusFirstRowInView"
		>
			<ListSkeleton
				v-if="showsSkeleton"
				class="call-sync-calls-list__skeleton"
				test-id="call-sync-calls-list-skeleton"
			/>
			<ul
				v-else-if="rows.length > 0"
				ref="items"
				class="call-sync-calls-list__items"
				data-testid="call-sync-calls-list-items"
				role="list"
				:style="{
					paddingTop: virtualWindow.offsetTop + 'px',
					paddingBottom: virtualWindow.offsetBottom + 'px',
				}"
				@keydown.down.exact="moveFocus($event, 1)"
				@keydown.up.exact="moveFocus($event, -1)"
			>
				<CallRow
					v-for="(row, index) in virtualWindow.rows"
					ref="drawnRows"
					:key="row.id"
					v-unseen="row.isUnseen ? row.id : null"
					:row="row"
					:selected="row.id === selectedRowId"
					:tab-stop="row.id === activeRowId"
					:aria-setsize="rows.length"
					:aria-posinset="virtualWindow.start + index + 1"
					@select="handleSelect"
					@activate="handleRowActivate"
				/>
			</ul>
			<div
				v-else-if="showsError"
				class="call-sync-calls-list__error"
				data-testid="call-sync-calls-list-error"
				role="alert"
			>
				<span :id="errorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_ERROR') }}</span>
				<button
					ref="retry"
					type="button"
					class="call-sync-calls-list__retry"
					data-testid="call-sync-calls-list-retry"
					:aria-describedby="errorMessageId"
					@click="handleRetry"
				>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
			</div>
			<EmptyState v-else-if="showsEmptyState" ref="emptyState" v-bind="emptyStateProps"/>
			<ListSkeleton
				v-if="showsNextPageSkeleton"
				class="call-sync-calls-list__next-page-skeleton"
				test-id="call-sync-calls-list-next-page-skeleton"
			/>
			<div
				v-if="showsNextPageError"
				class="call-sync-calls-list__next-page-error"
				data-testid="call-sync-calls-list-next-page-error"
				role="alert"
			>
				<span :id="nextPageErrorMessageId">{{ getMessage('CALL_SYNC_CALLS_LIST_NEXT_PAGE_ERROR') }}</span>
				<button
					ref="nextPageRetry"
					type="button"
					class="call-sync-calls-list__retry"
					data-testid="call-sync-calls-list-next-page-retry"
					:aria-describedby="nextPageErrorMessageId"
					@click="handleNextPageRetry"
				>{{ getMessage('CALL_SYNC_CALLS_LIST_RETRY') }}</button>
			</div>
		</div>
	`
	});

	const ITEM_VALUES = [CallListFilter.All, CallListFilter.Outgoing, CallListFilter.Incoming, CallListFilter.Missed];
	const FILTER_PHRASES = {
		[CallListFilter.All]: 'CALL_SYNC_CALLS_FILTER_ALL',
		[CallListFilter.Outgoing]: 'CALL_SYNC_CALLS_FILTER_OUTGOING',
		[CallListFilter.Incoming]: 'CALL_SYNC_CALLS_FILTER_INCOMING',
		[CallListFilter.Missed]: 'CALL_SYNC_CALLS_FILTER_MISSED'
	};
	const CHECK_ICON_SIZE = 18;
	const FilterMenu = ui_vue3.defineComponent({
		name: 'CallSyncCallsFilterMenu',
		components: {
			CallIcon: call_component_ui_icon.CallIcon
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			value: {
				type: String,
				required: true
			},
			menuId: {
				type: String,
				required: true
			}
		},
		emits: ['select', 'close'],
		setup() {
			return {
				CHECK_ICON_SIZE
			};
		},
		computed: {
			getMessage() {
				return this.loc;
			},
			items() {
				return ITEM_VALUES.map(value => ({
					value,
					label: this.getMessage(FILTER_PHRASES[value]),
					testId: `call-sync-calls-filter-menu-item-${value}`
				}));
			}
		},
		methods: {
			itemButtons() {
				const root = this.$el;
				if (root === null) {
					return [];
				}
				return [...root.querySelectorAll('button')];
			},
			focusItemAt(index) {
				this.itemButtons()[index]?.focus();
			},
			focusSelected() {
				const index = this.items.findIndex(item => item.value === this.value);
				this.focusItemAt(index === -1 ? 0 : index);
			},
			focusFirst() {
				this.focusItemAt(0);
			},
			focusLast() {
				this.focusItemAt(this.items.length - 1);
			},
			moveFocus(event, step) {
				const buttons = this.itemButtons();
				const target = event.target;
				if (buttons.length === 0 || target === null) {
					return;
				}
				const current = buttons.findIndex(button => button.contains(target));
				if (current === -1) {
					return;
				}
				buttons[(current + step + buttons.length) % buttons.length].focus();
			},
			emitClose(reason) {
				this.$emit('close', reason);
			},
			handleSelect(value) {
				this.$emit('select', value);
				this.emitClose('select');
			},
			handleEscape(event) {
				event.stopPropagation();
				this.emitClose('escape');
			}
		},
		template: `
		<div
			:id="menuId"
			class="call-sync-calls-filter-menu"
			data-testid="call-sync-calls-filter-menu"
			role="menu"
			aria-orientation="vertical"
			:aria-label="getMessage('CALL_SYNC_CALLS_FILTER_BUTTON_ARIA')"
			@keydown.down.prevent="moveFocus($event, 1)"
			@keydown.up.prevent="moveFocus($event, -1)"
			@keydown.home.prevent="focusFirst"
			@keydown.end.prevent="focusLast"
			@keydown.esc="handleEscape"
		>
			<div
				class="call-sync-calls-filter-menu__group"
				data-testid="call-sync-calls-filter-menu-group"
				role="group"
			>
				<button
					v-for="item in items"
					:key="item.value"
					type="button"
					class="call-sync-calls-filter-menu__item"
					:data-testid="item.testId"
					role="menuitemradio"
					:aria-checked="item.value === value ? 'true' : 'false'"
					tabindex="-1"
					@click="handleSelect(item.value)"
				>
					<span class="call-sync-calls-filter-menu__label">{{ item.label }}</span>
					<CallIcon
						v-if="item.value === value"
						class="call-sync-calls-filter-menu__check"
						icon="check"
						color="black"
						:size="CHECK_ICON_SIZE"
					/>
				</button>
			</div>
		</div>
	`
	});

	const FOCUS_RETURNING_REASONS = new Set(['escape', 'select']);
	const CLEAR_ICON_SIZE = 18;
	const SEARCH_RELOAD_DELAY = 300;
	const SEARCH_MAX_LENGTH = 255;
	const CallListHeader = ui_vue3.defineComponent({
		name: 'CallSyncCallsListHeader',
		components: {
			CallIcon: call_component_ui_icon.CallIcon,
			FilterMenu
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		setup() {
			return {
				callHistoryStore: useCallHistoryStore(),
				menuId: ui_vue3.useId(),
				CLEAR_ICON_SIZE,
				SEARCH_MAX_LENGTH
			};
		},
		data() {
			return {
				isMenuOpen: false,
				reloadTimerId: null,
				isFilterButtonPressed: false
			};
		},
		computed: {
			getMessage() {
				return this.loc;
			},
			filter() {
				return this.callHistoryStore.filter;
			},
			isFiltered() {
				return this.filter !== CallListFilter.All;
			},
			search() {
				return this.callHistoryStore.search;
			},
			isReloading() {
				return this.callHistoryStore.isReloading;
			},
			filterButtonLabel() {
				return this.getMessage('CALL_SYNC_CALLS_FILTER_BUTTON_VALUE_ARIA', {
					'#VALUE#': this.getMessage(FILTER_PHRASES[this.filter])
				});
			}
		},
		mounted() {
			document.addEventListener('pointerdown', this.handleDocumentPointerDown);
		},
		beforeUnmount() {
			document.removeEventListener('pointerdown', this.handleDocumentPointerDown);
			this.stopReloadTimer();
		},
		methods: {
			toggleMenu(event) {
				if (this.isMenuOpen) {
					this.isMenuOpen = false;
					return;
				}
				if (event.detail === 0) {
					void this.openMenuOnSelected();
					return;
				}
				this.isMenuOpen = true;
			},
			handleButtonEscape(event) {
				if (!this.isMenuOpen) {
					return;
				}
				event.stopPropagation();
				this.handleClose('escape');
			},
			async openMenuOnSelected() {
				this.isMenuOpen = true;
				await this.$nextTick();
				const menu = this.$refs.menu;
				menu?.focusSelected();
			},
			async openMenuOnLast() {
				this.isMenuOpen = true;
				await this.$nextTick();
				const menu = this.$refs.menu;
				menu?.focusLast();
			},
			handleSelect(value) {
				this.callHistoryStore.setFilter(value);
				this.reloadListNow();
			},
			handleClose(reason) {
				this.isMenuOpen = false;
				if (!FOCUS_RETURNING_REASONS.has(reason)) {
					return;
				}
				const button = this.$refs.filterButton;
				button?.focus();
			},
			handleSearchInput(event) {
				const field = event.target;
				this.callHistoryStore.setSearch(field.value);
				this.scheduleReload();
			},
			clearSearch() {
				this.callHistoryStore.setSearch('');
				const field = this.$refs.searchField;
				field?.focus();
				this.reloadListNow();
			},
			handleSearchEscape(event) {
				if (this.search === '') {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				this.clearSearch();
			},
			scheduleReload() {
				this.stopReloadTimer();
				this.reloadTimerId = setTimeout(() => {
					this.reloadTimerId = null;
					void this.callHistoryStore.reloadList();
				}, SEARCH_RELOAD_DELAY);
			},
			reloadListNow() {
				this.stopReloadTimer();
				void this.callHistoryStore.reloadList();
			},
			stopReloadTimer() {
				if (this.reloadTimerId === null) {
					return;
				}
				clearTimeout(this.reloadTimerId);
				this.reloadTimerId = null;
			},
			handleDocumentPointerDown(event) {
				const target = event.target;
				this.isFilterButtonPressed = target !== null && this.isOnFilterButton(target);
				if (!this.isMenuOpen) {
					return;
				}
				if (target !== null && this.staysWithMenu(target)) {
					return;
				}
				this.handleClose('outside');
			},
			handleFocusOut(event) {
				const isFilterButtonPressed = this.isFilterButtonPressed;
				this.isFilterButtonPressed = false;
				if (!this.isMenuOpen) {
					return;
				}
				const next = event.relatedTarget;
				const isWalkOntoButton = next !== null && this.isOnFilterButton(next) && !isFilterButtonPressed;
				if (next !== null && this.staysWithMenu(next) && !isWalkOntoButton) {
					return;
				}
				this.handleClose('tab');
			},
			staysWithMenu(node) {
				if (this.isOnFilterButton(node)) {
					return true;
				}
				const menu = this.$refs.menu;
				return menu !== undefined && menu.$el.contains(node);
			},
			isOnFilterButton(node) {
				const button = this.$refs.filterButton;
				return button !== undefined && button.contains(node);
			}
		},
		template: `
		<div
			class="call-sync-calls-list-header"
			data-testid="call-sync-calls-list-header"
			@focusout="handleFocusOut"
		>
			<button
				ref="filterButton"
				type="button"
				class="call-sync-calls-list-header__filter-button"
				:class="{ '--open': isMenuOpen, '--filtered': isFiltered }"
				data-testid="call-sync-calls-list-header-filter-button"
				aria-haspopup="menu"
				:aria-expanded="isMenuOpen ? 'true' : 'false'"
				:aria-controls="isMenuOpen ? menuId : null"
				:aria-label="filterButtonLabel"
				@click="toggleMenu"
				@keydown.down.prevent="openMenuOnSelected"
				@keydown.up.prevent="openMenuOnLast"
				@keydown.esc="handleButtonEscape"
			>
				<span class="call-sync-calls-list-header__filter-icon" aria-hidden="true"></span>
			</button>
			<FilterMenu
				v-if="isMenuOpen"
				ref="menu"
				:menu-id="menuId"
				:value="filter"
				@select="handleSelect"
				@close="handleClose"
			/>
			<div class="call-sync-calls-list-header__search">
				<label
					class="call-sync-calls-list-header__search-area"
					:class="{ '--busy': isReloading }"
					data-testid="call-sync-calls-list-header-search-area"
				>
					<input
						ref="searchField"
						type="search"
						class="call-sync-calls-list-header__search-field"
						data-testid="call-sync-calls-list-header-search"
						:maxlength="SEARCH_MAX_LENGTH"
						:placeholder="getMessage('CALL_SYNC_CALLS_SEARCH_PLACEHOLDER')"
						:aria-label="getMessage('CALL_SYNC_CALLS_SEARCH_LABEL_ARIA')"
						:value="search"
						@input="handleSearchInput"
						@keydown.esc="handleSearchEscape"
					>
				</label>
				<button
					v-if="search !== ''"
					type="button"
					class="call-sync-calls-list-header__search-clear"
					data-testid="call-sync-calls-list-header-search-clear"
					:aria-label="getMessage('CALL_SYNC_CALLS_SEARCH_CLEAR_ARIA')"
					@click="clearSearch"
					@keydown.esc="handleSearchEscape"
				>
					<CallIcon icon="cross" :size="CLEAR_ICON_SIZE"/>
				</button>
			</div>
		</div>
	`
	});

	const ChatPanelLoader = ui_vue3.defineComponent({
		name: 'CallSyncCallsChatPanelLoader',
		inject: {
			loc: {
				default: () => key => key
			}
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			}
		},
		template: `
		<div class="call-sync-calls-chat-panel-loader" data-testid="call-sync-calls-chat-panel-loader">
			<div class="call-sync-calls-chat-panel-loader__ring" aria-hidden="true"/>
			<p class="call-sync-calls-chat-panel-loader__text">{{ getMessage('CALL_SYNC_CALLS_CHAT_LOADING') }}</p>
		</div>
	`
	});

	const ACCENT_START = '#BRAND_ACCENT_START#';
	const ACCENT_END = '#BRAND_ACCENT_END#';
	function splitBrandAccent(phrase) {
		const startParts = phrase.split(ACCENT_START);
		if (startParts.length !== 2) {
			return null;
		}
		const [before, rest] = startParts;
		const endParts = rest.split(ACCENT_END);
		if (endParts.length !== 2 || before.includes(ACCENT_END)) {
			return null;
		}
		const [accent, after] = endParts;
		return {
			before,
			accent,
			after
		};
	}
	function stripBrandAccentMarkers(phrase) {
		return phrase.split(ACCENT_START).join('').split(ACCENT_END).join('');
	}

	const FEATURE_PHRASES = {
		simple: 'CALL_SYNC_CALLS_PROMO_FEATURE_SIMPLE',
		secure: 'CALL_SYNC_CALLS_PROMO_FEATURE_SECURE',
		ai: 'CALL_SYNC_CALLS_PROMO_FEATURE_AI',
		team: 'CALL_SYNC_CALLS_PROMO_FEATURE_TEAM'
	};
	const Promo = ui_vue3.defineComponent({
		name: 'CallSyncCallsPromo',
		inject: {
			loc: {
				default: () => key => key
			}
		},
		setup() {
			const block = ui_vue3.ref(null);
			const isScrollable = ui_vue3.ref(false);
			function measure() {
				const node = block.value;
				if (node === null) {
					return;
				}
				isScrollable.value = node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth;
			}
			const resizeObserver = new ResizeObserver(() => {
				measure();
			});
			ui_vue3.onMounted(() => {
				measure();
				const node = block.value;
				if (node === null) {
					return;
				}
				resizeObserver.observe(node);
				if (node.firstElementChild !== null) {
					resizeObserver.observe(node.firstElementChild);
				}
			});
			ui_vue3.onBeforeUnmount(() => {
				resizeObserver.disconnect();
			});
			return {
				titleId: ui_vue3.useId(),
				block,
				isScrollable,
				isFocused: ui_vue3.ref(false)
			};
		},
		computed: {
			hasTabStop() {
				return this.isScrollable || this.isFocused;
			},
			titlePhrase() {
				return this.getMessage('CALL_SYNC_CALLS_PROMO_TITLE');
			},
			titleParts() {
				return splitBrandAccent(this.titlePhrase);
			},
			plainTitle() {
				return stripBrandAccentMarkers(this.titlePhrase);
			},
			features() {
				return Object.entries(FEATURE_PHRASES).map(([id, phrase]) => {
					return {
						id,
						text: this.getMessage(phrase)
					};
				});
			}
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			}
		},
		template: `
		<div
			ref="block"
			class="call-sync-calls-promo"
			data-testid="call-sync-calls-promo"
			:tabindex="hasTabStop ? 0 : null"
			role="region"
			:aria-labelledby="titleId"
			@focusin="isFocused = true"
			@focusout="isFocused = false"
		>
			<div class="call-sync-calls-promo__content">
				<h2 :id="titleId" class="call-sync-calls-promo__title" data-testid="call-sync-calls-promo-title">
					<template v-if="titleParts">{{ titleParts.before }}<span
						class="call-sync-calls-promo__brand"
						data-testid="call-sync-calls-promo-brand"
					>{{ titleParts.accent }}</span>{{ titleParts.after }}</template>
					<template v-else>{{ plainTitle }}</template>
				</h2>
				<div class="call-sync-calls-promo__body">
					<ul
						class="call-sync-calls-promo__features"
						data-testid="call-sync-calls-promo-features"
						role="list"
					>
						<li
							v-for="feature in features"
							:key="feature.id"
							class="call-sync-calls-promo-feature"
							:data-testid="'call-sync-calls-promo-feature-' + feature.id"
						>
							<span class="call-sync-calls-promo-feature__icon" :class="'--' + feature.id"></span>
							<span class="call-sync-calls-promo-feature__text">{{ feature.text }}</span>
						</li>
					</ul>
					<div
						class="call-sync-calls-promo__illustration"
						data-testid="call-sync-calls-promo-illustration"
					></div>
				</div>
			</div>
		</div>
	`
	});

	const ChatPanelKey = 'chatPanel';

	const ChatPanelHost = ui_vue3.defineComponent({
		name: 'CallSyncCallsChatPanel',
		components: {
			ChatPanelLoader,
			Promo
		},
		inject: {
			loc: {
				default: () => key => key
			},
			chatPanel: {
				from: ChatPanelKey,
				default: null
			}
		},
		setup() {
			return {
				syncCallsPageStore: useSyncCallsPageStore(),
				generation: 0,
				shownDialogId: null
			};
		},
		data() {
			return {
				isWaiting: false,
				outcomeAnnouncement: ''
			};
		},
		computed: {
			panel() {
				return this.chatPanel;
			},
			selectedRowId() {
				return this.syncCallsPageStore.selectedRowId;
			},
			showsPromo() {
				const hasSelection = this.selectedRowId !== null;
				return !hasSelection || this.panel === null;
			},
			announcement() {
				return this.isWaiting ? this.getMessage('CALL_SYNC_CALLS_CHAT_LOADING') : this.outcomeAnnouncement;
			}
		},
		watch: {
			selectedRowId(rowId, previousRowId) {
				this.applySelection(rowId, previousRowId);
			}
		},
		unmounted() {
			this.generation += 1;
			this.shownDialogId = null;
			void this.chatPanel?.unmount();
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			},
			applySelection(rowId, previousRowId) {
				const panel = this.panel;
				if (panel === null) {
					return;
				}
				if (rowId === null) {
					this.takeChatDown(panel, previousRowId);
					return;
				}
				const dialogId = this.syncCallsPageStore.selectedDialogId;
				const isShownDialog = dialogId !== null && dialogId === this.shownDialogId;
				if (isShownDialog) {
					return;
				}
				const isFocusInColumn = this.hasFocusInColumn();
				this.showChat(panel, dialogId);
				if (isFocusInColumn) {
					this.focusRowAfterSwitch(rowId);
				}
			},
			showChat(panel, dialogId) {
				this.generation += 1;
				const generation = this.generation;
				let isRefused = false;
				this.shownDialogId = dialogId;
				this.isWaiting = true;
				void panel.mount({
					container: this.$refs.content,
					dialogId,
					onUnavailable: () => {
						if (generation !== this.generation) {
							return;
						}
						isRefused = true;
						this.syncCallsPageStore.clearSelection();
					}
				}).then(() => {
					const isStale = generation !== this.generation;
					if (isStale || isRefused) {
						return;
					}
					this.isWaiting = false;
					this.outcomeAnnouncement = this.getMessage('CALL_SYNC_CALLS_CHAT_OPENED');
				});
			},
			takeChatDown(panel, previousRowId) {
				this.returnFocus(previousRowId);
				this.generation += 1;
				this.isWaiting = false;
				this.outcomeAnnouncement = '';
				this.shownDialogId = null;
				void panel.unmount();
			},
			returnFocus(rowId) {
				if (rowId === null || !this.hasFocusInColumn()) {
					return;
				}
				this.focusRow(rowId);
			},
			focusRowAfterSwitch(rowId) {
				const generation = this.generation;
				void this.$nextTick(() => {
					if (generation !== this.generation) {
						return;
					}
					this.focusRow(rowId);
				});
			},
			hasFocusInColumn() {
				const host = this.$refs.host;
				return host !== undefined && host.contains(document.activeElement);
			},
			focusRow(rowId) {
				const host = this.$refs.host;
				const target = findRowButton(host, rowId) ?? findListArea(host);
				target?.focus();
			}
		},
		template: `
		<div
			ref="host"
			class="call-sync-calls-chat-panel"
			data-testid="call-sync-calls-chat-panel"
			:aria-busy="isWaiting ? 'true' : null"
		>
			<Promo v-if="showsPromo"/>
			<ChatPanelLoader v-else-if="isWaiting"/>
			<div
				ref="content"
				class="call-sync-calls-chat-panel__content"
				data-testid="call-sync-calls-chat-panel-content"
			/>
		</div>
		<span class="call-sync-calls-visually-hidden" role="status">{{ announcement }}</span>
	`
	});

	const TEXT_ENTRY_TAGS = new Set(['TEXTAREA', 'SELECT']);
	const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);
	function isTextEntry(event) {
		const target = event.target;
		if (!(target instanceof HTMLElement)) {
			return false;
		}
		if (target instanceof HTMLInputElement) {
			return TEXT_INPUT_TYPES.has(target.type);
		}
		return TEXT_ENTRY_TAGS.has(target.tagName) || target.isContentEditable;
	}

	const SyncCallsPage = ui_vue3.defineComponent({
		name: 'CallSyncCallsPage',
		components: {
			CallList,
			CallListHeader,
			Promo
		},
		inject: {
			loc: {
				default: () => key => key
			}
		},
		props: {
			pageTitle: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				syncCallsPageStore: useSyncCallsPageStore()
			};
		},
		methods: {
			getMessage(messageId) {
				return this.loc(messageId);
			},
			handleLayoutEscape(event) {
				const hasSelection = this.syncCallsPageStore.selectedRowId !== null;
				if (isTextEntry(event) || !hasSelection) {
					return;
				}
				event.stopPropagation();
				this.syncCallsPageStore.clearSelection();
			}
		},
		template: `
		<div class="call-sync-calls-layout" data-testid="call-sync-calls-layout" @keydown.esc="handleLayoutEscape">
			<h1 class="call-sync-calls-layout__title" data-testid="call-sync-calls-layout-title">{{ pageTitle }}</h1>
			<section
				class="call-sync-calls-layout__column --list --ui-context-content-light"
				data-testid="call-sync-calls-list-column"
				:aria-label="getMessage('CALL_SYNC_CALLS_LIST_COLUMN_ARIA')"
			>
				<CallListHeader/>
				<CallList/>
			</section>
			<section
				class="call-sync-calls-layout__column --detail --ui-context-content-light"
				data-testid="call-sync-calls-detail-column"
				:aria-label="getMessage('CALL_SYNC_CALLS_DETAIL_COLUMN_ARIA')"
			>
				<slot name="detail">
					<Promo/>
				</slot>
			</section>
		</div>
	`
	});

	exports.CallDirection = CallDirection;
	exports.CallKind = CallKind;
	exports.CallList = CallList;
	exports.CallListFilter = CallListFilter;
	exports.CallOutcome = CallOutcome;
	exports.CallParticipantsGatewayKey = CallParticipantsGatewayKey;
	exports.CallTimeFormatKey = CallTimeFormatKey;
	exports.ChatPanelHost = ChatPanelHost;
	exports.ChatPanelKey = ChatPanelKey;
	exports.CopilotNameKey = CopilotNameKey;
	exports.PhoneCallStarterKey = PhoneCallStarterKey;
	exports.ScreenReaderAnnouncerKey = ScreenReaderAnnouncerKey;
	exports.SyncCallsPage = SyncCallsPage;
	exports.UserProfileOpenerKey = UserProfileOpenerKey;
	exports.matchesCallListFilter = matchesCallListFilter;
	exports.useCallHistoryStore = useCallHistoryStore;
	exports.useSyncCallsPageStore = useSyncCallsPageStore;

})(this.BX.Call.Component.View = this.BX.Call.Component.View || {}, window, window, BX.Vue3, BX.Call.Component.Ui, BX.Call.Component.Ui, BX.Call.Component.Ui, BX, BX.Vue3.Pinia);
//# sourceMappingURL=sync-calls-page.bundle.js.map
