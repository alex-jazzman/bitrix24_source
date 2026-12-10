import { Type } from 'main.core';
import { DatePicker } from 'ui.date-picker';

type DatePickerInstance = {
	show: () => void,
	destroy: () => void,
	formatDate: (date: Date) => string,
	createDate: (value: string) => Date | null,
	selectDate: (date: Date) => void,
	deselectDate: (date: Date) => void,
	getSelectedDate: () => Date | null,
};

type SelectChangeEvent = {
	getTarget: () => { getSelectedDate: () => unknown },
};

type ComponentThis = {
	date: string,
	ariaLabel: string,
	placeholder: string,
	testId: string,
	isOpen: boolean,
	picker: DatePickerInstance | null,
	applyValue: (value: string) => void,
	$refs: { input: HTMLInputElement },
	$emit: (event: string, date: string) => void,
};

/**
 * The moment a task is due. The value is kept in the date format of the site: it is what
 * `MakeTimeStamp()` of the activity reads, and a bizproc expression typed in its place is resolved at
 * runtime just as well - which is why the field can be typed into and not only picked from the calendar.
 */
// @vue/component
export const DateField = {
	name: 'BizprocTaskNodeDateField',
	props: {
		date: {
			type: String,
			required: true,
		},
		ariaLabel: {
			type: String,
			required: true,
		},
		placeholder: {
			type: String,
			required: true,
		},
		testId: {
			type: String,
			required: true,
		},
	},
	emits: ['update:date'],
	data(): { isOpen: boolean }
	{
		return {
			isOpen: false,
		};
	},
	watch:
	{
		date(this: ComponentThis, value: string): void
		{
			if (this.picker !== null && value !== this.$refs.input.value)
			{
				this.applyValue(value);
			}
		},
	},
	created(this: ComponentThis): void
	{
		// The picker is a vanilla class: kept out of the reactive state, its private fields survive.
		this.picker = null;
	},
	mounted(this: ComponentThis): void
	{
		this.picker = new DatePicker({
			targetNode: this.$refs.input,
			// A deadline is one moment: the calendar picks a single date and not a range.
			selectionMode: 'single',
			enableTime: true,
			// A deadline is a moment and not a day: the time has to stay in the value even at midnight.
			cutZeroTime: false,
			hideOnSelect: true,
			events: {
				onSelectChange: (event: SelectChangeEvent) => {
					const date = event.getTarget().getSelectedDate();

					this.$emit(
						'update:date',
						Type.isDate(date) ? (this.picker?.formatDate(date as Date) ?? '') : '',
					);
				},
				onShow: () => {
					this.isOpen = true;
				},
				onHide: () => {
					this.isOpen = false;
				},
			},
		});

		this.applyValue(this.date);
	},
	beforeUnmount(this: ComponentThis): void
	{
		this.picker?.destroy();
		this.picker = null;
	},
	methods:
	{
		/**
		 * Shows the value the form holds. A value the picker cannot read is left in the field as it is: an
		 * expression is a legitimate deadline and has to survive a reopening of the settings.
		 */
		applyValue(this: ComponentThis, value: string): void
		{
			this.$refs.input.value = value;

			const date = this.picker?.createDate(value) ?? null;
			const selected = this.picker?.getSelectedDate() ?? null;

			if (Type.isDate(date))
			{
				this.picker?.selectDate(date as Date);
				this.$refs.input.value = value;
			}
			else if (selected !== null)
			{
				this.picker?.deselectDate(selected);
			}
		},
		onInput(this: ComponentThis, value: string): void
		{
			this.$emit('update:date', value);
		},
		openPicker(this: ComponentThis): void
		{
			this.picker?.show();
		},
	},
	template: `
		<input
			ref="input"
			type="text"
			class="bizproc-task-node-control"
			autocomplete="off"
			aria-haspopup="dialog"
			:aria-label="ariaLabel"
			:placeholder="placeholder"
			:data-testid="testId"
			@click="openPicker"
			@input="onInput($event.target.value)"
		>
	`,
};
