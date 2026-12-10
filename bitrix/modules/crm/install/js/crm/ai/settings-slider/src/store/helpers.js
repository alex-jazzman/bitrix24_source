import { NameService } from 'crm.ai.name-service';
import { Loc, Type } from 'main.core';

export const DISABLED_MODE_CODE = 'disabled';
export const CALL_CHANNEL_CODE = 'call';

export const TRANSCRIPTION_SCENARIO_CODE = 'transcription';
export const TRANSCRIPTION_DEPENDENT_SCENARIO_CODES = [
	'summarize',
	'fillFields',
	'analyzeCommunication',
	'callAssessment',
];

export function createEmptySlider(): Object
{
	return {
		revision: '',
		scope: {
			entityTypeId: 0,
			categoryId: null,
			categoryName: null,
		},
		header: {
			languageId: '',
			languageTitle: '',
			isLanguageSelectorAvailable: false,
			isScenarioSetupAvailable: true,
		},
		scenarios: [],
	};
}

export function normalizeSlider(slider): Object
{
	return {
		...slider,
		scenarios: (slider.scenarios ?? []).map((scenario) => ({
			...scenario,
			channels: (scenario.channels ?? []).map((channel) => ({
				...channel,
				targetEnabled: channel.enabled,
				targetMode: channel.mode,
				isChanged: false,
			})),
		})),
	};
}

export function buildChannelModeOptions(channel, getMessage = Loc.getMessage): Array
{
	return [
		{
			code: DISABLED_MODE_CODE,
			title: getMessage('CRM_AI_AUTOMATION_SLIDER_MODE_DISABLED') ?? DISABLED_MODE_CODE,
			enabled: false,
			mode: DISABLED_MODE_CODE,
		},
		...(channel.availableModes ?? []).map((mode) => ({
			code: mode,
			title: getModeTitle(channel.code, mode, getMessage),
			enabled: true,
			mode,
		})),
	];
}

export function getSelectedChannelModeOption(channel, getMessage = Loc.getMessage): Object
{
	return findSelectedOption(channel, buildChannelModeOptions(channel, getMessage));
}

export function isTranscriptionDependentCallChannel(scenarioCode, channelCode): boolean
{
	return channelCode === CALL_CHANNEL_CODE
		&& TRANSCRIPTION_DEPENDENT_SCENARIO_CODES.includes(scenarioCode)
	;
}

export function collectChangedChannelSelections(scenarios): Array
{
	return (scenarios ?? []).flatMap((scenario) => (scenario.channels ?? [])
		.filter((channel) => channel.isChanged)
		.map((channel) => ({
			scenarioCode: scenario.code,
			channelCode: channel.code,
			targetEnabled: channel.targetEnabled,
			targetMode: channel.targetMode,
		})));
}

const REASON_MESSAGE_IDS = {
	ai_not_available: 'CRM_AI_AUTOMATION_SLIDER_REASON_AI_NOT_AVAILABLE',
	global_disabled: 'CRM_AI_AUTOMATION_SLIDER_REASON_GLOBAL_DISABLED',
	engine_not_configured: 'CRM_AI_AUTOMATION_SLIDER_REASON_ENGINE_NOT_CONFIGURED',
	subscription_required: 'CRM_AI_AUTOMATION_SLIDER_REASON_SUBSCRIPTION_REQUIRED',
	invalid_scope: 'CRM_AI_AUTOMATION_SLIDER_REASON_INVALID_SCOPE',
	slider_busy: 'CRM_AI_SETTINGS_SLIDER_BUSY_ERROR',
};

export function getAvailabilityReasonText(reasonCode, getMessage = Loc.getMessage): string
{
	const messageId = REASON_MESSAGE_IDS[reasonCode];

	return messageId ? (getMessage(messageId, NameService.copilotNameReplacement()) ?? '') : '';
}

export const SUBSCRIPTION_REQUIRED_REASON_CODE = 'subscription_required';

// How a row shows its channel fields.
export const ROW_FIELDS = Object.freeze({
	EDITABLE: 'editable',
	LOCKED: 'locked',
	HIDDEN: 'hidden',
});

