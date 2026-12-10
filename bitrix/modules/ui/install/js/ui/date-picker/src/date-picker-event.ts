import { type DatePickerEventData } from './date-picker-options';

// Every event name must have its payload type in DatePickerEventData
export const DatePickerEvent = {
	SELECT_CHANGE: 'onSelectChange',
	BEFORE_SELECT: 'onBeforeSelect',
	SELECT: 'onSelect',
	BEFORE_DESELECT: 'onBeforeDeselect',
	BEFORE_DAY_SELECT: 'onBeforeDaySelect',
	DESELECT: 'onDeselect',
	PRESET_SELECT: 'onPresetSelect',
	VIEW_DATE_CHANGE: 'onViewDateChange',
	DESTROY: 'onDestroy',
} as const satisfies Record<string, keyof DatePickerEventData>;
