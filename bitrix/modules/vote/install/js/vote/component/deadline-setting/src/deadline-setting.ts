import { Loc, Runtime } from 'main.core';
import { defineComponent, markRaw } from 'ui.vue3';
import { type DatePicker as DatePickerInstance } from 'ui.date-picker';
import 'ui.forms';
import { DeadlineType, fromPickerDate } from 'vote.lib.deadline';

import './deadline-setting.css';

type DatePickerOptions = {
	targetNode: HTMLElement,
	inputField: HTMLElement,
	enableTime: boolean,
	events: { [eventName: string]: () => void },
};

type DatePickerExtension = {
	DatePicker: new (options: DatePickerOptions) => DatePickerInstance,
	DatePickerEvent: { SELECT: string },
};

type DeadlineSettingData = {
	instanceId: number,
	isDatePickerLoading: boolean,
	datePicker: DatePickerInstance | null,
	datePickerPromise: Promise<DatePickerInstance | null> | null,
	isPickerOpeningRequested: boolean,
	isDestroyed: boolean,
};

const DEFAULT_ID_PREFIX = 'vote-deadline-setting';

const OPTION_PHRASES: { [type: string]: string } = {
	[DeadlineType.none]: 'VOTE_SETTING_DEADLINE_NONE',
	[DeadlineType.hour]: 'VOTE_SETTING_DEADLINE_HOUR',
	[DeadlineType.endOfDay]: 'VOTE_SETTING_DEADLINE_END_OF_DAY',
	[DeadlineType.day]: 'VOTE_SETTING_DEADLINE_DAY',
	[DeadlineType.threeDays]: 'VOTE_SETTING_DEADLINE_THREE_DAYS',
	[DeadlineType.week]: 'VOTE_SETTING_DEADLINE_WEEK',
	[DeadlineType.custom]: 'VOTE_SETTING_DEADLINE_CUSTOM',
};

let instanceCount = 0;

