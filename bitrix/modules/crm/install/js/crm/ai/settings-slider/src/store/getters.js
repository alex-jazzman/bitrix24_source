import {
	CALL_CHANNEL_CODE,
	getScenarioRowState,
	getScenarioStatus,
	getSubscriptionBanner,
	isLanguageOnlyMode,
	isTranscriptionDependentCallChannel,
	TRANSCRIPTION_SCENARIO_CODE,
} from './helpers';

export default {
	slider: (state) => state.slider,
	isLanguageOnlyMode: (state) => isLanguageOnlyMode(state.slider.header),
	scenarios: (state) => state.slider.scenarios,
	scenariosWithChannelState: (state) => {
		const scenarios = state.slider.scenarios ?? [];
		const transcription = scenarios.find((scenario) => scenario.code === TRANSCRIPTION_SCENARIO_CODE);
		const transcriptionCall = (transcription?.channels ?? []).find((channel) => channel.code === CALL_CHANNEL_CODE);
		const transcriptionReady = transcription?.availability?.ready === true;
		const transcriptionCallEnabled = transcriptionCall
			? (transcriptionCall.targetEnabled ?? transcriptionCall.enabled)
			: false
		;
		const isTranscriptionAvailableAndEnabled = transcriptionReady && transcriptionCallEnabled;

		return scenarios.map((scenario) => ({
			...scenario,
			channels: (scenario.channels ?? []).map((channel) => {
				if (
					!isTranscriptionAvailableAndEnabled
					&& isTranscriptionDependentCallChannel(scenario.code, channel.code)
				)
				{
					return {
						...channel,
						isBlocked: true,
						blockedReason: 'transcription_disabled',
					};
				}

				return {
					...channel,
					isBlocked: false,
					blockedReason: null,
				};
			}),
		}));
	},
	scenarioStatuses: (state, getters) => Object.fromEntries(
		getters.scenariosWithChannelState.map((scenario) => [scenario.code, getScenarioStatus(scenario)]),
	),
	scenarioRowStates: (state) => Object.fromEntries(
		(state.slider.scenarios ?? []).map((scenario) => [
			scenario.code,
			getScenarioRowState(scenario, isLanguageOnlyMode(state.slider.header)),
		]),
	),
	subscriptionBanner: (state) => getSubscriptionBanner(
		state.slider.scenarios,
		isLanguageOnlyMode(state.slider.header),
	),
	isLoading: (state) => state.isLoading,
	isSaving: (state) => state.isSaving,
	errorCode: (state) => state.errorCode,
	loadErrorCode: (state) => state.loadErrorCode,
	isLoadError: (state) => state.isLoadError,
	isDirty: (state) => !isLanguageOnlyMode(state.slider.header) && state.slider.scenarios.some(
		(scenario) => scenario.channels.some((channel) => channel.isChanged),
	),
	isSaveDisabled: (state, getters) => getters.isLoading || getters.isSaving || !getters.isDirty,
};
