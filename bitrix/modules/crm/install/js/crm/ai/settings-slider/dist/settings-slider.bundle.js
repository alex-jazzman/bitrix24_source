/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, crm_ai_slider, main_core, ui_vue3, ui_vue3_vuex, crm_ai_nameService, ui_iconSet_api_vue, ui_system_alert, ui_system_alert_vue, ui_system_typography_vue, crm_noticePopup, ui_system_input_vue, ui_system_menu_vue, ui_system_label, ui_notification) {
	'use strict';

	function getTopBX() {
		try {
			return window.top.BX ?? window.BX;
		} catch (error) {
			return window.BX;
		}
	}

	const DISABLED_MODE_CODE = 'disabled';
	const CALL_CHANNEL_CODE = 'call';
	const TRANSCRIPTION_SCENARIO_CODE = 'transcription';
	const TRANSCRIPTION_DEPENDENT_SCENARIO_CODES = ['summarize', 'fillFields', 'analyzeCommunication', 'callAssessment'];
	function createEmptySlider() {
		return {
			revision: '',
			scope: {
				entityTypeId: 0,
				categoryId: null,
				categoryName: null
			},
			header: {
				languageId: '',
				languageTitle: '',
				isLanguageSelectorAvailable: false,
				isScenarioSetupAvailable: true
			},
			scenarios: []
		};
	}
	function normalizeSlider(slider) {
		return {
			...slider,
			scenarios: (slider.scenarios ?? []).map(scenario => ({
				...scenario,
				channels: (scenario.channels ?? []).map(channel => ({
					...channel,
					targetEnabled: channel.enabled,
					targetMode: channel.mode,
					isChanged: false
				}))
			}))
		};
	}
	function buildChannelModeOptions(channel, getMessage = main_core.Loc.getMessage) {
		return [{
			code: DISABLED_MODE_CODE,
			title: getMessage('CRM_AI_AUTOMATION_SLIDER_MODE_DISABLED') ?? DISABLED_MODE_CODE,
			enabled: false,
			mode: DISABLED_MODE_CODE
		}, ...(channel.availableModes ?? []).map(mode => ({
			code: mode,
			title: getModeTitle(channel.code, mode, getMessage),
			enabled: true,
			mode
		}))];
	}
	function getSelectedChannelModeOption(channel, getMessage = main_core.Loc.getMessage) {
		return findSelectedOption(channel, buildChannelModeOptions(channel, getMessage));
	}
	function isTranscriptionDependentCallChannel(scenarioCode, channelCode) {
		return channelCode === CALL_CHANNEL_CODE && TRANSCRIPTION_DEPENDENT_SCENARIO_CODES.includes(scenarioCode);
	}
	function collectChangedChannelSelections(scenarios) {
		return (scenarios ?? []).flatMap(scenario => (scenario.channels ?? []).filter(channel => channel.isChanged).map(channel => ({
			scenarioCode: scenario.code,
			channelCode: channel.code,
			targetEnabled: channel.targetEnabled,
			targetMode: channel.targetMode
		})));
	}
	const REASON_MESSAGE_IDS = {
		ai_not_available: 'CRM_AI_AUTOMATION_SLIDER_REASON_AI_NOT_AVAILABLE',
		global_disabled: 'CRM_AI_AUTOMATION_SLIDER_REASON_GLOBAL_DISABLED',
		engine_not_configured: 'CRM_AI_AUTOMATION_SLIDER_REASON_ENGINE_NOT_CONFIGURED',
		subscription_required: 'CRM_AI_AUTOMATION_SLIDER_REASON_SUBSCRIPTION_REQUIRED',
		invalid_scope: 'CRM_AI_AUTOMATION_SLIDER_REASON_INVALID_SCOPE',
		slider_busy: 'CRM_AI_SETTINGS_SLIDER_BUSY_ERROR'
	};
	function getAvailabilityReasonText(reasonCode, getMessage = main_core.Loc.getMessage) {
		const messageId = REASON_MESSAGE_IDS[reasonCode];
		return messageId ? getMessage(messageId, crm_ai_nameService.NameService.copilotNameReplacement()) ?? '' : '';
	}
	const SUBSCRIPTION_REQUIRED_REASON_CODE = 'subscription_required';

	// How a row shows its channel fields.
	const ROW_FIELDS = Object.freeze({
		EDITABLE: 'editable',
		LOCKED: 'locked',
		HIDDEN: 'hidden'
	});

	// With these reasons there is nothing to set up in the row until AI or the scenario itself is turned on.
	const FIELDS_HIDDEN_REASON_CODES = new Set(['ai_not_available', 'global_disabled']);

	// The address comes from the server and opens in the slider of the top window: only an http(s) page of the portal
	// itself may go there. It is resolved against this origin the way the browser resolves it on open.
	function isSafeSidePanelUrl(url) {
		if (!main_core.Type.isStringFilled(url)) {
			return false;
		}
		try {
			const {
				protocol,
				origin
			} = new URL(url, window.location.origin);
			return ['http:', 'https:'].includes(protocol) && origin === window.location.origin;
		} catch (error) {
			return false;
		}
	}

	// A side panel to an address that fails the check gives the notice no button; the reason itself stays.
	function getNoticeAction(action) {
		if (action?.type === 'sidePanel' && !isSafeSidePanelUrl(action.url)) {
			return {
				type: 'none'
			};
		}
		return action ?? {
			type: 'none'
		};
	}
	function isLanguageOnlyMode(header) {
		return header?.isScenarioSetupAvailable === false;
	}
	function getScenarioRowState(scenario, isLanguageOnly = false) {
		if (isLanguageOnly) {
			return {
				notice: null,
				fields: ROW_FIELDS.LOCKED
			};
		}
		const availability = scenario?.availability;
		if (availability?.ready === true) {
			return {
				notice: null,
				fields: ROW_FIELDS.EDITABLE
			};
		}
		const reasonCode = availability?.reasonCode;
		// The subscription is a portal-wide gate: one banner above the rows tells it instead of a notice in each row.
		if (!main_core.Type.isStringFilled(reasonCode) || reasonCode === SUBSCRIPTION_REQUIRED_REASON_CODE) {
			return {
				notice: null,
				fields: ROW_FIELDS.LOCKED
			};
		}
		return {
			notice: {
				reasonCode,
				action: getNoticeAction(availability.action)
			},
			fields: FIELDS_HIDDEN_REASON_CODES.has(reasonCode) ? ROW_FIELDS.HIDDEN : ROW_FIELDS.LOCKED
		};
	}
	function getSubscriptionBanner(scenarios, isLanguageOnly = false) {
		if (isLanguageOnly) {
			return null;
		}
		const waiting = (scenarios ?? []).filter(scenario => scenario.availability?.reasonCode === SUBSCRIPTION_REQUIRED_REASON_CODE);
		if (waiting.length === 0) {
			return null;
		}

		// Only infoHelper opens the plans; any other action of these rows gives the banner no button.
		const action = waiting.map(scenario => scenario.availability.action).find(candidate => candidate?.type === 'infoHelper' && main_core.Type.isStringFilled(candidate.code));
		return {
			action: action ?? null
		};
	}

	// Channels the status names, in the order of its combined phrases.
	const STATUS_CHANNEL_CODES = ['call', 'chat', 'email'];

	// Combined statuses are ready-made phrases, not channel names joined in code: word order and case differ
	// between languages. The key of a combination is its channel codes in STATUS_CHANNEL_CODES order.
	const STATUS_MESSAGE_IDS = Object.freeze({
		ALL: 'CRM_AI_SETTINGS_SLIDER_STATUS_ALL',
		OFF: 'CRM_AI_SETTINGS_SLIDER_STATUS_OFF',
		CALL: 'CRM_AI_SETTINGS_SLIDER_STATUS_CALL',
		CHAT: 'CRM_AI_SETTINGS_SLIDER_STATUS_CHAT',
		EMAIL: 'CRM_AI_SETTINGS_SLIDER_STATUS_EMAIL',
		CALL_CHAT: 'CRM_AI_SETTINGS_SLIDER_STATUS_CALL_CHAT',
		CALL_EMAIL: 'CRM_AI_SETTINGS_SLIDER_STATUS_CALL_EMAIL',
		CHAT_EMAIL: 'CRM_AI_SETTINGS_SLIDER_STATUS_CHAT_EMAIL'
	});
	function getScenarioStatus(scenario) {
		if (scenario.availability?.ready !== true) {
			return {
				isWorking: false,
				messageId: STATUS_MESSAGE_IDS.OFF
			};
		}
		const running = (scenario.channels ?? []).filter(channel => (channel.targetEnabled ?? channel.enabled) === true && !channel.isBlocked).map(channel => channel.code);
		const runningCodes = STATUS_CHANNEL_CODES.filter(code => running.includes(code));
		if (runningCodes.length === 0) {
			return {
				isWorking: false,
				messageId: STATUS_MESSAGE_IDS.OFF
			};
		}
		if (runningCodes.length === STATUS_CHANNEL_CODES.length) {
			return {
				isWorking: true,
				messageId: STATUS_MESSAGE_IDS.ALL
			};
		}
		return {
			isWorking: true,
			messageId: STATUS_MESSAGE_IDS[runningCodes.join('_').toUpperCase()]
		};
	}
	function splitPhraseByPlaceholder(phrase, placeholder) {
		const text = main_core.Type.isString(phrase) ? phrase : '';
		const index = main_core.Type.isStringFilled(placeholder) ? text.indexOf(placeholder) : -1;
		if (index === -1) {
			return {
				before: text,
				after: '',
				found: false
			};
		}
		return {
			before: text.slice(0, index),
			after: text.slice(index + placeholder.length),
			found: true
		};
	}
	function normalizeSavePayload(revision, scenarios) {
		// Full snapshot: persist the override for ALL displayed channels (not only changed ones)
		// to avoid the "shown != saved != executed" drift and the legacy fallback on the backend.
		return {
			revision,
			scenarioUpdates: scenarios.map(scenario => ({
				code: scenario.code,
				channels: scenario.channels.map(channel => {
					if (typeof channel.targetEnabled !== 'boolean') {
						throw new Error('invalid_channel_state');
					}
					const mode = resolveSaveMode(channel);
					if (typeof mode !== 'string' || mode === '') {
						throw new Error('invalid_channel_mode');
					}
					return {
						code: channel.code,
						enabled: channel.isBlocked ? false : channel.targetEnabled,
						mode
					};
				})
			})).filter(update => update.channels.length > 0)
		};
	}
	function resolveSaveMode(channel) {
		if (channel.targetEnabled === false && channel.targetMode === DISABLED_MODE_CODE) {
			return resolveTargetMode({
				...channel,
				targetMode: channel.mode
			});
		}
		return channel.targetMode;
	}
	function resolveTargetMode(channel) {
		const availableModes = channel.availableModes ?? [];
		const targetMode = channel.targetMode ?? channel.mode ?? '';
		if (availableModes.includes(targetMode)) {
			return targetMode;
		}
		if (availableModes.includes(channel.mode)) {
			return channel.mode;
		}
		return availableModes[0] ?? '';
	}
	function findSelectedOption(channel, options) {
		if ((channel.targetEnabled ?? channel.enabled) === false) {
			return options[0];
		}
		const targetMode = resolveTargetMode(channel);
		return options.find(option => option.enabled && option.mode === targetMode) ?? options[0];
	}
	const MODE_MESSAGE_IDS = {
		call: {
			firstIncoming: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_FIRST_INCOMING',
			allIncoming: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_ALL_INCOMING',
			outgoing: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_OUTGOING',
			both: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_BOTH'
		},
		chat: {
			firstChat: 'CRM_AI_AUTOMATION_SLIDER_CHAT_MODE_FIRST_CHAT',
			all: 'CRM_AI_AUTOMATION_SLIDER_CHAT_MODE_ALL'
		},
		email: {
			firstIncoming: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_FIRST_INCOMING',
			allIncoming: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_ALL_INCOMING',
			allOutgoing: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_ALL_OUTGOING',
			all: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_ALL'
		}
	};
	function getModeTitle(channelCode, mode, getMessage) {
		const messageId = MODE_MESSAGE_IDS[channelCode]?.[mode];
		return messageId ? getMessage(messageId) ?? mode : mode;
	}

	// @vue/component
	const SavePanel = {
		name: 'SavePanel',
		emits: ['save', 'cancel'],
		props: {
			saving: {
				type: Boolean,
				default: false
			},
			saveDisabled: {
				type: Boolean,
				default: false
			}
		},
		// language=Vue
		template: `
		<div class="crm-ai-settings-slider__save-panel">
			<button
				type="button"
				:class="[
					'ui-btn ui-btn-md ui-btn-no-caps --air --style-filled',
					{ 'ui-btn-wait': saving },
				]"
				:disabled="saveDisabled"
				@click="$emit('save')"
			>
				<span class="ui-btn-text">
					{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_SAVE_BUTTON') }}
				</span>
			</button>
			<button
				type="button"
				class="ui-btn ui-btn-md ui-btn-no-caps --air --style-plain"
				:disabled="saving"
				@click="$emit('cancel')"
			>
				<span class="ui-btn-text">
					{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_CANCEL_BUTTON') }}
				</span>
			</button>
		</div>
	`
	};

	const MODE_SECTION_CODE = 'modes';
	let fieldCounter = 0;

	/*
		The field is a button that opens the mode menu; the DS input under it is a picture of the field. The button takes
		the pointer, the focus and the keys: a click on any part of the field (its label included) opens the menu once,
		and the input is neither a second Tab stop nor a second node for AT.
	*/
	// @vue/component
	const ChannelModeSelect = {
		name: 'ChannelModeSelect',
		components: {
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu,
			TextXs: ui_system_typography_vue.TextXs
		},
		emits: ['change'],
		props: {
			channel: {
				type: Object,
				required: true
			},
			scenarioCode: {
				type: String,
				default: ''
			},
			// The row is not ready: the field shows the selection but does not change it.
			locked: {
				type: Boolean,
				default: false
			},
			// The id of the text that tells why the field is locked.
			describedBy: {
				type: String,
				default: ''
			}
		},
		data() {
			fieldCounter += 1;
			return {
				isMenuShown: false,
				fieldId: `crm-ai-settings-slider-channel-${fieldCounter}`
			};
		},
		computed: {
			isUnavailable() {
				return this.locked || this.channel.isBlocked === true;
			},
			fieldSize() {
				return ui_system_input_vue.InputSize.Md;
			},
			fieldDesign() {
				return this.isUnavailable ? ui_system_input_vue.InputDesign.Disabled : ui_system_input_vue.InputDesign.Grey;
			},
			// A call field the transcription locks in a ready row: nothing else on the screen tells why (§ 3.5).
			hasCaption() {
				return this.channel.isBlocked === true && !this.locked;
			},
			captionId() {
				return `crm-ai-settings-slider-caption-${this.scenarioCode}-${this.channel.code}`;
			},
			descriptionId() {
				if (this.hasCaption) {
					return this.captionId;
				}
				return this.describedBy || null;
			},
			labelId() {
				return `${this.fieldId}-label`;
			},
			valueId() {
				return `${this.fieldId}-value`;
			},
			options() {
				return buildChannelModeOptions(this.channel, this.getMessage.bind(this));
			},
			selectedOption() {
				return getSelectedChannelModeOption(this.channel, this.getMessage.bind(this));
			},
			menuOptions() {
				return {
					// The menu gives the focus back to its trigger, so the trigger is the button, not the input.
					bindElement: this.$el,
					sections: [{
						code: MODE_SECTION_CODE
					}],
					items: this.options.map(option => ({
						id: option.code,
						title: option.title,
						sectionCode: option.code === DISABLED_MODE_CODE ? undefined : MODE_SECTION_CODE,
						isSelected: option.code === this.selectedOption.code,
						onClick: () => this.selectOption(option)
					})),
					closeOnItemClick: true
				};
			}
		},
		mounted() {
			// BInput has no props for these: the button is named by the label and the value of the input, and the input
			// leaves the tab order to the button. Both nodes stay for the life of the field.
			const field = this.$refs.field.$el;
			field.querySelector('.ui-system-input-label')?.setAttribute('id', this.labelId);
			const input = field.querySelector('.ui-system-input-value');
			input?.setAttribute('id', this.valueId);
			input?.setAttribute('tabindex', '-1');
		},
		methods: {
			getMessage(messageKey, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(messageKey, replacements);
			},
			toggleMenu() {
				if (this.isUnavailable) {
					return;
				}
				this.isMenuShown = !this.isMenuShown;
			},
			handleKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}

				// Space would scroll the content under the field.
				event.preventDefault();
				if (!this.isUnavailable) {
					this.isMenuShown = true;
				}
			},
			selectOption(option) {
				this.$emit('change', {
					channelCode: this.channel.code,
					option
				});
			},
			closeMenu() {
				this.isMenuShown = false;
			}
		},
		/*
			aria-expanded is "false" for good: the DS menu sets "true" on its trigger while it is open and puts the value
			it found back when it is destroyed, after the closing animation. A bound value would be "true" by then.
		*/
		// language=Vue
		template: `
		<div
			class="crm-ai-settings-slider__channel"
			role="button"
			:tabindex="isUnavailable ? -1 : 0"
			aria-haspopup="menu"
			aria-expanded="false"
			:aria-disabled="isUnavailable ? 'true' : null"
			:aria-labelledby="labelId + ' ' + valueId"
			:aria-describedby="descriptionId"
			@click="toggleMenu"
			@keydown="handleKeydown"
		>
			<BInput
				ref="field"
				:model-value="selectedOption.title"
				:label="channel.title"
				:size="fieldSize"
				:design="fieldDesign"
				:active="isMenuShown"
				aria-hidden="true"
				dropdown
				clickable
			/>
			<TextXs
				v-if="hasCaption"
				:id="captionId"
				tag="div"
				class="crm-ai-settings-slider__channel-caption"
			>{{ getMessage('CRM_AI_AUTOMATION_SLIDER_REASON_TRANSCRIPTION_DISABLED_MSGVER_1') }}</TextXs>
			<BMenu
				v-if="isMenuShown"
				:options="menuOptions"
				@close="closeMenu"
			/>
		</div>
	`
	};

	/*
		The markup of the DS label (ui.system.label Label.render()) with the BitrixGPT glyph in front of the value of a
		working status: UiLabel has no "icon + text" mode, its --icon-mode hides the value.
	*/
	// @vue/component
	const ScenarioStatus = {
		name: 'ScenarioStatus',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			isWorking: {
				type: Boolean,
				required: true
			},
			text: {
				type: String,
				required: true
			}
		},
		computed: {
			labelClassName() {
				return ['ui-system-label', `--size-${ui_system_label.LabelSize.MD}`, `--style-${this.isWorking ? ui_system_label.LabelStyle.TINTED_BITRIX_GPT : ui_system_label.LabelStyle.TINTED_NO_ACCENT}`, 'crm-ai-settings-slider__status'];
			},
			glyphName() {
				return ui_iconSet_api_vue.Outline.BITRIX_GPT;
			}
		},
		// language=Vue
		template: `
		<div :class="labelClassName" :title="text">
			<div class="ui-system-label__inner">
				<BIcon
					v-if="isWorking"
					:name="glyphName"
					class="crm-ai-settings-slider__status-icon"
					aria-hidden="true"
				/>
				<div class="ui-system-label__value">{{ text }}</div>
			</div>
		</div>
	`
	};

	/*
		The yellow block of the slider: the subscription banner above the rows and the reason of a row above its fields.
		It has the look of the warning tone of the hub banner (crm.settings-hub CrmHubBanner), which has no place for a
		button, so the block is our own on the same tokens.
	*/
	// @vue/component
	const WarningBanner = {
		name: 'WarningBanner',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextSm: ui_system_typography_vue.TextSm
		},
		emits: ['action'],
		props: {
			text: {
				type: String,
				required: true
			},
			textId: {
				type: String,
				required: true
			},
			actionText: {
				type: String,
				default: ''
			},
			primary: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			iconName() {
				return ui_iconSet_api_vue.Outline.ALERT_ACCENT;
			},
			actionClassName() {
				return ['ui-btn ui-btn-md ui-btn-no-caps --air', this.primary ? '--style-filled-bitrix-gpt' : '--style-outline', 'crm-ai-settings-slider__warning-action'];
			}
		},
		// language=Vue
		template: `
		<div class="crm-ai-settings-slider__warning">
			<BIcon :name="iconName" class="crm-ai-settings-slider__warning-icon" aria-hidden="true"/>
			<TextSm :id="textId" tag="div" class="crm-ai-settings-slider__warning-text">{{ text }}</TextSm>
			<button
				v-if="actionText"
				type="button"
				:class="actionClassName"
				@click="$emit('action', $event)"
			>
				<span class="ui-btn-text">{{ actionText }}</span>
			</button>
		</div>
	`
	};

	const SCENARIO_ICONS = Object.freeze({
		transcription: ui_iconSet_api_vue.Outline.VOICE_TO_MESSAGE,
		summarize: ui_iconSet_api_vue.Outline.LIST_AI_2,
		fillFields: ui_iconSet_api_vue.Outline.FORM,
		analyzeCommunication: ui_iconSet_api_vue.Outline.LIST_TASKS_ADD,
		callAssessment: ui_iconSet_api_vue.Outline.SPEED_METER
	});

	// The text of the subscription banner above the rows: the locked fields of a row that waits for it refer to it.
	const SUBSCRIPTION_REASON_TEXT_ID = 'crm-ai-settings-slider-subscription-reason';

	// @vue/component
	const ScenarioRow = {
		name: 'ScenarioRow',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			ChannelModeSelect,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			ScenarioStatus,
			TextSm: ui_system_typography_vue.TextSm,
			WarningBanner
		},
		emits: ['select-channel-mode'],
		props: {
			scenario: {
				type: Object,
				required: true
			},
			status: {
				type: Object,
				required: true
			},
			subscriptionBannerShown: {
				type: Boolean,
				default: true
			},
			rowState: {
				type: Object,
				required: true
			}
		},
		computed: {
			iconName() {
				// Own keys only: a code like "constructor" must not pick up a member of Object.prototype.
				return Object.prototype.hasOwnProperty.call(SCENARIO_ICONS, this.scenario.code) ? SCENARIO_ICONS[this.scenario.code] : ui_iconSet_api_vue.Outline.BITRIX_GPT;
			},
			statusText() {
				return this.getMessage(this.status.messageId);
			},
			notice() {
				return this.rowState.notice;
			},
			noticeText() {
				return this.notice ? getAvailabilityReasonText(this.notice.reasonCode, this.getMessage.bind(this)) : '';
			},
			// A reason without a phrase gets no block: an empty one would tell nothing.
			hasWarning() {
				return this.noticeText !== '';
			},
			// By the scenario code: rows with the same reason are on the screen together.
			noticeTextId() {
				return `crm-ai-settings-slider-reason-${this.scenario.code}`;
			},
			noticeActionText() {
				const actionType = this.notice?.action?.type;
				if (actionType !== 'sidePanel' && actionType !== 'accessDenied') {
					return '';
				}
				return this.getMessage(this.notice.reasonCode === 'global_disabled' ? 'CRM_AI_AUTOMATION_SLIDER_ENABLE_BUTTON' : 'CRM_AI_AUTOMATION_SLIDER_CONFIGURE_BUTTON');
			},
			hasFields() {
				return this.rowState.fields !== ROW_FIELDS.HIDDEN;
			},
			isLocked() {
				return this.rowState.fields === ROW_FIELDS.LOCKED;
			},
			// The text that tells why the fields are locked: the block of the row or the subscription banner.
			lockReasonId() {
				if (!this.isLocked) {
					return '';
				}
				if (this.hasWarning) {
					return this.noticeTextId;
				}
				return this.subscriptionBannerShown && this.scenario.availability?.reasonCode === SUBSCRIPTION_REQUIRED_REASON_CODE ? SUBSCRIPTION_REASON_TEXT_ID : '';
			}
		},
		methods: {
			getMessage(messageKey, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(messageKey, replacements);
			},
			selectChannelMode(payload) {
				this.$emit('select-channel-mode', {
					scenarioCode: this.scenario.code,
					channelCode: payload.channelCode,
					option: payload.option
				});
			},
			handleNoticeAction(event) {
				const action = this.notice.action;
				if (action.type === 'sidePanel') {
					getTopBX()?.SidePanel?.Instance?.open(action.url);
				} else if (action.type === 'accessDenied') {
					// currentTarget is the button only while the click is handled.
					crm_noticePopup.NoticePopup.showAccessDenied(event.currentTarget);
				}
			}
		},
		// language=Vue
		template: `
		<div class="crm-ai-settings-slider__row">
			<BIcon :name="iconName" class="crm-ai-settings-slider__row-icon" aria-hidden="true"/>
			<HeadlineSm accent tag="h4" class="crm-ai-settings-slider__row-title">{{ scenario.title }}</HeadlineSm>
			<div class="crm-ai-settings-slider__row-status">
				<ScenarioStatus :is-working="status.isWorking" :text="statusText"/>
			</div>
			<TextSm
				v-if="scenario.description"
				tag="div"
				class="crm-ai-settings-slider__row-description"
			>{{ scenario.description }}</TextSm>
			<WarningBanner
				v-if="hasWarning"
				:text="noticeText"
				:text-id="noticeTextId"
				:action-text="noticeActionText"
				class="crm-ai-settings-slider__row-warning"
				@action="handleNoticeAction"
			/>
			<div
				v-if="hasFields"
				class="crm-ai-settings-slider__row-fields"
			>
				<ChannelModeSelect
					v-for="channel in scenario.channels"
					:key="scenario.code + ':' + channel.code"
					:channel="channel"
					:scenario-code="scenario.code"
					:locked="isLocked"
					:described-by="lockReasonId"
					@change="selectChannelMode"
				/>
			</div>
		</div>
	`
	};

	const SCENARIOS_HELP_ARTICLE_CODE = '18799442';
	const COPILOT_NAME_PLACEHOLDER = '#COPILOT_NAME#';

	// @vue/component
	const Main = {
		name: 'Main',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineLg: ui_system_typography_vue.HeadlineLg,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			SavePanel,
			ScenarioRow,
			TextSm: ui_system_typography_vue.TextSm,
			WarningBanner
		},
		computed: {
			...ui_vue3_vuex.mapGetters(['slider', 'scenariosWithChannelState', 'scenarioStatuses', 'scenarioRowStates', 'subscriptionBanner', 'isLoading', 'isSaving', 'isDirty', 'isSaveDisabled', 'errorCode', 'isLoadError']),
			sliderTitle() {
				return this.getMessage('CRM_AI_SETTINGS_SLIDER_HEADER', crm_ai_nameService.NameService.copilotNameReplacement());
			},
			sliderTitleParts() {
				return splitPhraseByPlaceholder(this.getMessage('CRM_AI_SETTINGS_SLIDER_HEADER'), COPILOT_NAME_PLACEHOLDER);
			},
			copilotName() {
				return crm_ai_nameService.NameService.copilotName();
			},
			categoryIconName() {
				return ui_iconSet_api_vue.Outline.FILTER_FUNNEL;
			},
			cardIconName() {
				return ui_iconSet_api_vue.Outline.BITRIX_GPT;
			},
			subscriptionBannerText() {
				return this.getMessage('CRM_AI_SETTINGS_SLIDER_SUBSCRIPTION_BANNER', crm_ai_nameService.NameService.copilotNameReplacement());
			},
			subscriptionReasonTextId() {
				return SUBSCRIPTION_REASON_TEXT_ID;
			},
			// Without infoHelper there is nothing to open: the banner goes without its button.
			subscriptionActionText() {
				return this.subscriptionBanner?.action ? this.getMessage('CRM_AI_AUTOMATION_SLIDER_PICK_PACKAGE_BUTTON') : '';
			},
			loadAlertDesign() {
				return ui_system_alert.AlertDesign.tintedAlert;
			},
			currentLanguageLabel() {
				const {
					languageTitle,
					languageId
				} = this.slider.header;
				return languageTitle || (languageId ? languageId.toUpperCase() : '');
			},
			categoryName() {
				return this.slider.scope?.categoryName ?? '';
			},
			languageButtonText() {
				if (this.currentLanguageLabel) {
					return this.getMessage('CRM_AI_SETTINGS_SLIDER_LANGUAGE_BUTTON_SELECTED', {
						'#LANGUAGE#': this.currentLanguageLabel
					});
				}
				return this.getMessage('CRM_AI_SETTINGS_SLIDER_LANGUAGE_BUTTON');
			}
		},
		methods: {
			...ui_vue3_vuex.mapActions(['loadSlider', 'saveSlider', 'openLanguageSelector', 'setScenarioChannelSelection', 'cancelChanges']),
			getMessage(messageKey, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(messageKey, replacements);
			},
			openSubscriptionPlans() {
				getTopBX()?.UI?.InfoHelper?.show(this.subscriptionBanner.action.code);
			},
			openHelp() {
				getTopBX()?.Helper?.show(`redirect=detail&code=${SCENARIOS_HELP_ARTICLE_CODE}`);
			},
			getErrorMessage(errorCode) {
				const fallbackMessageId = this.isLoadError ? 'CRM_AI_SETTINGS_SLIDER_LOAD_ERROR' : 'CRM_AI_SETTINGS_SLIDER_GENERIC_ERROR';
				return getAvailabilityReasonText(errorCode, this.getMessage.bind(this)) || this.getMessage(fallbackMessageId);
			}
		},
		mounted() {
			this.loadSlider();
		},
		// language=Vue
		template: `
		<div
			class="crm-ai-settings-slider ui-sidepanel-layout-content-inner --ui-context-content-light"
			:class="{ '--panel-shown': isDirty }"
		>
			<div v-if="isLoading" class="crm-ai-settings-slider__loader">
				<div class="crm-ai-settings-slider__loader-bar"></div>
			</div>
			<header class="crm-ai-settings-slider__header">
				<div class="crm-ai-settings-slider__heading">
					<div class="crm-ai-settings-slider__title-row">
						<HeadlineLg tag="h2" class="crm-ai-settings-slider__title">
							<template v-if="sliderTitleParts.found">{{ sliderTitleParts.before }}<span
								class="crm-ai-settings-slider__title-name"
							>{{ copilotName }}</span>{{ sliderTitleParts.after }}</template>
							<template v-else>{{ sliderTitle }}</template>
						</HeadlineLg>
						<div v-if="categoryName" class="crm-ai-settings-slider__category" :title="categoryName">
							<BIcon
								:name="categoryIconName"
								class="crm-ai-settings-slider__category-icon"
								aria-hidden="true"
							/>
							<TextSm wrap="truncate" class="crm-ai-settings-slider__category-name">
								{{ categoryName }}
							</TextSm>
						</div>
					</div>
				</div>
				<div class="crm-ai-settings-slider__header-actions">
					<button
						type="button"
						class="ui-btn ui-btn-sm ui-btn-no-caps --air --style-outline crm-ai-settings-slider__help"
						@click="openHelp"
					>
						<span class="ui-btn-text">{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_SCENARIOS_HELP') }}</span>
					</button>
				</div>
			</header>
			<Alert
				v-if="errorCode && errorCode !== 'slider_state_conflict'"
				:design="loadAlertDesign"
				class="crm-ai-settings-slider__load-alert"
			>
				{{ getErrorMessage(errorCode) }}
			</Alert>
			<section class="crm-ai-settings-slider__scenarios">
				<div class="crm-ai-settings-slider__card">
					<div class="crm-ai-settings-slider__card-head">
						<BIcon :name="cardIconName" class="crm-ai-settings-slider__card-icon" aria-hidden="true"/>
						<HeadlineSm tag="h3" class="crm-ai-settings-slider__card-title">
							{{ $Bitrix.Loc.getMessage('CRM_AI_AUTOMATION_SLIDER_SCENARIOS_TITLE') }}
						</HeadlineSm>
						<button
							v-if="slider.header.isLanguageSelectorAvailable"
							type="button"
							class="ui-btn ui-btn-sm ui-btn-no-caps --air --style-outline ui-btn-dropdown crm-ai-settings-slider__language"
							@click="openLanguageSelector"
						>
							<span class="ui-btn-text">{{ languageButtonText }}</span>
						</button>
					</div>
					<div class="crm-ai-settings-slider__card-body">
						<TextSm tag="div" class="crm-ai-settings-slider__card-intro">
							{{ $Bitrix.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_SUBTITLE') }}
						</TextSm>
						<WarningBanner
							v-if="subscriptionBanner"
							:text="subscriptionBannerText"
							:text-id="subscriptionReasonTextId"
							:action-text="subscriptionActionText"
							primary
							class="crm-ai-settings-slider__subscription-banner"
							@action="openSubscriptionPlans"
						/>
						<div
							v-if="scenariosWithChannelState.length > 0"
							class="crm-ai-settings-slider__rows"
						>
							<ScenarioRow
								v-for="scenario in scenariosWithChannelState"
								:key="scenario.code"
								:scenario="scenario"
								:status="scenarioStatuses[scenario.code]"
								:row-state="scenarioRowStates[scenario.code]"
								:subscription-banner-shown="Boolean(subscriptionBanner)"
								@select-channel-mode="setScenarioChannelSelection"
							/>
						</div>
					</div>
				</div>
			</section>
			<SavePanel
				v-if="isDirty"
				:saving="isSaving"
				:save-disabled="isSaveDisabled"
				@save="saveSlider"
				@cancel="cancelChanges"
			/>
		</div>
	`
	};

	class AutomationSliderService {
		constructor(entityTypeId, categoryId) {
			this.entityTypeId = entityTypeId;
			this.categoryId = categoryId;
		}
		getSlider() {
			return main_core.ajax.runAction('crm.settings.ai.getAutomationSlider', {
				json: {
					entityTypeId: this.entityTypeId,
					categoryId: this.categoryId
				}
			});
		}
		saveSlider(revision, scenarioUpdates) {
			return main_core.ajax.runAction('crm.settings.ai.saveAutomationSlider', {
				json: {
					entityTypeId: this.entityTypeId,
					categoryId: this.categoryId,
					revision,
					scenarioUpdates
				}
			});
		}
	}

	const POPUP_WIDTH = 300;
	async function openLanguageSelector({
		entityTypeId,
		categoryId,
		currentLanguageId,
		onSelect,
		targetNode = null
	}) {
		const {
			Dialog
		} = await main_core.Runtime.loadExtension('ui.entity-selector');
		const dialog = new Dialog({
			targetNode,
			multiple: false,
			showAvatars: false,
			dropdownMode: true,
			compactView: true,
			enableSearch: true,
			context: `COPILOT-LANGUAGE-SELECTOR-${entityTypeId}-${categoryId}`,
			width: POPUP_WIDTH,
			tagSelectorOptions: {
				textBoxWidth: '100%'
			},
			preselectedItems: currentLanguageId ? [['copilot_language', currentLanguageId]] : [],
			entities: [{
				id: 'copilot_language',
				options: {
					entityTypeId,
					categoryId
				}
			}],
			events: {
				'Item:onSelect': event => {
					const item = event.getData().item;
					onSelect(String(item.id).toLowerCase(), item.getTitle());
				},
				'onHide': () => {
					dialog.destroy();
				}
			}
		});
		dialog.show();
	}

	const BUSY_RETRY_DELAY_MS = 1000;
	const getErrorCode = error => error?.errors?.[0]?.code ?? 'save_failed';
	const getErrorMessage = errorCode => {
		return getAvailabilityReasonText(errorCode) || main_core.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_GENERIC_ERROR');
	};
	const delay = ms => new Promise(resolve => {
		setTimeout(resolve, ms);
	});
	async function saveWithBusyRetry(service, payload) {
		try {
			return await service.saveSlider(payload.revision, payload.scenarioUpdates);
		} catch (error) {
			if (getErrorCode(error) !== 'slider_busy') {
				throw error;
			}
			await delay(BUSY_RETRY_DELAY_MS);
			return service.saveSlider(payload.revision, payload.scenarioUpdates);
		}
	}
	var actions = {
		async loadSlider({
			commit,
			state
		}) {
			commit('startLoading');
			try {
				const response = await state.service.getSlider();
				const slider = response?.data?.slider;
				if (slider) {
					commit('setSlider', slider);
				} else {
					commit('setLoadErrorCode', 'invalid_response');
				}
			} catch (error) {
				commit('setLoadErrorCode', getErrorCode(error));
			} finally {
				commit('stopLoading');
			}
		},
		async saveSlider({
			commit,
			state,
			getters,
			dispatch
		}) {
			if (isLanguageOnlyMode(state.slider.header) || getters.isSaveDisabled) {
				return;
			}
			commit('startSaving');
			try {
				const payload = normalizeSavePayload(state.slider.revision, state.slider.scenarios);
				const response = await saveWithBusyRetry(state.service, payload);
				const slider = response?.data?.slider;
				if (slider) {
					commit('setSlider', slider);
				} else {
					commit('setErrorCode', 'invalid_response');
					ui_notification.UI.Notification.Center.notify({
						content: getErrorMessage('invalid_response')
					});
				}
			} catch (error) {
				const errorCode = getErrorCode(error);
				if (errorCode === 'slider_state_conflict') {
					const pendingSelections = collectChangedChannelSelections(state.slider.scenarios);
					await dispatch('loadSlider');
					if (isLanguageOnlyMode(state.slider.header)) {
						return;
					}
					commit('reapplyChannelSelections', pendingSelections);
					ui_notification.UI.Notification.Center.notify({
						content: main_core.Loc.getMessage('CRM_AI_SETTINGS_SLIDER_CONFLICT_REAPPLIED')
					});
				} else {
					commit('setErrorCode', errorCode);
					ui_notification.UI.Notification.Center.notify({
						content: getErrorMessage(errorCode)
					});
				}
			} finally {
				commit('stopSaving');
			}
		},
		setScenarioChannelSelection({
			commit
		}, payload) {
			commit('setScenarioChannelSelection', payload);
		},
		cancelChanges({
			commit,
			getters
		}) {
			// The pending save response would bring the cancelled changes back as saved.
			if (getters.isSaving) {
				return;
			}
			commit('resetChannelSelections');
			if (getters.errorCode) {
				if (getters.loadErrorCode) {
					commit('setLoadErrorCode', getters.loadErrorCode);
				} else {
					commit('setErrorCode', null);
				}
			}
		},
		openLanguageSelector({
			state,
			commit
		}, event) {
			openLanguageSelector({
				entityTypeId: state.entityTypeId,
				categoryId: state.categoryId,
				currentLanguageId: state.slider.header.languageId,
				targetNode: event?.currentTarget ?? null,
				onSelect: (languageId, languageTitle) => {
					commit('setLanguage', {
						languageId,
						languageTitle
					});
					let optionName = `ai_config_${state.entityTypeId}`;
					if (Number.isInteger(state.categoryId)) {
						optionName += `_${state.categoryId}`;
					}
					main_core.userOptions.save('crm', optionName, 'languageId', languageId);
				}
			});
		}
	};

	var getters = {
		slider: state => state.slider,
		isLanguageOnlyMode: state => isLanguageOnlyMode(state.slider.header),
		scenarios: state => state.slider.scenarios,
		scenariosWithChannelState: state => {
			const scenarios = state.slider.scenarios ?? [];
			const transcription = scenarios.find(scenario => scenario.code === TRANSCRIPTION_SCENARIO_CODE);
			const transcriptionCall = (transcription?.channels ?? []).find(channel => channel.code === CALL_CHANNEL_CODE);
			const transcriptionReady = transcription?.availability?.ready === true;
			const transcriptionCallEnabled = transcriptionCall ? transcriptionCall.targetEnabled ?? transcriptionCall.enabled : false;
			const isTranscriptionAvailableAndEnabled = transcriptionReady && transcriptionCallEnabled;
			return scenarios.map(scenario => ({
				...scenario,
				channels: (scenario.channels ?? []).map(channel => {
					if (!isTranscriptionAvailableAndEnabled && isTranscriptionDependentCallChannel(scenario.code, channel.code)) {
						return {
							...channel,
							isBlocked: true,
							blockedReason: 'transcription_disabled'
						};
					}
					return {
						...channel,
						isBlocked: false,
						blockedReason: null
					};
				})
			}));
		},
		scenarioStatuses: (state, getters) => Object.fromEntries(getters.scenariosWithChannelState.map(scenario => [scenario.code, getScenarioStatus(scenario)])),
		scenarioRowStates: state => Object.fromEntries((state.slider.scenarios ?? []).map(scenario => [scenario.code, getScenarioRowState(scenario, isLanguageOnlyMode(state.slider.header))])),
		subscriptionBanner: state => getSubscriptionBanner(state.slider.scenarios, isLanguageOnlyMode(state.slider.header)),
		isLoading: state => state.isLoading,
		isSaving: state => state.isSaving,
		errorCode: state => state.errorCode,
		loadErrorCode: state => state.loadErrorCode,
		isLoadError: state => state.isLoadError,
		isDirty: state => !isLanguageOnlyMode(state.slider.header) && state.slider.scenarios.some(scenario => scenario.channels.some(channel => channel.isChanged)),
		isSaveDisabled: (state, getters) => getters.isLoading || getters.isSaving || !getters.isDirty
	};

	function updateScenarioChannel(state, scenarioCode, channelCode, updater) {
		state.slider.scenarios = state.slider.scenarios.map(scenario => {
			if (scenario.code !== scenarioCode) {
				return scenario;
			}
			return {
				...scenario,
				channels: scenario.channels.map(channel => {
					if (channel.code !== channelCode) {
						return channel;
					}
					const updated = updater(channel);
					return {
						...updated,
						isChanged: isChannelChanged(channel, updated)
					};
				})
			};
		});
	}
	function isChannelChanged(channel, updated) {
		if (updated.targetEnabled !== channel.enabled) {
			return true;
		}
		if (updated.targetEnabled === false) {
			return false;
		}
		return updated.targetMode !== channel.mode;
	}
	var mutations = {
		startLoading(state) {
			state.isLoading = true;
			state.errorCode = state.loadErrorCode ?? null;
			Object.assign(state, {
				isLoadError: Boolean(state.loadErrorCode)
			});
		},
		stopLoading(state) {
			state.isLoading = false;
		},
		startSaving(state) {
			state.isSaving = true;
			state.errorCode = state.loadErrorCode ?? null;
			Object.assign(state, {
				isLoadError: Boolean(state.loadErrorCode)
			});
		},
		stopSaving(state) {
			state.isSaving = false;
		},
		setSlider(state, slider) {
			state.slider = normalizeSlider(slider);
			state.errorCode = null;
			Object.assign(state, {
				loadErrorCode: null,
				isLoadError: false
			});
		},
		setErrorCode(state, errorCode) {
			state.errorCode = errorCode;
			Object.assign(state, {
				isLoadError: false
			});
		},
		setLoadErrorCode(state, errorCode) {
			Object.assign(state, {
				loadErrorCode: errorCode,
				errorCode,
				isLoadError: Boolean(errorCode)
			});
		},
		setLanguage(state, {
			languageId,
			languageTitle
		}) {
			state.slider.header.languageId = languageId;
			state.slider.header.languageTitle = languageTitle ?? '';
		},
		setScenarioChannelSelection(state, {
			scenarioCode,
			channelCode,
			option
		}) {
			updateScenarioChannel(state, scenarioCode, channelCode, channel => ({
				...channel,
				targetEnabled: option.enabled,
				targetMode: option.mode
			}));
		},
		resetChannelSelections(state) {
			state.slider.scenarios = state.slider.scenarios.map(scenario => ({
				...scenario,
				channels: scenario.channels.map(channel => ({
					...channel,
					targetEnabled: channel.enabled,
					targetMode: channel.mode,
					isChanged: false
				}))
			}));
		},
		reapplyChannelSelections(state, selections) {
			selections.forEach(({
				scenarioCode,
				channelCode,
				targetEnabled,
				targetMode
			}) => {
				updateScenarioChannel(state, scenarioCode, channelCode, channel => ({
					...channel,
					targetEnabled,
					targetMode
				}));
			});
		}
	};

	var store = ({
		entityTypeId,
		categoryId
	}) => ({
		state: {
			entityTypeId,
			categoryId,
			slider: createEmptySlider(),
			isLoading: true,
			isSaving: false,
			errorCode: null,
			loadErrorCode: null,
			isLoadError: false,
			service: new AutomationSliderService(entityTypeId, categoryId)
		},
		getters,
		mutations,
		actions
	});

	class SettingsSliderApplication {
		application = null;
		store = null;
		constructor(rootNode, options = {}) {
			this.rootNode = document.querySelector(`#${rootNode}`);
			this.options = options;
		}
		start() {
			this.store = ui_vue3_vuex.createStore(store(this.options));
			this.application = ui_vue3.BitrixVue.createApp({
				name: 'SettingsSlider',
				components: {
					Main
				},
				template: '<Main/>'
			});
			this.store.install(this.application);
			this.application.mount(this.rootNode);
		}
		stop() {
			this.application?.unmount();
			this.application = null;
			this.store = null;
		}
	}

	class SettingsSliderApp {
		constructor(entityTypeId, categoryId = null) {
			this.entityTypeId = entityTypeId;
			this.categoryId = categoryId;
			this.containerId = `crm-ai-settings-slider-${entityTypeId}-${categoryId ?? 'default'}`;
			this.sliderUrl = `crm:ai-settings-slider-${entityTypeId}-${categoryId ?? 'default'}`;
			this.boundHandleLoad = this.handleLoad.bind(this);
			this.boundHandleClose = this.handleClose.bind(this);
			this.application = null;
			this.slider = null;
		}
		open() {
			this.slider = new crm_ai_slider.Slider({
				content: () => `<div id="${this.containerId}"></div>`,
				sliderTitle: '',
				sliderContentClass: 'crm-ai-settings-slider-surface',
				extensions: ['crm.ai.settings-slider'],
				url: this.sliderUrl,
				width: 795
			});
			main_core.addCustomEvent('SidePanel.Slider:onLoad', this.boundHandleLoad);
			main_core.addCustomEvent('SidePanel.Slider:onClose', this.boundHandleClose);
			this.slider.open();
		}
		handleLoad(event) {
			if (event.getSlider().getUrl() !== this.sliderUrl) {
				return;
			}
			if (this.application) {
				return;
			}
			this.application = new SettingsSliderApplication(this.containerId, {
				entityTypeId: this.entityTypeId,
				categoryId: this.categoryId
			});
			this.application.start();
			main_core.removeCustomEvent('SidePanel.Slider:onLoad', this.boundHandleLoad);
		}
		handleClose(event) {
			if (event.getSlider().getUrl() !== this.sliderUrl) {
				return;
			}
			this.application?.stop?.();
			this.application = null;
			this.slider = null;
			main_core.removeCustomEvent('SidePanel.Slider:onLoad', this.boundHandleLoad);
			main_core.removeCustomEvent('SidePanel.Slider:onClose', this.boundHandleClose);
		}
	}

	exports.SettingsSliderApp = SettingsSliderApp;

})(this.BX.Crm.AI = this.BX.Crm.AI || {}, BX.Crm.AI, BX, BX.Vue3, BX.Vue3.Vuex, BX.Crm.AI, BX.UI.IconSet, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System.Typography.Vue, BX.Crm, BX.UI.System.Input.Vue, BX.UI.System.Menu, BX.UI.System.Label, BX.UI.Notification);
//# sourceMappingURL=settings-slider.bundle.js.map