// With these reasons there is nothing to set up in the row until AI or the scenario itself is turned on.
const FIELDS_HIDDEN_REASON_CODES = new Set(['ai_not_available', 'global_disabled']);

// The address comes from the server and opens in the slider of the top window: only an http(s) page of the portal
// itself may go there. It is resolved against this origin the way the browser resolves it on open.
function isSafeSidePanelUrl(url): boolean
{
	if (!Type.isStringFilled(url))
	{
		return false;
	}

	try
	{
		const { protocol, origin } = new URL(url, window.location.origin);

		return ['http:', 'https:'].includes(protocol) && origin === window.location.origin;
	}
	catch (error)
	{
		return false;
	}
}

// A side panel to an address that fails the check gives the notice no button; the reason itself stays.
function getNoticeAction(action): Object
{
	if (action?.type === 'sidePanel' && !isSafeSidePanelUrl(action.url))
	{
		return { type: 'none' };
	}

	return action ?? { type: 'none' };
}

export function isLanguageOnlyMode(header): boolean
{
	return header?.isScenarioSetupAvailable === false;
}

export function getScenarioRowState(scenario, isLanguageOnly = false): {
	notice: { reasonCode: string, action: Object } | null,
	fields: string,
}
{
	if (isLanguageOnly)
	{
		return { notice: null, fields: ROW_FIELDS.LOCKED };
	}

	const availability = scenario?.availability;
	if (availability?.ready === true)
	{
		return { notice: null, fields: ROW_FIELDS.EDITABLE };
	}

	const reasonCode = availability?.reasonCode;
	// The subscription is a portal-wide gate: one banner above the rows tells it instead of a notice in each row.
	if (!Type.isStringFilled(reasonCode) || reasonCode === SUBSCRIPTION_REQUIRED_REASON_CODE)
	{
		return { notice: null, fields: ROW_FIELDS.LOCKED };
	}

	return {
		notice: { reasonCode, action: getNoticeAction(availability.action) },
		fields: FIELDS_HIDDEN_REASON_CODES.has(reasonCode) ? ROW_FIELDS.HIDDEN : ROW_FIELDS.LOCKED,
	};
}

export function getSubscriptionBanner(scenarios, isLanguageOnly = false): { action: Object | null } | null
{
	if (isLanguageOnly)
	{
		return null;
	}

	const waiting = (scenarios ?? []).filter(
		(scenario) => scenario.availability?.reasonCode === SUBSCRIPTION_REQUIRED_REASON_CODE,
	);
	if (waiting.length === 0)
	{
		return null;
	}

	// Only infoHelper opens the plans; any other action of these rows gives the banner no button.
	const action = waiting
		.map((scenario) => scenario.availability.action)
		.find((candidate) => candidate?.type === 'infoHelper' && Type.isStringFilled(candidate.code))
	;

	return { action: action ?? null };
}

// Channels the status names, in the order of its combined phrases.
const STATUS_CHANNEL_CODES = ['call', 'chat', 'email'];

// Combined statuses are ready-made phrases, not channel names joined in code: word order and case differ
// between languages. The key of a combination is its channel codes in STATUS_CHANNEL_CODES order.
export const STATUS_MESSAGE_IDS = Object.freeze({
	ALL: 'CRM_AI_SETTINGS_SLIDER_STATUS_ALL',
	OFF: 'CRM_AI_SETTINGS_SLIDER_STATUS_OFF',
	CALL: 'CRM_AI_SETTINGS_SLIDER_STATUS_CALL',
	CHAT: 'CRM_AI_SETTINGS_SLIDER_STATUS_CHAT',
	EMAIL: 'CRM_AI_SETTINGS_SLIDER_STATUS_EMAIL',
	CALL_CHAT: 'CRM_AI_SETTINGS_SLIDER_STATUS_CALL_CHAT',
	CALL_EMAIL: 'CRM_AI_SETTINGS_SLIDER_STATUS_CALL_EMAIL',
	CHAT_EMAIL: 'CRM_AI_SETTINGS_SLIDER_STATUS_CHAT_EMAIL',
});

