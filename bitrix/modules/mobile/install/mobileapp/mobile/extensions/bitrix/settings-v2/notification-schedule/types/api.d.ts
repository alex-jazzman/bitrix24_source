export type PushScheduleAutomaticMode = 'schedule' | 'time_tracking' | 'none' | 'unknown';

export type PushScheduleUnavailableReason =
	'worktime_not_configured'
	| 'integration_unavailable'
	| null
;

export type PushScheduleAutomaticDto = {
	enabled: boolean;
	available: boolean;
	mode: PushScheduleAutomaticMode;
	unavailableReason: PushScheduleUnavailableReason;
};

export type PushScheduleRuleDto = {
	id: number;
	active: boolean;
	name: string;
	icon: PushScheduleRuleIcon;
	days: Array<number>;
	startMinute: number;
	endMinute: number;
};

export type PushScheduleSaveRuleDto = {
	id: number | null;
	active: boolean;
	name: string;
	icon: PushScheduleRuleIcon;
	days: Array<number>;
	startMinute: number;
	endMinute: number;
};

export type PushScheduleRuleIcon = 'vacation' | 'sick' | 'suitcase' | 'home' | 'other';

export type PushScheduleSourceIconDto = {
	type: 'named' | 'uri';
	value: string;
};

export type PushScheduleSourceDto = {
	id: string;
	label: string;
	description: string | null;
	icon: PushScheduleSourceIconDto;
};

export type PushScheduleDto = {
	available: boolean;
	revision: number;
	automatic: PushScheduleAutomaticDto;
	rules: Array<PushScheduleRuleDto>;
	exceptionSourceIds: Array<string>;
	sources: Array<PushScheduleSourceDto>;
	vacationPopupEligible: boolean;
};

export type PushScheduleSaveParams = {
	revision: number;
	automaticEnabled: boolean;
	rules: Array<PushScheduleSaveRuleDto>;
	exceptionSourceIds: Array<string>;
};

export type PushScheduleActionError = {
	code: string | number;
	message?: string;
	customData?: {
		current?: PushScheduleDto;
		field?: string;
		ruleIndex?: number;
		unavailableReason?: PushScheduleUnavailableReason;
	};
};

export type PushScheduleActionResponse<T> = {
	data?: T;
	errors?: Array<PushScheduleActionError>;
};

export type PushScheduleVacationClaimDto = {
	allowed: boolean;
	reason?: 'AUTOMATIC_DISABLED' | 'AUTOMATIC_UNAVAILABLE' | 'NO_ACTIVE_VACATION' | 'ALREADY_CLAIMED' | null;
	absenceId: number | null;
	dateTo: string | null;
};
