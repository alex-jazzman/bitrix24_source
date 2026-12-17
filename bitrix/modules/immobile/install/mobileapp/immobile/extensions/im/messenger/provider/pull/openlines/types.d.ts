import { OpenlinesCrm, OpenlinesSessionModelState } from '../../../model/dialogues/src/openlines/type';

export type UpdateSessionStatusPullHandlerParams = {
	chatId: number,
	session: OpenlinesSessionModelState & { isClosedForOperator?: boolean },
};

export type UpdateSilentModePullHandlerParams = {
	chatId: number,
	dialogId: string,
	silentMode: boolean | 'Y' | 'N',
};

export type LinesAnswerPullHandlerParams = {
	chatId: number | string,
};

export type UpdateConnectorPullHandlerParams = {
	chatId: number,
	dialogId: string,
	connector: {
		lineId: number,
	},
	lineSettings: {
		lineId: number,
		confirmClose: boolean,
	} | null,
};

export type UpdateCrmPullHandlerParams = {
	dialogId: string,
	chatId?: number,
	crm: Partial<Omit<OpenlinesCrm, 'links'>> & {
		// links of the changed entities only; an empty array when there are none
		links?: OpenlinesCrmLinks | [],
	},
};
