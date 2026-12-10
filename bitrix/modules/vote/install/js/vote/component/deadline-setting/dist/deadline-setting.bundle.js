/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vote = this.BX.Vote || {};
this.BX.Vote.Component = this.BX.Vote.Component || {};
(function (exports, main_core, ui_vue3, ui_forms, vote_lib_deadline) {
	'use strict';

	const DEFAULT_ID_PREFIX = 'vote-deadline-setting';
	const OPTION_PHRASES = {
		[vote_lib_deadline.DeadlineType.none]: 'VOTE_SETTING_DEADLINE_NONE',
		[vote_lib_deadline.DeadlineType.hour]: 'VOTE_SETTING_DEADLINE_HOUR',
		[vote_lib_deadline.DeadlineType.endOfDay]: 'VOTE_SETTING_DEADLINE_END_OF_DAY',
		[vote_lib_deadline.DeadlineType.day]: 'VOTE_SETTING_DEADLINE_DAY',
		[vote_lib_deadline.DeadlineType.threeDays]: 'VOTE_SETTING_DEADLINE_THREE_DAYS',
		[vote_lib_deadline.DeadlineType.week]: 'VOTE_SETTING_DEADLINE_WEEK',
		[vote_lib_deadline.DeadlineType.custom]: 'VOTE_SETTING_DEADLINE_CUSTOM'
	};
	let instanceCount = 0;
	const DeadlineSetting = ui_vue3.defineComponent({
		name: 'VoteDeadlineSetting',
		props: {
			type: {
				type: String,
				required: true
			},
			isErrorShown: {
				type: Boolean,
				default: false
			},
			isDisabled: {
				type: Boolean,
				default: false
			},
			customDescriptionId: {
				type: String,
				default: null
			},
			idPrefix: {
				type: String,
				default: DEFAULT_ID_PREFIX
			}
		},
		emits: ['update:type', 'update:customDate'],
		data() {
			instanceCount += 1;
			return {
				instanceId: instanceCount,
				isDatePickerLoading: false,
				datePicker: null,
				datePickerPromise: null,
				isPickerOpeningRequested: false,
				isDestroyed: false
			};
		},
		computed: {
			selectedType: {
				get() {
					return this.type;
				},
				set(value) {
					this.$emit('update:type', value);
				}
			},
			isCustom() {
				return this.type === vote_lib_deadline.DeadlineType.custom;
			},
			options() {
				return Object.values(vote_lib_deadline.DeadlineType).map(value => ({
					value,
					text: this.loc(OPTION_PHRASES[value])
				}));
			},
			selectId() {
				return `${this.idPrefix}-${this.instanceId}`;
			},
			errorId() {
				return `${this.selectId}-error`;
			},
			testId() {
				return this.idPrefix.replaceAll('-', '_');
			},
			customDescribedBy() {
				const ids = [this.isErrorShown ? this.errorId : null, this.customDescriptionId].filter(Boolean);
				return ids.length > 0 ? ids.join(' ') : null;
			}
		},
		watch: {
			isCustom(isCustom) {
				if (isCustom) {
					void this.loadDatePicker();
				}
			}
		},
		mounted() {
			if (this.isCustom) {
				void this.loadDatePicker();
			}
		},
		beforeUnmount() {
			this.isDestroyed = true;
			this.isPickerOpeningRequested = false;
			this.datePicker?.destroy();
			this.datePicker = null;
		},
		methods: {
			loc(phraseCode) {
				return main_core.Loc.getMessage(phraseCode) ?? '';
			},
			loadDatePicker() {
				if (this.datePickerPromise !== null) {
					return this.datePickerPromise;
				}
				this.isDatePickerLoading = true;
				const loading = main_core.Runtime.loadExtension('ui.date-picker');
				this.datePickerPromise = loading.then(({
					DatePicker,
					DatePickerEvent
				}) => {
					if (this.isDestroyed) {
						return null;
					}
					const inputField = this.$refs.customField;
					const datePicker = ui_vue3.markRaw(new DatePicker({
						targetNode: inputField,
						inputField,
						enableTime: true,
						events: {
							[DatePickerEvent.SELECT]: this.handlePickerSelect
						}
					}));
					this.datePicker = datePicker;
					return datePicker;
				}).catch(error => {
					console.error('Vote: date picker load error', error);
					this.datePickerPromise = null;
					return null;
				}).finally(() => {
					this.isDatePickerLoading = false;
				});
				return this.datePickerPromise;
			},
			handlePickerSelect() {
				const pickerDate = this.datePicker?.getSelectedDate();
				if (pickerDate) {
					this.$emit('update:customDate', vote_lib_deadline.fromPickerDate(pickerDate));
				}
			},
			openPicker() {
				if (this.datePicker !== null) {
					this.datePicker.show();
					return;
				}
				this.requestPickerOpening();
			},
			handleCustomFieldClick() {
				if (this.datePicker === null) {
					this.requestPickerOpening();
				}
			},
			requestPickerOpening() {
				this.isPickerOpeningRequested = true;
				void this.loadDatePicker().then(datePicker => {
					if (!this.isPickerOpeningRequested) {
						return;
					}
					this.isPickerOpeningRequested = false;
					const isFieldFocused = document.activeElement === this.$refs.customField;
					if (datePicker && this.isCustom && isFieldFocused) {
						datePicker.show();
					}
				});
			},
			cancelPickerOpening() {
				this.isPickerOpeningRequested = false;
			},
			focus() {
				const field = this.isCustom ? this.$refs.customField : this.$refs.select;
				field?.focus();
			}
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
	`
	});

	exports.DeadlineType = vote_lib_deadline.DeadlineType;
	exports.calculateDeadline = vote_lib_deadline.calculateDeadline;
	exports.fromPickerDate = vote_lib_deadline.fromPickerDate;
	exports.isCustomDeadlineValid = vote_lib_deadline.isCustomDeadlineValid;
	exports.toRfc3339 = vote_lib_deadline.toRfc3339;
	exports.DeadlineSetting = DeadlineSetting;

})(this.BX.Vote.Component.Deadline = this.BX.Vote.Component.Deadline || {}, BX, BX.Vue3, BX, BX.Vote.Lib.Deadline);
//# sourceMappingURL=deadline-setting.bundle.js.map