export function getScenarioStatus(scenario): { isWorking: boolean, messageId: string }
{
	if (scenario.availability?.ready !== true)
	{
		return { isWorking: false, messageId: STATUS_MESSAGE_IDS.OFF };
	}

	const running = (scenario.channels ?? [])
		.filter((channel) => (channel.targetEnabled ?? channel.enabled) === true && !channel.isBlocked)
		.map((channel) => channel.code)
	;
	const runningCodes = STATUS_CHANNEL_CODES.filter((code) => running.includes(code));
	if (runningCodes.length === 0)
	{
		return { isWorking: false, messageId: STATUS_MESSAGE_IDS.OFF };
	}

	if (runningCodes.length === STATUS_CHANNEL_CODES.length)
	{
		return { isWorking: true, messageId: STATUS_MESSAGE_IDS.ALL };
	}

	return { isWorking: true, messageId: STATUS_MESSAGE_IDS[runningCodes.join('_').toUpperCase()] };
}

export function splitPhraseByPlaceholder(
	phrase: string,
	placeholder: string,
): { before: string, after: string, found: boolean }
{
	const text = Type.isString(phrase) ? phrase : '';
	const index = Type.isStringFilled(placeholder) ? text.indexOf(placeholder) : -1;
	if (index === -1)
	{
		return { before: text, after: '', found: false };
	}

	return {
		before: text.slice(0, index),
		after: text.slice(index + placeholder.length),
		found: true,
	};
}

export function normalizeSavePayload(revision, scenarios): Object
{
	// Full snapshot: persist the override for ALL displayed channels (not only changed ones)
	// to avoid the "shown != saved != executed" drift and the legacy fallback on the backend.
	return {
		revision,
		scenarioUpdates: scenarios
			.map((scenario) => ({
				code: scenario.code,
				channels: scenario.channels
					.map((channel) => {
						if (typeof channel.targetEnabled !== 'boolean')
						{
							throw new Error('invalid_channel_state');
						}

						const mode = resolveSaveMode(channel);
						if (typeof mode !== 'string' || mode === '')
						{
							throw new Error('invalid_channel_mode');
						}

						return {
							code: channel.code,
							enabled: channel.isBlocked ? false : channel.targetEnabled,
							mode,
						};
					}),
			}))
			.filter((update) => update.channels.length > 0),
	};
}

function resolveSaveMode(channel): string
{
	if (channel.targetEnabled === false && channel.targetMode === DISABLED_MODE_CODE)
	{
		return resolveTargetMode({
			...channel,
			targetMode: channel.mode,
		});
	}

	return channel.targetMode;
}

function resolveTargetMode(channel): string
{
	const availableModes = channel.availableModes ?? [];
	const targetMode = channel.targetMode ?? channel.mode ?? '';

	if (availableModes.includes(targetMode))
	{
		return targetMode;
	}

	if (availableModes.includes(channel.mode))
	{
		return channel.mode;
	}

	return availableModes[0] ?? '';
}

function findSelectedOption(channel, options): Object
{
	if ((channel.targetEnabled ?? channel.enabled) === false)
	{
		return options[0];
	}

	const targetMode = resolveTargetMode(channel);

	return options.find((option) => option.enabled && option.mode === targetMode) ?? options[0];
}

const MODE_MESSAGE_IDS = {
	call: {
		firstIncoming: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_FIRST_INCOMING',
		allIncoming: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_ALL_INCOMING',
		outgoing: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_OUTGOING',
		both: 'CRM_AI_AUTOMATION_SLIDER_CALL_MODE_BOTH',
	},
	chat: {
		firstChat: 'CRM_AI_AUTOMATION_SLIDER_CHAT_MODE_FIRST_CHAT',
		all: 'CRM_AI_AUTOMATION_SLIDER_CHAT_MODE_ALL',
	},
	email: {
		firstIncoming: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_FIRST_INCOMING',
		allIncoming: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_ALL_INCOMING',
		allOutgoing: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_ALL_OUTGOING',
		all: 'CRM_AI_AUTOMATION_SLIDER_EMAIL_MODE_ALL',
	},
};

function getModeTitle(channelCode, mode, getMessage): string
{
	const messageId = MODE_MESSAGE_IDS[channelCode]?.[mode];

	return messageId ? (getMessage(messageId) ?? mode) : mode;
}