// @vue/component
export const DeadlineSetting = defineComponent({
	name: 'VoteDeadlineSetting',
	props: {
		type: {
			type: String,
			required: true,
		},
		isErrorShown: {
			type: Boolean,
			default: false,
		},
		// The controls themselves are disabled: a disabled group around them is not seen by the focus trap.
		isDisabled: {
			type: Boolean,
			default: false,
		},
		// The text that shows the chosen date while the field is empty, read with the field.
		customDescriptionId: {
			type: String,
			default: null,
		},
		idPrefix: {
			type: String,
			default: DEFAULT_ID_PREFIX,
		},
	},
	emits: ['update:type', 'update:customDate'],
	data(): DeadlineSettingData
	{
		instanceCount += 1;

		return {
			instanceId: instanceCount,
			isDatePickerLoading: false,
			// Assigned through markRaw: a Vue proxy breaks the private class fields of the picker.
			datePicker: null,
			datePickerPromise: null,
			isPickerOpeningRequested: false,
			isDestroyed: false,
		};
	},
	computed:
	{
		selectedType: {
			get(): string
			{
				return this.type;
			},
			set(value: string): void
			{
				this.$emit('update:type', value);
			},
		},
		isCustom(): boolean
		{
			return this.type === DeadlineType.custom;
		},
		options(): Array<{ value: string, text: string }>
		{
			return Object.values(DeadlineType).map((value) => ({ value, text: this.loc(OPTION_PHRASES[value]) }));
		},
		selectId(): string
		{
			return `${this.idPrefix}-${this.instanceId}`;
		},
		errorId(): string
		{
			return `${this.selectId}-error`;
		},
		testId(): string
		{
			return this.idPrefix.replaceAll('-', '_');
		},
		customDescribedBy(): string | null
		{
			const ids = [this.isErrorShown ? this.errorId : null, this.customDescriptionId].filter(Boolean);

			return ids.length > 0 ? ids.join(' ') : null;
		},
	},
	watch:
	{
		isCustom(isCustom: boolean): void
		{
			if (isCustom)
			{
				void this.loadDatePicker();
			}
		},
	},
	mounted(): void
	{
		if (this.isCustom)
		{
			void this.loadDatePicker();
		}
	},
	beforeUnmount(): void
	{
		this.isDestroyed = true;
		this.isPickerOpeningRequested = false;
		this.datePicker?.destroy();
		this.datePicker = null;
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return Loc.getMessage(phraseCode) ?? '';
		},
		loadDatePicker(): Promise<DatePickerInstance | null>
		{
			if (this.datePickerPromise !== null)
			{
				return this.datePickerPromise;
			}

			this.isDatePickerLoading = true;
			const loading = Runtime.loadExtension('ui.date-picker') as unknown as Promise<DatePickerExtension>;
			this.datePickerPromise = loading
				.then(({ DatePicker, DatePickerEvent }): DatePickerInstance | null => {
					if (this.isDestroyed)
					{
						return null;
					}

					const inputField = this.$refs.customField as HTMLInputElement;
					const datePicker = markRaw(new DatePicker({
						targetNode: inputField,
						inputField,
						enableTime: true,
						events: {
							[DatePickerEvent.SELECT]: this.handlePickerSelect,
						},
					}));
					this.datePicker = datePicker;

					return datePicker;
				})
				.catch((error: Error): null => {
					console.error('Vote: date picker load error', error);
					this.datePickerPromise = null;

					return null;
				})
				.finally(() => {
					this.isDatePickerLoading = false;
				})
			;

			return this.datePickerPromise;
		},
		handlePickerSelect(): void
		{
			const pickerDate = this.datePicker?.getSelectedDate();
			if (pickerDate)
			{
				this.$emit('update:customDate', fromPickerDate(pickerDate));
			}
		},
		openPicker(): void
		{
			if (this.datePicker !== null)
			{
				this.datePicker.show();

				return;
			}

			this.requestPickerOpening();
		},
		handleCustomFieldClick(): void
		{
			// Once the calendar exists, its own click handler of the field opens it.
			if (this.datePicker === null)
			{
				this.requestPickerOpening();
			}
		},
		requestPickerOpening(): void
		{
			this.isPickerOpeningRequested = true;
			void this.loadDatePicker().then((datePicker: DatePickerInstance | null) => {
				if (!this.isPickerOpeningRequested)
				{
					return;
				}

				this.isPickerOpeningRequested = false;
				const isFieldFocused = document.activeElement === this.$refs.customField;
				if (datePicker && this.isCustom && isFieldFocused)
				{
					datePicker.show();
				}
			});
		},
		cancelPickerOpening(): void
		{
			this.isPickerOpeningRequested = false;
		},
		focus(): void
		{
			const field = (this.isCustom ? this.$refs.customField : this.$refs.select) as HTMLElement | undefined;
			field?.focus();
		},
	},
	template: `
		<div class="vote-deadline-setting">
			<div class="vote-deadline-setting__field">
				<label :for="selectId">{{loc('VOTE_SETTING_DEADLINE')}}</label>
				<div
					class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown"
					:class="{'ui-ctl-warning': isErrorShown}"
				>
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					<select
						:id="selectId"
						class="ui-ctl-element"
						:data-test-id="testId"
						:disabled="isDisabled"
						:aria-invalid="isErrorShown ? 'true' : null"
						:aria-describedby="isErrorShown ? errorId : null"
						v-model="selectedType"
						ref="select"
					>
						<option
							v-for="option in options"
							:key="option.value"
							:value="option.value"
						>
							{{option.text}}
						</option>
					</select>
				</div>
			</div>
			<div
				v-show="isCustom"
				class="vote-deadline-setting__custom ui-ctl ui-ctl-textbox ui-ctl-w100"
				:class="{'ui-ctl-warning': isErrorShown}"
			>
				<input
					type="text"
					readonly
					class="ui-ctl-element"
					:data-test-id="testId + '_custom'"
					:disabled="isDisabled"
					:aria-label="loc('VOTE_DEADLINE_SETTING_CUSTOM_ARIA')"
					:aria-invalid="isErrorShown ? 'true' : null"
					:aria-describedby="customDescribedBy"
					:aria-busy="isDatePickerLoading ? 'true' : null"
					@click="handleCustomFieldClick"
					@blur="cancelPickerOpening"
					@keydown.enter.prevent="openPicker"
					@keydown.space.prevent="openPicker"
					@keydown.down.prevent="openPicker"
					ref="customField"
				>
			</div>
			<p
				v-if="isErrorShown"
				:id="errorId"
				role="alert"
				class="vote-deadline-setting__error"
			>
				{{loc('VOTE_SETTING_DEADLINE_ERROR')}}
			</p>
		</div>
	`,
});
