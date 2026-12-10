/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, ui_datePicker, ui_vue3, ui_vue3_components_button, im_v2_component_elements_airPopup, im_v2_lib_scheduledMessage) {
	'use strict';

	const HOUR_SELECTOR = '[data-hour]';
	const DAY_SELECTOR = '[data-day][data-month][data-year]';
	const getClickedHour = target => {
		const hourItem = target.closest(HOUR_SELECTOR);
		return hourItem ? Number(hourItem.dataset.hour) : null;
	};
	const getClickedDay = target => {
		const dayItem = target.closest(DAY_SELECTOR);
		if (!dayItem) {
			return null;
		}
		const {
			year,
			month,
			day
		} = dayItem.dataset;
		return {
			year: Number(year),
			month: Number(month),
			day: Number(day)
		};
	};
	const correctedSendAtOfClick = (target, sendAt) => {
		if (!main_core.Type.isElementNode(target)) {
			return null;
		}
		const hour = getClickedHour(target);
		if (hour !== null) {
			return im_v2_lib_scheduledMessage.correctedSendAtInHour(sendAt, hour);
		}
		const calendarDay = getClickedDay(target);
		return calendarDay ? im_v2_lib_scheduledMessage.correctedSendAtOnDay(sendAt, calendarDay) : null;
	};

	const UNAVAILABLE_CLASS = '--bx-im-unavailable';
	const markColumn = (column, valueName, isAvailable) => {
		[...column.children].forEach(item => {
			const timeItem = item;
			const value = Number(timeItem.dataset[valueName]);
			if (!Number.isInteger(value)) {
				return;
			}
			const unavailable = !isAvailable(value);
			main_core.Dom.toggleClass(timeItem, UNAVAILABLE_CLASS, unavailable);
			main_core.Dom.attr(timeItem, 'aria-disabled', unavailable ? 'true' : null);
		});
	};
	const isUnavailableTime = target => {
		return main_core.Type.isElementNode(target) && target.closest(`.${UNAVAILABLE_CLASS}`) !== null;
	};
	const markUnavailableTimes = (datePicker, sendAt) => {
		if (!datePicker || datePicker.getCurrentView() !== 'time') {
			return;
		}
		const columns = datePicker.getPicker('time');
		if (!columns) {
			return;
		}
		markColumn(columns.getHoursContainer(), 'hour', hour => im_v2_lib_scheduledMessage.isHourAvailable(sendAt, hour));
		markColumn(columns.getMinutesContainer(), 'minute', minute => im_v2_lib_scheduledMessage.isMinuteAvailable(sendAt, minute));
	};

	const lastSendAtByChat = new Map();
	const rememberSendAt = (dialogId, sendAt) => {
		lastSendAtByChat.set(dialogId, sendAt);
	};
	const recallSendAt = dialogId => {
		const remembered = lastSendAtByChat.get(dialogId);
		return remembered && im_v2_lib_scheduledMessage.isValid(remembered) ? remembered : null;
	};

	const ScheduledMessagePicker = ui_vue3.defineComponent({
		name: 'MessengerScheduledMessagePicker',
		components: {
			MessengerAirPopup: im_v2_component_elements_airPopup.MessengerAirPopup,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			dialogId: {
				type: String,
				required: true
			},
			initialSendAt: {
				type: Number,
				default: 0
			},
			isSubmitting: {
				type: Boolean,
				default: false
			}
		},
		emits: ['select', 'close'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				selectedSendAt: 0,
				isSelectionInWindow: true,
				datePicker: null
			};
		},
		computed: {
			isConfirmDisabled() {
				return this.isSubmitting || !this.isSelectionInWindow;
			},
			presets() {
				return [{
					label: this.loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_PRESET_IN_HOUR'),
					value: im_v2_lib_scheduledMessage.toPickerDate(im_v2_lib_scheduledMessage.presetInHour())
				}, {
					label: this.loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_PRESET_TOMORROW_MORNING'),
					value: im_v2_lib_scheduledMessage.toPickerDate(im_v2_lib_scheduledMessage.presetTomorrowMorning())
				}, {
					label: this.loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_PRESET_TOMORROW_EVENING'),
					value: im_v2_lib_scheduledMessage.toPickerDate(im_v2_lib_scheduledMessage.presetTomorrowEvening())
				}];
			}
		},
		created() {
			this.selectedSendAt = this.getInitialSendAt();
		},
		mounted() {
			const datePicker = ui_vue3.markRaw(new ui_datePicker.DatePicker(this.getPickerOptions()));
			this.datePicker = datePicker;
			datePicker.show();
			datePicker.getPicker('day')?.subscribe('onTimeClick', this.refreshWindowState);
			main_core.Event.bind(this.getCalendarNode(), 'click', this.handleCalendarClick, true);
			this.refreshWindowState();
		},
		beforeUnmount() {
			main_core.Event.unbind(this.getCalendarNode(), 'click', this.handleCalendarClick, true);
			this.datePicker?.destroy();
		},
		methods: {
			getInitialSendAt() {
				if (this.initialSendAt > 0) {
					return this.initialSendAt;
				}
				return recallSendAt(this.dialogId) ?? im_v2_lib_scheduledMessage.defaultSendAt();
			},
			getCalendarNode() {
				return this.$refs.picker;
			},
			getPickerOptions() {
				const minuteStep = 1;
				return {
					targetNode: this.getCalendarNode(),
					inline: true,
					enableTime: true,
					minuteStep,
					selectionMode: 'single',
					selectedDates: [im_v2_lib_scheduledMessage.toPickerDate(this.selectedSendAt)],
					minDate: im_v2_lib_scheduledMessage.toPickerDate(im_v2_lib_scheduledMessage.minSendAt()),
					maxDate: im_v2_lib_scheduledMessage.toPickerDate(im_v2_lib_scheduledMessage.maxSendAt()),
					restrictNavigation: true,
					presets: this.presets,
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: this.handlePickerSelect
					}
				};
			},
			handlePickerSelect(event) {
				const {
					date
				} = event.getData();
				this.selectedSendAt = im_v2_lib_scheduledMessage.fromPickerDate(date);
				this.refreshWindowState();
			},
			handleCalendarClick(event) {
				if (isUnavailableTime(event.target)) {
					this.keepFromCalendar(event);
					return;
				}
				this.selectCorrectedSendAt(event);
			},
			selectCorrectedSendAt(event) {
				const correctedSendAt = correctedSendAtOfClick(event.target, this.selectedSendAt);
				if (correctedSendAt === null) {
					return;
				}
				this.keepFromCalendar(event);
				this.datePicker?.selectDate(im_v2_lib_scheduledMessage.toPickerDate(correctedSendAt));
			},
			keepFromCalendar(event) {
				event.preventDefault();
				event.stopPropagation();
			},
			refreshWindowState() {
				this.isSelectionInWindow = im_v2_lib_scheduledMessage.isValid(this.selectedSendAt);
				markUnavailableTimes(this.datePicker, this.selectedSendAt);
			},
			handleConfirm() {
				this.refreshWindowState();
				if (this.isConfirmDisabled) {
					return;
				}
				rememberSendAt(this.dialogId, this.selectedSendAt);
				this.$emit('select', this.selectedSendAt);
			},
			handleClose() {
				this.$emit('close');
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<MessengerAirPopup
			id="im-scheduled-message-picker"
			test-id="im-scheduled-message-picker"
			:title="loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_TITLE')"
			has-overlay
			@close="handleClose"
		>
			<div class="bx-im-scheduled-message-picker">
				<div
					ref="picker"
					class="bx-im-scheduled-message-picker__calendar"
					data-testid="im-scheduled-message-picker-calendar"
				></div>
				<div class="bx-im-scheduled-message-picker__actions">
					<div data-testid="im-scheduled-message-picker-cancel">
						<UiButton
							:text="loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_CANCEL')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.PLAIN"
							@click="handleClose"
						/>
					</div>
					<div data-testid="im-scheduled-message-picker-confirm">
						<UiButton
							:text="loc('IM_ELEMENTS_SCHEDULED_MESSAGE_PICKER_CONFIRM')"
							:size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.FILLED"
							:disabled="isConfirmDisabled"
							:loading="isSubmitting"
							@click="handleConfirm"
						/>
					</div>
				</div>
			</div>
		</MessengerAirPopup>
	`
	});

	exports.ScheduledMessagePicker = ScheduledMessagePicker;

})(this.BX.Messenger.v2.Component.Elements = this.BX.Messenger.v2.Component.Elements || {}, BX, BX.UI.DatePicker, BX.Vue3, BX.Vue3.Components, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Lib);
//# sourceMappingURL=scheduled-message-picker.bundle.js.map
