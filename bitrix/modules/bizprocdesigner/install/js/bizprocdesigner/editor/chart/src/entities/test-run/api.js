import { Type } from 'main.core';
import { post } from '../../shared/api';
import {
	type ActiveRun,
	type LastRun,
	type ProductionValuesRequest,
	type ProductionValuesResponse,
	type RunForm,
	type SavedRun,
	type StartedRun,
	type StartTestRunPayload,
} from './types';
import {
	type ActivityRef,
	type NodeSettingsRequest,
	type NodeSettingsResponse,
	type SaveNodeSettingsRequest,
} from './node-settings-types.ts';

/** Refusals of `TestRun\ErrorCode` the designer tells apart; every other one is told by a toast. */
export const TestRunErrorCode = Object.freeze({
	accessDenied: 'ACCESS_DENIED',
	activeRunExists: 'ACTIVE_RUN_EXISTS',
	draftChanged: 'DRAFT_CHANGED',
	invalidValues: 'INVALID_VALUES',
	triggerNotSupported: 'TRIGGER_NOT_SUPPORTED',
	startFailed: 'START_FAILED',
	documentCreateFailed: 'DOCUMENT_CREATE_FAILED',
	documentNotFound: 'DOCUMENT_NOT_FOUND',
	documentSourceUnavailable: 'DOCUMENT_SOURCE_UNAVAILABLE',
	noSavedRun: 'NO_SAVED_RUN',
	waitNotFound: 'WAIT_NOT_FOUND',
	planChanged: 'PLAN_CHANGED',
	settingsChanged: 'SETTINGS_CHANGED',
	nodeSettingsTooLarge: 'NODE_SETTINGS_TOO_LARGE',
	taskNotWaiting: 'TASK_NOT_WAITING',
	taskAnswerFailed: 'TASK_ANSWER_FAILED',
});

const activityRefOf = ({ blockId, constructionId }: ActivityRef): ActivityRef => {
	return Type.isString(constructionId) ? { blockId, constructionId } : { blockId };
};

const toNodeSettingsResponse = (data: ?NodeSettingsResponse): NodeSettingsResponse => {
	const pinned = data?.settingsPinnedActivities;
	const form = data?.form ?? null;

	if (!Type.isArray(pinned))
	{
		return { form };
	}

	return { form, settingsPinnedActivities: pinned.map((ref) => activityRefOf(ref)) };
};

export const testRunApi = {
	status: (params: { templateId: number }): Promise<{
		activeRun: ActiveRun | null,
		savedRun: SavedRun | null,
		lastRun?: LastRun | null,
		settingsPinnedActivities?: ActivityRef[],
	}> => {
		return post('TestRun.status', params);
	},
	prepare: (params: { templateId: number, blockId: string }): Promise<{ form: RunForm }> => {
		return post('TestRun.prepare', params);
	},
	productionValues: (params: ProductionValuesRequest): Promise<ProductionValuesResponse> => {
		const { templateId, blockId, draftId, draftRevision } = params;

		return post('TestRun.productionValues', { templateId, blockId, draftId, draftRevision });
	},
	start: (params: { templateId: number, ...StartTestRunPayload }): Promise<StartedRun> => {
		return post('TestRun.start', params);
	},
	finish: (params: { sessionId: number }): Promise<{ ... }> => {
		return post('TestRun.finish', params);
	},
	skipWait: (params: { sessionId: number }): Promise<{ skippedBlockIds: string[] }> => {
		return post('TestRun.skipWait', params);
	},
	answerTask: (params: {
		sessionId: number,
		taskId: number,
		taskRequest: { [name: string]: string },
	}): Promise<[]> => {
		const { sessionId, taskId, taskRequest } = params;

		return post('TestRun.answerTask', { sessionId, taskId, taskRequest });
	},
	prepareRepeat: (params: { templateId: number }): Promise<{ form: RunForm }> => {
		return post('TestRun.prepareRepeat', params);
	},
	repeat: (params: { templateId: number, planToken?: string }): Promise<StartedRun> => {
		return post('TestRun.repeat', params);
	},
	getNodeSettings: async ({ templateId, activityRef }: NodeSettingsRequest): Promise<NodeSettingsResponse> => {
		return toNodeSettingsResponse(
			await post('TestRun.getNodeSettings', { templateId, activityRef: activityRefOf(activityRef) }),
		);
	},
	saveNodeSettings: async (params: SaveNodeSettingsRequest): Promise<NodeSettingsResponse> => {
		const { templateId, activityRef, draftId, draftRevision, expectedSettingsRevision, settings } = params;

		return toNodeSettingsResponse(await post('TestRun.saveNodeSettings', {
			templateId,
			activityRef: activityRefOf(activityRef),
			draftId,
			draftRevision,
			expectedSettingsRevision,
			settings,
		}));
	},
};
