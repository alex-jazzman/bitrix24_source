/* eslint-disable */
type DeadlineSettingData = {
	instanceId: number;
	isDatePickerLoading: boolean;
	datePicker: BX.UI.DatePicker.DatePicker | null;
	datePickerPromise: Promise<BX.UI.DatePicker.DatePicker | null> | null;
	isPickerOpeningRequested: boolean;
	isDestroyed: boolean;
};

declare namespace BX.Vote.Component.Deadline {
	const DeadlineSetting: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		type: {
			type: StringConstructor;
			required: true;
		};
		isErrorShown: {
			type: BooleanConstructor;
			default: boolean;
		};
		isDisabled: {
			type: BooleanConstructor;
			default: boolean;
		};
		customDescriptionId: {
			type: StringConstructor;
			default: null;
		};
		idPrefix: {
			type: StringConstructor;
			default: string;
		};
	}>, {}, DeadlineSettingData, {
		selectedType: {
			get(): string;
			set(value: string): void;
		};
		isCustom(): boolean;
		options(): Array<{
			value: string;
			text: string;
		}>;
		selectId(): string;
		errorId(): string;
		testId(): string;
		customDescribedBy(): string | null;
	}, {
		loc(phraseCode: string): string;
		loadDatePicker(): Promise<BX.UI.DatePicker.DatePicker | null>;
		handlePickerSelect(): void;
		openPicker(): void;
		handleCustomFieldClick(): void;
		requestPickerOpening(): void;
		cancelPickerOpening(): void;
		focus(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("update:type" | "update:customDate")[], "update:type" | "update:customDate", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		type: {
			type: StringConstructor;
			required: true;
		};
		isErrorShown: {
			type: BooleanConstructor;
			default: boolean;
		};
		isDisabled: {
			type: BooleanConstructor;
			default: boolean;
		};
		customDescriptionId: {
			type: StringConstructor;
			default: null;
		};
		idPrefix: {
			type: StringConstructor;
			default: string;
		};
	}>> & Readonly<{
		"onUpdate:type"?: ((...args: any[]) => any) | undefined;
		"onUpdate:customDate"?: ((...args: any[]) => any) | undefined;
	}>, {
		isDisabled: boolean;
		isErrorShown: boolean;
		customDescriptionId: string;
		idPrefix: string;
	}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
