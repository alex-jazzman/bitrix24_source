import {
	INotificationScheduleService,
	PushScheduleStateValue,
} from './state';

export type NotificationSchedulePageOptions = {
	title: string;
};

export type NotificationScheduleToastParams = {
	message?: string;
	buttonText?: string;
	onButtonTap?: () => void;
};

export type NotificationScheduleToast = (
	params?: NotificationScheduleToastParams,
	layoutWidget?: LayoutWidget,
) => unknown;

export type NotificationSchedulePageProps = {
	service: INotificationScheduleService;
	layout: LayoutWidget;
	testId?: string;
	showToast?: NotificationScheduleToast;
	showErrorToast?: NotificationScheduleToast;
	scrollToExceptions?: boolean;
};

export type NotificationSchedulePageState = PushScheduleStateValue;

export type RuleValidationErrors = {
	name?: 'NAME_REQUIRED' | 'NAME_TOO_LONG';
	icon?: 'INVALID_ICON';
	days?: 'DAYS_REQUIRED' | 'INVALID_DAYS';
	time?: 'INVALID_TIME' | 'EQUAL_TIME';
};

export type RuleValidationResult = {
	valid: boolean;
	errors: RuleValidationErrors;
};

export type PushScheduleRuleSegment = {
	day: number;
	startMinute: number;
	endMinute: number;
};
