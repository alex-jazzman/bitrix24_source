import { Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { DateTimeFormat } from 'main.date';
import { DatePicker } from 'ui.date-picker';
import { markRaw } from 'ui.vue3';

function parseInitialDate(value: mixed): Date
{
	return (Type.isStringFilled(value) ? DateTimeFormat.parse(value) : null) ?? new Date();
}

// @vue/component
export const TestRunTimeField = {
	name: 'TestRunTimeField',
	props: {
		/** @type TestRunField */
		field: {
			type: Object,
			required: true,
		},
		labelId: {
			type: String,
			default: '',
		},
		invalid: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['change'],
	data(): { hours: number, minutes: number }
	{
		const date = parseInitialDate(this.field.value);

		return {
			hours: date.getHours(),
			minutes: date.getMinutes(),
		};
	},
	computed: {
		hiddenValue(): string
		{
			const date = new Date();
			date.setHours(this.hours, this.minutes, 0, 0);

			return DateTimeFormat.format(DateTimeFormat.getFormat('FORMAT_DATETIME'), date);
		},
	},
	created(): void
	{
		this.picker = null;
	},
	mounted(): void
	{
		const input = this.$refs.timeInput;
		const selectedDate = new Date();
		selectedDate.setHours(this.hours, this.minutes, 0, 0);

		this.picker = markRaw(new DatePicker({
			targetNode: input,
			inputField: input,
			type: 'time',
			timePickerStyle: 'wheel',
			selectedDates: [selectedDate],
			events: {
				onSelectChange: (event: BaseEvent): void => {
					const date = event.getTarget().getSelectedDate();
					if (!date)
					{
						return;
					}

					// The picker keeps the wall-clock time in the UTC fields of its dates.
					this.hours = date.getUTCHours();
					this.minutes = date.getUTCMinutes();
					this.$emit('change');
				},
			},
		}));
	},
	beforeUnmount(): void
	{
		this.picker?.destroy();
		this.picker = null;
	},
	template: `
		<div>
			<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
				<input
					ref="timeInput"
					type="text"
					class="ui-ctl-element"
					autocomplete="off"
					:aria-labelledby="labelId || null"
					:aria-invalid="invalid ? 'true' : null"
				>
			</div>
			<input type="hidden" :name="field.name" :value="hiddenValue">
		</div>
	`,
};
