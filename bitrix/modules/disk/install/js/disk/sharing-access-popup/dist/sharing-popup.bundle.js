/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, ui_a11y, ui_system_dialog, ui_vue3, ui_vue3_components_button, ui_iconSet_api_vue, ui_notificationPanel, ui_iconSet_api_core, ui_iconSet_main, disk_sharingEvents, ui_system_input_vue, ui_system_menu_vue, ui_datePicker, ui_system_typography_vue, main_date, ui_vue3_components_switcher, ui_entitySelector, ui_vue3_components_popup, main_loader) {
	'use strict';

	const SharingAccessWrapper = {
		name: 'SharingAccessWrapper',
		template: `
		<div class="disk-sharing-access-popup__wrapper">
			<slot></slot>
		</div>
	`
	};

	function getTabId(tabsId, isPublic) {
		return `${tabsId}-${isPublic ? 'public' : 'private'}`;
	}
	function getTabPanelId(tabsId) {
		return `${tabsId}-panel`;
	}

	// @vue/component
	const SharingAccessButtons = {
		name: 'SharingAccessButtons',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			isPublic: {
				type: Boolean,
				required: true
			},
			tabsId: {
				type: String,
				required: true
			}
		},
		emits: ['update:isPublic'],
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			Outline: () => ui_iconSet_api_vue.Outline
		},
		mounted() {
			this.applyTabAttributes();
		},
		updated() {
			this.applyTabAttributes();
		},
		methods: {
			tabId(isPublic) {
				return getTabId(this.tabsId, isPublic);
			},
			// the design system button is rendered by its own vanilla class and reads its dataset once,
			// so the tab state is written on the rendered node after every render
			findTab(isPublic) {
				return this.$el.querySelector(`#${this.tabId(isPublic)}`);
			},
			applyTabAttributes() {
				[false, true].forEach(isPublicTab => {
					const isSelected = isPublicTab === this.isPublic;
					main_core.Dom.attr(this.findTab(isPublicTab), {
						role: 'tab',
						'aria-selected': isSelected ? 'true' : 'false',
						'aria-controls': getTabPanelId(this.tabsId),
						tabindex: '0',
						'data-autofocus': isSelected ? '' : null
					});
				});
			},
			// not FocusZone: its observer puts tabindex="-1" back on the other tab whenever the buttons
			// re-render their content, while both tabs have to stay in the tab order;
			// the arrows only move the focus: a tab is switched on its activation, as it is by a click
			onTabsKeyDown(event) {
				if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !main_core.Type.isElementNode(event.target) || event.target.getAttribute('role') !== 'tab') {
					return;
				}
				const tabs = [...this.$el.querySelectorAll('[role="tab"]')];
				const index = tabs.indexOf(event.target);
				if (index === -1) {
					return;
				}
				const lastIndex = tabs.length - 1;
				let nextIndex = null;
				switch (event.key) {
					case 'ArrowRight':
						nextIndex = index === lastIndex ? 0 : index + 1;
						break;
					case 'ArrowLeft':
						nextIndex = index === 0 ? lastIndex : index - 1;
						break;
					case 'Home':
						nextIndex = 0;
						break;
					case 'End':
						nextIndex = lastIndex;
						break;
					default:
						return;
				}
				event.preventDefault();
				tabs[nextIndex].focus();
			},
			setPublic(value) {
				this.$emit('update:isPublic', value);
			}
		},
		template: `
		<div
			class="disk-sharing-access-popup__buttons"
			role="tablist"
			data-testid="disk-sharing-access-tabs"
			@keydown="onTabsKeyDown"
		>
			<UiButton
				:id="tabId(false)"
				text="${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_ACCESSIBILITY_BUTTON')}"
				:dataset="{ testid: 'disk-sharing-access-tab-private' }"
				:leftIcon="Outline.GROUP"
				:size="ButtonSize.MEDIUM"
				:style="!isPublic ? AirButtonStyle.SELECTION : AirButtonStyle.OUTLINE"
				:remove-right-corners="true"
				:wide="true"
				@click="setPublic(false)"
			/>
			<UiButton
				:id="tabId(true)"
				text="${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_ACCESSIBILITY_BUTTON')}"
				:dataset="{ testid: 'disk-sharing-access-tab-public' }"
				:leftIcon="Outline.EARTH"
				:size="ButtonSize.MEDIUM"
				:style="isPublic ? AirButtonStyle.SELECTION : AirButtonStyle.OUTLINE"
				:remove-left-corners="true"
				:wide="true"
				@click="setPublic(true)"
			/>
		</div>
	`
	};

	const AUTO_HIDE_DELAY = 5000;
	let activePanel = null;
	let autoHideTimeout = null;
	function clearAutoHide() {
		if (autoHideTimeout) {
			clearTimeout(autoHideTimeout);
			autoHideTimeout = null;
		}
	}
	function hideActivePanel() {
		clearAutoHide();
		if (activePanel) {
			activePanel.hide();
			activePanel = null;
		}
	}
	function notify(messageKey) {
		hideActivePanel();
		const message = main_core.Loc.getMessage(messageKey);

		// the panel carries no live region of its own, so the text is announced here
		ui_a11y.LiveAnnouncer.announce(message, 'assertive');
		const panel = new ui_notificationPanel.NotificationPanel({
			content: message,
			backgroundColor: 'var(--ui-color-accent-main-alert)',
			textColor: 'var(--ui-color-base-white-fixed)',
			crossColor: 'var(--ui-color-base-white-fixed)',
			leftIcon: new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Main.WARNING_ALARM,
				color: 'var(--ui-color-base-white-fixed)'
			}),
			events: {
				onHide: () => {
					if (activePanel === panel) {
						activePanel = null;
						clearAutoHide();
					}
				}
			}
		});
		activePanel = panel;
		panel.show();
		autoHideTimeout = setTimeout(() => {
			if (activePanel === panel) {
				panel.hide();
			}
		}, AUTO_HIDE_DELAY);
	}
	function announce(messageKey) {
		ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(messageKey), 'polite');
	}

	const ACCESS_PUBLIC_RIGHT_LABELS = {
		read: () => main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_READ'),
		edit: () => main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_EDIT_DELETE')
	};
	function buildPublicAccessItems(rightsList) {
		const uniqueRights = Array.isArray(rightsList) ? [...new Set(rightsList)] : [];
		const unknownRights = [];
		const items = uniqueRights.filter(id => {
			const hasLabel = Boolean(ACCESS_PUBLIC_RIGHT_LABELS[id]);
			if (!hasLabel) {
				unknownRights.push(id);
			}
			return hasLabel;
		}).map(id => ({
			id,
			title: ACCESS_PUBLIC_RIGHT_LABELS[id]()
		}));
		return {
			items,
			unknownRights
		};
	}
	const ACCESS_PRIVATE_SELECT_ITEMS = [{
		id: 'R',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_READ')
	}, {
		id: 'W',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_EDIT_DELETE')
	}, {
		id: 'D',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_DENIED')
	}];
	const ACCESS_PRIVATE_LEVEL_ACCESS_ITEMS = [{
		id: 'disk_access_read',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_VIEW')
	}, {
		id: 'disk_access_add',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_ADD')
	}, {
		id: 'disk_access_edit',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_EDIT_DELETE')
	}, {
		id: 'disk_access_full',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_FULL')
	}];
	const ACCESS_PRIVATE_LEVEL_ACCESS_ITEMS_SHORT = [{
		id: 'disk_access_read',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_VIEW')
	}, {
		id: 'disk_access_add',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_ADD')
	}, {
		id: 'disk_access_edit',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_EDIT_DELETE_SHORT')
	}, {
		id: 'disk_access_full',
		title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_FULL_SHORT')
	}];
	const TASK_WEIGHT = {
		disk_access_read: 2,
		disk_access_add: 3,
		disk_access_edit: 4,
		disk_access_full: 5
	};
	const DEFAULT_MAX_TASK_NAME = 'disk_access_full';
	const PREFERRED_DEFAULT_TASK_NAME = 'disk_access_edit';
	const SWITCHER_OPTIONS = {
		size: 'small',
		showStateTitle: false,
		useAirDesign: true
	};
	function buildAccessibleSwitcherOptions(labelId) {
		return {
			...SWITCHER_OPTIONS,
			accessible: true,
			ariaLabelledBy: labelId
		};
	}
	const TYPE_FILE_DOCUMENT = 4;
	const TYPE_FILE_BOARD = 12;
	const HELP_DESK_SLIDER_CODE_DESCRIPTION = '25483894';
	const ACCESS_PRIVATE_SELECT_FULL_TEXT = {
		'R': 'VIEW',
		'W': 'EDIT',
		'D': 'DENIED'
	};

	async function getAccessRights({
		objectId = null,
		uniqueCode = null
	}) {
		if (!objectId && !uniqueCode) {
			throw new Error('getAccessRights: objectId or uniqueCode is required');
		}
		const response = uniqueCode ? await main_core.ajax.runAction('disk.accessrights.getUnified', {
			data: {
				uniqueCode
			}
		}) : await main_core.ajax.runAction('disk.api.accessrights.get', {
			data: {
				objectId
			}
		});
		return response.data;
	}

	async function getAccessContact({
		objectId = null,
		uniqueCode = null
	}) {
		if (!objectId && !uniqueCode) {
			throw new Error('getAccessContact: objectId or uniqueCode is required');
		}
		const response = uniqueCode ? await main_core.ajax.runAction('disk.accessrights.getUnifiedAccessContact', {
			data: {
				uniqueCode
			}
		}) : await main_core.ajax.runAction('disk.api.accessrights.getAccessContact', {
			data: {
				objectId
			}
		});
		return response.data?.contact ?? null;
	}

	async function postAccessPublicRights({
		objectId = null,
		uniqueCode = null
	}, body) {
		if (!objectId && !uniqueCode) {
			throw new Error('postAccessPublicRights: objectId or uniqueCode is required');
		}
		const response = uniqueCode ? await main_core.ajax.runAction('disk.accessrights.setUnifiedPublicLinkRights', {
			getParameters: {
				uniqueCode
			},
			json: body
		}) : await main_core.ajax.runAction('disk.accessrights.setPublicLinkRights', {
			getParameters: {
				fileId: objectId
			},
			json: body
		});
		return response.data;
	}

	async function postAccessPrivateRights(objectId, payload) {
		if (!objectId) {
			throw new Error('getAccessRights: fileId is required');
		}
		const response = await main_core.ajax.runAction('disk.accessRights.set', {
			data: {
				objectId,
				...payload
			}
		});
		disk_sharingEvents.emitPrivateSharingChanged(Number(objectId));
		return response.data;
	}

	// @vue/component
	const AccessSelect = {
		name: 'AccessSelect',
		components: {
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			items: {
				type: Array,
				required: true
			},
			selectedId: {
				type: String,
				required: true
			},
			variant: {
				type: String,
				required: true
			} // 'public' | 'private'
		},
		emits: ['select'],
		data() {
			return {
				isMenuShown: false
			};
		},
		computed: {
			InputDesign: () => ui_system_input_vue.InputDesign,
			InputSize: () => ui_system_input_vue.InputSize,
			ariaLabel: () => main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_ACCESS_LEVEL'),
			rootClass() {
				return `access-${this.variant}-block__select`;
			},
			selectedItem() {
				return this.items.find(item => item.id === this.selectedId) ?? this.items[0];
			}
		},
		methods: {
			getMenuOptions() {
				return {
					bindElement: this.$refs.accessInput,
					closeOnItemClick: false,
					targetContainer: document.body,
					items: this.items.map(item => ({
						title: item.title,
						isSelected: item.id === this.selectedId,
						onClick: () => {
							this.$emit('select', item.id);
							this.isMenuShown = false;
						}
					}))
				};
			},
			openMenu() {
				if (!this.$refs.accessInput) {
					return;
				}
				this.isMenuShown = true;
			}
		},
		template: `
		<div :class="rootClass" ref="accessInput">
			<BInput
				:modelValue="selectedItem.title"
				dropdown
				clickable
				:active="isMenuShown"
				:size="InputSize.Md"
				:design="InputDesign.Primary"
				:ariaLabel="ariaLabel"
				@click="openMenu"
			/>
			<BMenu
				v-if="isMenuShown"
				:options="getMenuOptions()"
				@close="isMenuShown = false"
			/>
		</div>
	`
	};

	const ACCESS_DAY_MONTH_FORMAT = main_date.DateTimeFormat.getFormat('DAY_MONTH_FORMAT') || 'j F';
	const ACCESS_SHORT_DATE_FORMAT = main_date.DateTimeFormat.getFormat('SHORT_DATE_FORMAT') || 'd.m.Y';
	const ACCESS_SHORT_TIME_FORMAT = main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT') || 'H:i';
	function createAccessDate(value) {
		if (!Number.isFinite(value) || value <= 0) {
			return null;
		}
		const date = new Date(value * 1000);
		if (Number.isNaN(date.getTime())) {
			return null;
		}
		return date;
	}
	function formatAccessDate(value) {
		const date = createAccessDate(value);
		if (!date) {
			return '';
		}
		return main_date.DateTimeFormat.format(ACCESS_DAY_MONTH_FORMAT, date);
	}
	function formatAccessUntilForInput(value) {
		const date = createAccessDate(value);
		if (!date) {
			return '';
		}
		const isCurrentYear = date.getFullYear() === new Date().getFullYear();
		const dateFormat = isCurrentYear ? ACCESS_DAY_MONTH_FORMAT : ACCESS_SHORT_DATE_FORMAT;
		const formattedDate = main_date.DateTimeFormat.format(`${dateFormat} ${ACCESS_SHORT_TIME_FORMAT}`, date);
		return (main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_UNTIL') ?? '').replace('#DATE#', formattedDate);
	}

	const DATE_PICKER_EVENT_SELECT_CHANGE = 'onSelectChange';
	const DATE_PICKER_EVENT_BEFORE_SELECT = 'onBeforeSelect';
	const DATE_PICKER_EVENT_BEFORE_DAY_SELECT = 'onBeforeDaySelect';
	function createPickerDate(year, monthIndex = 0, day = 1, hours = 0, minutes = 0, seconds = 0, ms = 0) {
		const date = new Date(Date.UTC(year, monthIndex, day, hours, minutes, seconds, ms));
		if (year < 100 && year >= 0) {
			date.setUTCFullYear(year);
		}
		date.__utc = true;
		return date;
	}
	function createPickerDateFromTimestamp(value) {
		const date = new Date(value);
		if (Number.isNaN(date.getTime())) {
			return null;
		}
		return createPickerDate(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
	}

	// @vue/component
	const PublicAccessDateRange = {
		name: 'PublicAccessDateRange',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			BMenu: ui_system_menu_vue.BMenu,
			BInput: ui_system_input_vue.BInput
		},
		props: {
			modelValue: {
				type: [Number, Boolean],
				default: false
			}
		},
		emits: ['update:modelValue'],
		data() {
			return {
				isMenuShown: false,
				datePicker: null
			};
		},
		watch: {
			modelValue() {
				this.syncDatePickerValue();
			}
		},
		computed: {
			InputSize: () => ui_system_input_vue.InputSize,
			InputDesign: () => ui_system_input_vue.InputDesign,
			ariaLabel: () => main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_LABEL'),
			foreverTitle() {
				return main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_FOREVER_OPTION');
			},
			hasSelectedDate() {
				return this.isTimestampValue(this.modelValue);
			},
			displayValue() {
				if (!this.hasSelectedDate) {
					return this.foreverTitle;
				}
				const label = formatAccessUntilForInput(this.modelValue);
				return label || '';
			}
		},
		beforeUnmount() {
			this.destroyDatePicker();
		},
		methods: {
			isTimestampValue(value) {
				return Number.isFinite(value) && value > 0;
			},
			getDateFromModelValue() {
				if (!this.hasSelectedDate) {
					return null;
				}
				return createPickerDateFromTimestamp(this.modelValue * 1000);
			},
			getDateForPickerOpen() {
				const selectedDate = this.getDateFromModelValue();
				if (!(selectedDate instanceof Date)) {
					return null;
				}
				if (this.isTodayPickerDate(selectedDate)) {
					const selectedTimestamp = this.getTimestampFromSelectedDate(selectedDate);
					const nowTimestamp = Math.floor(Date.now() / 1000);
					if (selectedTimestamp !== false && selectedTimestamp > nowTimestamp) {
						return selectedDate;
					}
					const nextAvailableTodayTimestamp = this.getNextAvailableTodayTimestamp();
					return nextAvailableTodayTimestamp === false ? null : createPickerDateFromTimestamp(nextAvailableTodayTimestamp * 1000);
				}
				return this.getDateWithTime(selectedDate, this.getCurrentPickerDate());
			},
			getInputElement() {
				return this.$refs.dateInputWrap?.querySelector('input');
			},
			getTodayStart() {
				const today = new Date();
				return createPickerDate(today.getFullYear(), today.getMonth(), today.getDate());
			},
			getCurrentPickerDate() {
				const now = new Date();
				return createPickerDate(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
			},
			getDatePickerPresets() {
				return [{
					label: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_PRESET_1_HOUR'),
					value: () => ui_datePicker.addDate(this.getCurrentPickerDate(), 'hour', 1)
				}, {
					label: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_PRESET_24_HOURS'),
					value: () => ui_datePicker.addDate(this.getCurrentPickerDate(), 'hour', 24)
				}, {
					label: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_PRESET_3_DAYS'),
					value: () => ui_datePicker.addDate(this.getCurrentPickerDate(), 'day', 3)
				}, {
					label: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_PRESET_WEEK'),
					value: () => ui_datePicker.addDate(this.getCurrentPickerDate(), 'week', 1)
				}, {
					label: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_PRESET_MONTH'),
					value: () => ui_datePicker.addDate(this.getCurrentPickerDate(), 'month', 1)
				}];
			},
			formatTime(hours, minutes = 0) {
				return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
			},
			getRoundedDefaultTime() {
				const nextHour = new Date();
				nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
				return this.formatTime(nextHour.getHours(), nextHour.getMinutes());
			},
			getNextAvailableTodayTimestamp() {
				const now = new Date();
				const nextHour = new Date(now);
				nextHour.setHours(nextHour.getHours() + 1, 0, 0, 0);
				const isSameDay = nextHour.getFullYear() === now.getFullYear() && nextHour.getMonth() === now.getMonth() && nextHour.getDate() === now.getDate();
				return isSameDay ? Math.floor(nextHour.getTime() / 1000) : false;
			},
			getDateWithTime(date, timeSource) {
				if (!(date instanceof Date) || !(timeSource instanceof Date)) {
					return null;
				}
				return createPickerDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), timeSource.getUTCHours(), timeSource.getUTCMinutes(), timeSource.getUTCSeconds());
			},
			getTimestampFromSelectedDate(date) {
				if (!(date instanceof Date)) {
					return false;
				}
				const localDate = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds());
				const timestamp = Math.floor(localDate.getTime() / 1000);
				return timestamp > 0 ? timestamp : false;
			},
			isSamePickerDay(firstDate, secondDate) {
				return firstDate.getUTCFullYear() === secondDate.getUTCFullYear() && firstDate.getUTCMonth() === secondDate.getUTCMonth() && firstDate.getUTCDate() === secondDate.getUTCDate();
			},
			isTodayPickerDate(date) {
				const today = new Date();
				return date.getUTCFullYear() === today.getFullYear() && date.getUTCMonth() === today.getMonth() && date.getUTCDate() === today.getDate();
			},
			initDatePicker(selectedDate = null) {
				const input = this.getInputElement();
				if (this.datePicker || !input) {
					return;
				}
				const todayStart = this.getTodayStart();
				this.datePicker = ui_vue3.markRaw(new ui_datePicker.DatePicker({
					targetNode: input,
					selectionMode: 'single',
					defaultTime: this.getRoundedDefaultTime(),
					enableTime: true,
					autoHide: true,
					minDate: todayStart,
					presets: this.getDatePickerPresets(),
					dayColors: [{
						matcher: date => {
							const compareDate = createPickerDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
							return compareDate < todayStart;
						},
						textColor: '#A6ABB8',
						bgColor: 'transparent'
					}],
					popupOptions: {
						bindOptions: {
							position: 'top',
							forceBindPosition: true,
							forceTop: true
						},
						offsetTop: 5
					},
					events: {
						[DATE_PICKER_EVENT_SELECT_CHANGE]: event => this.handleDateChange(event),
						[DATE_PICKER_EVENT_BEFORE_DAY_SELECT]: event => this.handleBeforeDaySelect(event),
						[DATE_PICKER_EVENT_BEFORE_SELECT]: event => this.handleBeforeSelect(event)
					}
				}));
				if (selectedDate instanceof Date) {
					this.datePicker.selectDate(selectedDate, {
						updateInputs: false,
						emitEvents: false,
						render: true
					});
				}
			},
			destroyDatePicker() {
				if (!this.datePicker) {
					return;
				}
				this.datePicker.destroy();
				this.datePicker = null;
			},
			getMenuOptions() {
				const foreverTitle = main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_FOREVER_OPTION');
				const selectTitle = main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_SELECT_OPEN');
				const isDateSelected = this.hasSelectedDate;
				const isForeverSelected = !isDateSelected;
				const bindElement = this.$refs.dateInputWrap ?? this.getInputElement();
				return {
					bindElement,
					closeOnItemClick: false,
					targetContainer: document.body,
					items: [{
						title: foreverTitle,
						isSelected: isForeverSelected,
						onClick: () => {
							this.selectForever();
							this.isMenuShown = false;
						}
					}, {
						title: selectTitle,
						isSelected: isDateSelected,
						onClick: () => {
							this.isMenuShown = false;
							this.openDatePicker();
						}
					}]
				};
			},
			openMenu() {
				if (!this.getInputElement()) {
					return;
				}
				if (this.datePicker?.isOpen()) {
					this.datePicker.hide();
				}
				this.isMenuShown = true;
			},
			selectForever() {
				if (this.datePicker) {
					this.datePicker.deselectAll({
						updateInputs: false,
						emitEvents: false,
						render: true
					});
				}
				this.$emit('update:modelValue', false);
			},
			syncDatePickerValue() {
				if (!this.datePicker) {
					return;
				}
				const selectedDate = this.getDateFromModelValue();
				const currentDate = this.datePicker.getSelectedDate();
				if (!selectedDate) {
					if (currentDate) {
						this.datePicker.deselectAll({
							updateInputs: false,
							emitEvents: false,
							render: true
						});
					}
					return;
				}
				if (currentDate && currentDate.getTime() === selectedDate.getTime()) {
					return;
				}
				this.datePicker.selectDate(selectedDate, {
					updateInputs: false,
					emitEvents: false,
					render: true
				});
			},
			openDatePicker() {
				const selectedDate = this.getDateForPickerOpen();
				this.destroyDatePicker();
				this.initDatePicker(selectedDate);
				if (!this.datePicker) {
					return;
				}
				this.datePicker.setDefaultTime(this.getRoundedDefaultTime());
				this.$nextTick(() => {
					if (this.datePicker) {
						this.datePicker.getPopup().show();
					}
				});
			},
			handleDateChange(event) {
				const date = event.getTarget().getSelectedDate();
				const value = this.getTimestampFromSelectedDate(date);
				if (value === false) {
					return;
				}
				this.$emit('update:modelValue', value);
			},
			handleBeforeDaySelect(event) {
				if (!this.datePicker) {
					return;
				}
				const {
					date
				} = event.getData();
				const currentDate = this.datePicker.getSelectedDate();
				if (!(date instanceof Date) || !(currentDate instanceof Date)) {
					return;
				}
				if (this.isSamePickerDay(currentDate, date) || !this.isTodayPickerDate(date)) {
					return;
				}
				const dateWithCurrentTime = this.getDateWithTime(date, currentDate);
				const selectedTimestamp = this.getTimestampFromSelectedDate(dateWithCurrentTime);
				if (selectedTimestamp === false || selectedTimestamp > Math.floor(Date.now() / 1000)) {
					return;
				}
				const nextAvailableTodayTimestamp = this.getNextAvailableTodayTimestamp();
				if (nextAvailableTodayTimestamp === false) {
					event.preventDefault();
					return;
				}
				const nextAvailableToday = new Date(nextAvailableTodayTimestamp * 1000);
				this.datePicker.setDefaultTime(this.formatTime(nextAvailableToday.getHours(), nextAvailableToday.getMinutes()));
				this.datePicker.deselectAll({
					updateInputs: false,
					emitEvents: false,
					render: false
				});
			},
			handleBeforeSelect(event) {
				const {
					date
				} = event.getData();
				if (!(date instanceof Date)) {
					return;
				}
				const selectedTimestamp = this.getTimestampFromSelectedDate(date);
				if (selectedTimestamp !== false && selectedTimestamp <= Math.floor(Date.now() / 1000)) {
					event.preventDefault();
				}
			}
		},
		template: `
		<div class="access-public-block__date-picker-wrapper">
			<TextSm
				tag="div"
				className="access-public-block__date-picker-label"
			>
				${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_LABEL')}
			</TextSm>
			<div class="access-public-block__input-date-picker" ref="dateInputWrap">
				<BInput
					:modelValue="displayValue"
					readonly
					clickable
					dropdown
					:stretched="true"
					:size="InputSize.Md"
					:design="InputDesign.Primary"
					:active="isMenuShown"
					:ariaLabel="ariaLabel"
					placeholder="${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_DATE_PICKER_PLACEHOLDER')}"
					@click="openMenu"
				/>
			</div>
			<BMenu
				v-if="isMenuShown"
				:options="getMenuOptions()"
				@close="isMenuShown = false"
			/>
		</div>
	`
	};

	const helpDesk = (sliderCode, widthCode = false) => {
		if (!sliderCode) {
			return;
		}
		if (widthCode) {
			const Helper = main_core.Reflection.getClass('top.BX.Helper');
			if (Helper) {
				Helper.show(`redirect=detail&code=${sliderCode}`);
			}
			return;
		}
		const InfoHelper = main_core.Reflection.getClass('top.BX.UI.InfoHelper') || main_core.Reflection.getClass('BX.UI.InfoHelper');
		if (InfoHelper) {
			InfoHelper.show(sliderCode);
		}
	};

	// @vue/component

	// an empty suffix means the access carries no restriction to tell about
	function getRestrictionSuffix(accessDate, isPassword) {
		if (!accessDate) {
			return isPassword ? '_WITH_PASSWORD' : '';
		}
		return isPassword ? '_WITH_UNTIL_AND_PASSWORD' : '_WITH_UNTIL';
	}
	const PublicAccessDescription = {
		name: 'PublicAccessDescription',
		components: {
			TextXl: ui_system_typography_vue.TextXl
		},
		props: {
			selectedAccessId: {
				type: String,
				required: true
			},
			entityType: {
				type: String,
				default: 'FILE'
			},
			isActive: {
				type: Boolean,
				required: true
			},
			isFullSettings: {
				type: Boolean,
				required: true
			},
			accessEndDate: {
				type: [Number, Boolean],
				required: true
			},
			isPassword: {
				type: Boolean,
				required: true
			},
			isSettingsBlocked: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			publicDescriptionText() {
				if (!this.isActive) {
					return main_core.Loc.getMessage(`DISK_SHARING_ACCESS_POPUP_DEFAULT_PUBLIC_DESCRIPTION_${this.entityType}`);
				}
				if (this.isFullSettings) {
					return main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_SELECT_ACCESS_PUBLIC_USERS');
				}
				const rights = this.selectedAccessId === 'read' ? 'VIEW' : 'EDIT';
				const baseMessageId = `DISK_SHARING_ACCESS_POPUP_ACTIVE_${rights}_PUBLIC_DESCRIPTION_${this.entityType}`;
				const accessDate = formatAccessDate(this.accessEndDate);
				const suffix = getRestrictionSuffix(accessDate, this.isPassword);
				if (suffix === '') {
					return main_core.Loc.getMessage(baseMessageId);
				}
				const text = main_core.Loc.getMessage(`${baseMessageId}${suffix}`, {
					'#DATE#': accessDate
				});

				// a restriction phrase missing from the locale must not hide the description itself
				return text || main_core.Loc.getMessage(baseMessageId);
			}
		},
		methods: {
			openHelpDesk() {
				helpDesk(HELP_DESK_SLIDER_CODE_DESCRIPTION, true);
			},
			onToggleSettings() {
				if (this.isSettingsBlocked) {
					this.$emit('blockedSettings');
					return;
				}
				this.$emit('toggleSettings');
			}
		},
		emits: ['toggleSettings', 'blockedSettings'],
		template: `
		<div class="access-public-block__description">
			<TextXl
				tag="p"
				className="access-public-block__description-text"
				data-testid="disk-sharing-access-public-description"
			>
				{{ publicDescriptionText }}
			</TextXl>
		</div>
		<button
			v-if="isActive && !isFullSettings"
			type="button"
			@click="onToggleSettings"
			class="access-public-block__open-settings"
			data-testid="disk-sharing-access-public-settings-toggle"
			:class="{ 'access-public-block__open-settings--disabled': isSettingsBlocked }"
			:aria-disabled="isSettingsBlocked"
		>
			${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_CHANGE_BUTTON')}
		</button>
		<button
			v-if="isFullSettings"
			type="button"
			@click="openHelpDesk"
			class="access-public-block__open-aside-popup"
			data-testid="disk-sharing-access-public-details"
		>
			${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_DETAILS_BUTTON')}
		</button>
	`
	};

	// @vue/component
	const PublicAccessFooter = {
		name: 'PublicAccessFooter',
		components: {
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			isDownload: {
				type: Boolean,
				required: true
			},
			isSaving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:isDownload'],
		data() {
			return {
				downloadCheckboxId: `disk-sharing-public-download-checkbox-${main_core.Text.getRandom()}`
			};
		},
		methods: {
			onToggle(event) {
				this.$emit('update:isDownload', event.target.checked);
			}
		},
		template: `
		<div class="access-public-block__footer">
			<div class="ui-ctl ui-ctl-checkbox ui-ctl-xs access-public-block__download-wrapper">
				<input
					class="ui-ctl-element"
					type="checkbox"
					:id="downloadCheckboxId"
					data-testid="disk-sharing-public-download-checkbox"
					:checked="isDownload"
					:disabled="isSaving"
					@change="onToggle"
				>
				<TextSm
					tag="label"
					:for="downloadCheckboxId"
					className="access-public-block__download-label"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_CHECKOUT_DOWNLOAD_ACTION')}
				</TextSm>
			</div>
		</div>
	`
	};

	// @vue/component
	const PublicAccessHeader = {
		name: 'PublicAccessHeader',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher,
			TextXl: ui_system_typography_vue.TextXl
		},
		props: {
			isActive: {
				type: Boolean,
				required: true
			},
			isDisabled: {
				type: Boolean,
				default: false
			},
			isToggleBlocked: {
				type: Boolean,
				default: false
			}
		},
		emits: ['toggle', 'blockedToggle'],
		data() {
			const titleId = `disk-sharing-public-access-title-${main_core.Text.getRandom()}`;
			return {
				titleId,
				switcherOptions: buildAccessibleSwitcherOptions(titleId)
			};
		},
		methods: {
			handleToggle(value) {
				// the wrapper has already rolled the widget back to isActive, so a blocked
				// attempt only has to leave isActive untouched upstream
				if (this.isToggleBlocked) {
					this.$emit('blockedToggle', value);
					return;
				}
				this.$emit('toggle', value);
			}
		},
		template: `
		<div class="access-public-block__header">
			<Switcher
				class="access-public-block__switcher"
				data-testid="disk-sharing-access-public-switcher"
				:isChecked="isActive"
				:isDisabled="isDisabled"
				:options="switcherOptions"
				@check="handleToggle(true)"
				@uncheck="handleToggle(false)"
			/>
			<TextXl
				tag="div"
				:id="titleId"
				className="access-public-block__title"
			>
				${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_SWITCHER_ACTION')}
			</TextXl>
		</div>
	`
	};

	// @vue/component
	const PublicAccessPassword = {
		name: 'PublicAccessPassword',
		components: {
			BInput: ui_system_input_vue.BInput,
			TextSm: ui_system_typography_vue.TextSm,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			PasswordField: ui_system_input_vue.PasswordField,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			isPassword: {
				type: Boolean,
				required: true
			},
			hasSavedPassword: {
				type: Boolean,
				default: false
			},
			password: {
				type: String,
				default: ''
			},
			isSaving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:isPassword', 'update:password', 'save'],
		data() {
			return {
				isPasswordStubCleared: false,
				passwordFieldKey: 0,
				passwordCheckboxId: `disk-sharing-public-password-checkbox-${main_core.Text.getRandom()}`,
				passwordWarningId: `disk-sharing-public-password-warning-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			InputDesign: () => ui_system_input_vue.InputDesign,
			InputSize: () => ui_system_input_vue.InputSize,
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			passwordPlaceholder: () => main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_PLACEHOLDER'),
			passwordAriaLabel: () => main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_FIELD'),
			hasPasswordWarning() {
				return this.password.length > 0;
			},
			isSaveDisabled() {
				return this.isSaving || this.password.trim().length < 8;
			},
			showPasswordStub() {
				return this.hasSavedPassword && this.password.length === 0 && !this.isPasswordStubCleared;
			}
		},
		watch: {
			showPasswordStub(next) {
				if (next) {
					// recreate the field to reset its inner "password visible" state
					this.passwordFieldKey++;
				}
			},
			hasSavedPassword(next) {
				if (next) {
					this.isPasswordStubCleared = false;
				}
			},
			isPassword(next) {
				if (!next) {
					this.isPasswordStubCleared = false;
				}
			},
			isSaving(next, prev) {
				if (!prev || next || !this.hasSavedPassword || this.password.length > 0) {
					return;
				}
				this.isPasswordStubCleared = false;
			}
		},
		mounted() {
			this.syncPasswordDescription();
			this.syncPasswordToggle();
		},
		updated() {
			this.syncPasswordDescription();
			this.syncPasswordToggle();
		},
		methods: {
			syncPasswordToggle() {
				// PasswordField has no prop to disable its show/hide button alone
				const toggle = this.$refs.passwordInputWrap?.querySelector('button');
				if (toggle) {
					toggle.disabled = this.showPasswordStub;
				}
			},
			syncPasswordDescription() {
				// PasswordField has no prop for aria-describedby of its inner input
				const input = this.$refs.passwordInputWrap?.querySelector('input');
				if (!input) {
					return;
				}
				if (this.hasPasswordWarning) {
					input.setAttribute('aria-describedby', this.passwordWarningId);
				} else {
					input.removeAttribute('aria-describedby');
				}
			},
			onToggle(event) {
				if (this.isSaving) {
					return;
				}
				this.$emit('update:isPassword', event.target.checked);
			},
			onPasswordChange(value) {
				this.isPasswordStubCleared = true;
				this.$emit('update:password', value);
			},
			onPasswordFocus() {
				this.isPasswordStubCleared = true;
			},
			onSave() {
				if (this.isSaveDisabled) {
					return;
				}
				this.$emit('save');
			}
		},
		template: `
		<div class="access-public-block__password-wrapper">
			<div class="ui-ctl ui-ctl-checkbox ui-ctl-xs access-public-block__password-checkbox">
				<input
					class="ui-ctl-element"
					type="checkbox"
					:id="passwordCheckboxId"
					:checked="isPassword"
					:disabled="isSaving"
					data-testid="disk-sharing-access-public-password-toggle"
					@change="onToggle"
				>
				<TextSm
					tag="label"
					:for="passwordCheckboxId"
					data-testid="disk-sharing-access-public-password-label"
					className="access-public-block__password-label"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_SET_PASSWORD')}
				</TextSm>
			</div>
			<div class="access-public-block__save-wrapper" v-if="isPassword">
				<div class="access-public-block__save-container">
					<div class="access-public-block__password-unput-wrapper" ref="passwordInputWrap">
						<span
							v-if="showPasswordStub"
							class="access-public-block__password-stub"
							aria-hidden="true"
						>
							••••••••
						</span>
						<PasswordField
							:key="passwordFieldKey"
							:modelValue="password"
							@update:modelValue="onPasswordChange"
							@focus="onPasswordFocus"
							type="password"
							:size="InputSize.Md"
							:design="InputDesign.Primary"
							:stretched="true"
							:disabled="isSaving"
							:placeholder="showPasswordStub ? '' : passwordPlaceholder"
							:ariaLabel="passwordAriaLabel"
							data-testid="disk-sharing-access-public-password-input"
						/>
					</div>
					<UiButton
						text="${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_SAVE_BUTTON')}"
						:dataset="{ testid: 'disk-sharing-access-public-password-save' }"
						:disabled="isSaveDisabled"
						:loading="isSaving"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.OUTLINE_ACCENT_2"
						@click="onSave"
					/>
				</div>
				<Text2Xs
					tag="span"
					:id="passwordWarningId"
					className="access-public-block__password-warning"
					v-if="hasPasswordWarning"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_PASSWORD_LABEL')}
				</Text2Xs>
			</div>
		</div>
	`
	};

	const COPY_SUCCESS_TIMEOUT = 2000;

	// @vue/component
	const AccessCopyLink = {
		name: 'AccessCopyLink',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			link: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				isCopying: false,
				isCopied: false,
				resetCopiedStateTimeout: null
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize,
			Outline: () => ui_iconSet_api_vue.Outline,
			buttonText() {
				return this.isCopied ? main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_COPY_LINK_BUTTON_SUCCESS') : main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_COPY_LINK_BUTTON');
			},
			buttonStyle() {
				return this.isCopied ? ui_vue3_components_button.AirButtonStyle.FILLED_SUCCESS : ui_vue3_components_button.AirButtonStyle.FILLED;
			},
			toggleIcon() {
				if (this.isCopied) {
					return ui_iconSet_api_vue.Outline.CHECK_M;
				}
				return ui_iconSet_api_vue.Outline.LINK;
			}
		},
		beforeUnmount() {
			clearTimeout(this.resetCopiedStateTimeout);
		},
		methods: {
			async onClick() {
				if (this.isCopying) {
					return;
				}
				this.isCopying = true;
				try {
					await this.copyToClipboard(this.link);
					this.setCopiedState();
				} catch (error) {
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_COPY_ERROR_MESSAGE');
					console.error('AccessCopyLink: copy failed', error);
				} finally {
					this.isCopying = false;
				}
			},
			setCopiedState() {
				this.isCopied = true;
				announce('DISK_SHARING_ACCESS_POPUP_COPY_LINK_BUTTON_SUCCESS');
				clearTimeout(this.resetCopiedStateTimeout);
				this.resetCopiedStateTimeout = setTimeout(() => {
					this.isCopied = false;
					this.resetCopiedStateTimeout = null;
				}, COPY_SUCCESS_TIMEOUT);
			},
			async copyToClipboard(textToCopy) {
				if (!main_core.Type.isStringFilled(textToCopy)) {
					throw new Error('Link is empty');
				}
				let clipboardError = null;
				if (window.isSecureContext && navigator.clipboard?.writeText) {
					try {
						await navigator.clipboard.writeText(textToCopy);
						return;
					} catch (error) {
						clipboardError = error;
					}
				}
				try {
					this.copyToClipboardFallback(textToCopy);
				} catch (error) {
					throw clipboardError ?? error;
				}
			},
			copyToClipboardFallback(textToCopy) {
				const textArea = document.createElement('textarea');
				const activeElement = document.activeElement;
				const selection = window.getSelection();
				const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
				textArea.value = textToCopy;
				textArea.setAttribute('readonly', '');
				main_core.Dom.style(textArea, 'position', 'fixed');
				main_core.Dom.style(textArea, 'top', '-9999px');
				main_core.Dom.style(textArea, 'left', '-9999px');
				main_core.Dom.style(textArea, 'opacity', '0');
				main_core.Dom.append(textArea, document.body);
				textArea.focus();
				textArea.select();
				textArea.setSelectionRange(0, textArea.value.length);
				let isCopied = false;
				try {
					isCopied = document.execCommand('copy');
				} finally {
					main_core.Dom.remove(textArea);
					if (selection) {
						selection.removeAllRanges();
						if (range) {
							selection.addRange(range);
						}
					}
					if (activeElement instanceof HTMLElement) {
						activeElement.focus();
					}
				}
				if (!isCopied) {
					throw new Error('Fallback copy failed');
				}
			}
		},
		template: `
		<UiButton
			:text="buttonText"
			:dataset="{ testid: 'disk-sharing-access-copy-link' }"
			:leftIcon="toggleIcon"
			:size="ButtonSize.MEDIUM"
			:style="buttonStyle"
			:loading="isCopying"
			@click="onClick"
		/>
	`
	};

	const extensionSettings$1 = main_core.Extension.getSettings('disk.sharing-access-popup');
	const externalLinkDisableReasons = extensionSettings$1.get('externalLinkDisableReasons', {});
	const limitSliders$1 = extensionSettings$1.get('limitSliders', {});
	const SAVE_ACCESS_END_DATE_DELAY = 400;

	// @vue/component
	const SharingAccessPublicSettings = {
		name: 'SharingAccessPublicSettings',
		components: {
			PublicAccessHeader,
			PublicAccessDescription,
			PublicAccessSelect: AccessSelect,
			PublicAccessDateRange,
			PublicAccessPassword,
			PublicAccessFooter,
			AccessCopyLink
		},
		props: {
			accessRights: {
				type: Object,
				default: null
			},
			objectId: {
				type: [Number, String],
				default: null
			},
			uniqueCode: {
				type: String,
				default: null
			},
			entityType: {
				type: String,
				default: 'FILE'
			},
			// called directly instead of an event: saving may outlive the block on a tab switch
			applyPublicLink: {
				type: Function,
				required: true
			},
			// its fields are set here and not reassigned: the block is destroyed on a tab switch, and what a
			// saving in flight blocks has to be back with the tab
			savingState: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				isActivePublicLink: false,
				isFullSettings: false,
				selectedAccessId: 'read',
				isPassword: false,
				publicPassword: '',
				isDownload: true,
				accessEndDate: false
			};
		},
		computed: {
			publicLink() {
				return this.accessRights?.publicLink ?? null;
			},
			getPublicLink() {
				return this.publicLink?.link ?? '';
			},
			isCopyLinkHiddenByDisableReason() {
				return [externalLinkDisableReasons.option, externalLinkDisableReasons.feature, externalLinkDisableReasons.objectOption].includes(this.publicLinkDisabledReason);
			},
			visibleCopyLink() {
				return this.isActivePublicLink && main_core.Type.isStringFilled(this.getPublicLink) && !this.isCopyLinkHiddenByDisableReason;
			},
			hasSavedPassword() {
				return Boolean(this.publicLink?.password);
			},
			publicLinkDisabledReason() {
				return this.publicLink?.disableReason ?? this.publicLink?.disabledReason ?? null;
			},
			isPublicLinkBlockedByPolicy() {
				return Boolean(this.publicLinkDisabledReason);
			},
			canEditPublicLinkSettings() {
				return this.publicLink?.canEditSettings !== false;
			},
			isPublicLinkSettingsBlocked() {
				return this.isPublicLinkBlockedByPolicy || !this.canEditPublicLinkSettings;
			},
			accessItems() {
				const publicLink = this.publicLink;
				if (!publicLink?.enabled) {
					return [];
				}
				return buildPublicAccessItems(publicLink.rightsList).items;
			},
			hasEmptyAccessItems() {
				return this.isActivePublicLink && this.isFullSettings && this.accessItems.length === 0;
			}
		},
		watch: {
			accessRights: {
				immediate: true,
				handler(next) {
					this.syncPublicLink(next);
					this.syncAccessRights(next);
					this.syncAccessEndDate(next);
					this.syncIsDownload(next);
					this.syncPassword(next);
				}
			},
			isActivePublicLink(next) {
				if (!next) {
					this.isFullSettings = false;
					this.publicPassword = '';
				}
			}
		},
		// the timer is held by hand and outside data(): a debounce of main.core cannot be stopped, and a save
		// the user has already asked for has to be sent off when the tab goes away
		created() {
			this.accessEndDateSaveTimer = null;
			this.accessEndDateSave = null;
		},
		beforeUnmount() {
			this.flushAccessEndDateSave();
		},
		methods: {
			getTarget() {
				return {
					objectId: this.objectId,
					uniqueCode: this.uniqueCode
				};
			},
			showSettings() {
				if (!this.isFullSettings && this.isPublicLinkSettingsBlocked) {
					this.handleBlockedPublicLinkSettings();
					return;
				}
				this.isFullSettings = !this.isFullSettings;
			},
			getTariffSliderCode() {
				return limitSliders$1.externalLinkFileTariff;
			},
			openPublicLinkDetails() {
				helpDesk(this.getTariffSliderCode());
			},
			handleBlockedPublicLink(reason = this.publicLinkDisabledReason) {
				if (!reason) {
					return;
				}
				if (reason === externalLinkDisableReasons.feature) {
					helpDesk(this.getTariffSliderCode());
					return;
				}
				if (reason === externalLinkDisableReasons.option || reason === externalLinkDisableReasons.objectOption) {
					return;
				}
				notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
			},
			handleBlockedPublicLinkSettings() {
				if (!this.canEditPublicLinkSettings) {
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_PUBLIC_LINK_EDIT_SETTINGS_DENIED');
					return;
				}
				if (this.isPublicLinkBlockedByPolicy) {
					this.handleBlockedPublicLink();
					return;
				}
				notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_PUBLIC_LINK_EDIT_DENIED');
			},
			onBlockedToggleAttempt() {
				this.handleBlockedPublicLink();
			},
			syncPublicLink(next) {
				const enabled = next?.publicLink?.enabled ?? false;
				this.isActivePublicLink = enabled;
			},
			async onTogglePublicLink(value) {
				if (this.savingState.publicLink) {
					return;
				}
				if (this.isPublicLinkBlockedByPolicy) {
					this.handleBlockedPublicLink();
					return;
				}
				const prev = this.isActivePublicLink;
				this.isActivePublicLink = value;
				this.savingState.publicLink = true;
				try {
					const publicLink = await postAccessPublicRights(this.getTarget(), {
						enabled: value
					});
					this.applyPublicLink(publicLink);
				} catch {
					this.isActivePublicLink = prev;
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				} finally {
					this.savingState.publicLink = false;
				}
			},
			syncAccessRights(next) {
				const publicLink = next?.publicLink;
				if (!publicLink?.enabled) {
					this.selectedAccessId = 'read';
					return;
				}
				const {
					items,
					unknownRights
				} = buildPublicAccessItems(publicLink.rightsList);
				if (unknownRights.length > 0) {
					console.warn('[disk.sharing-access-popup] Unknown public rights codes:', unknownRights);
				}
				if (items.length === 0) {
					this.selectedAccessId = '';
					return;
				}
				const rights = publicLink.rights;
				const currentSelectedExists = items.some(item => item.id === this.selectedAccessId);
				const rightsExists = rights && items.some(item => item.id === rights);
				if (rightsExists) {
					this.selectedAccessId = rights;
					return;
				}
				if (currentSelectedExists) {
					return;
				}
				this.selectedAccessId = items[0].id;
			},
			async onAccessRights(next) {
				if (this.savingState.accessRights || this.savingState.publicLink) {
					return;
				}
				if (!this.isActivePublicLink) {
					return;
				}
				if (this.isPublicLinkSettingsBlocked) {
					this.handleBlockedPublicLinkSettings();
					return;
				}
				const prev = this.selectedAccessId;
				this.selectedAccessId = next;
				this.savingState.accessRights = true;
				try {
					const publicLink = await postAccessPublicRights(this.getTarget(), {
						enabled: this.isActivePublicLink,
						rights: next
					});
					this.applyPublicLink(publicLink);
				} catch {
					this.selectedAccessId = prev;
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				} finally {
					this.savingState.accessRights = false;
				}
			},
			syncPassword(next) {
				this.isPassword = Boolean(next?.publicLink?.password);
				if (!this.isPassword) {
					this.publicPassword = '';
				}
			},
			normalizeAccessEndDate(value) {
				return Number.isFinite(value) && value > 0 ? Math.floor(value) : false;
			},
			getPersistedAccessEndDate() {
				return this.normalizeAccessEndDate(this.publicLink?.publicLinkTtl);
			},
			async onPasswordToggle(value) {
				if (this.savingState.password || this.savingState.publicLink || !this.isActivePublicLink) {
					return;
				}
				if (this.isPublicLinkSettingsBlocked) {
					this.handleBlockedPublicLinkSettings();
					return;
				}
				const hadSavedPassword = this.hasSavedPassword;
				if (value) {
					this.isPassword = true;
					return;
				}
				this.publicPassword = '';
				if (!hadSavedPassword) {
					this.isPassword = false;
					return;
				}
				this.savingState.password = true;
				try {
					const publicLink = await postAccessPublicRights(this.getTarget(), {
						enabled: this.isActivePublicLink,
						newPassword: false
					});
					this.applyPublicLink(publicLink);
					this.isPassword = false;
				} catch {
					this.isPassword = true;
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				} finally {
					this.savingState.password = false;
				}
			},
			async savePublicPassword() {
				const password = this.publicPassword.trim();
				if (password.length < 8 || this.savingState.password || !this.isActivePublicLink) {
					return;
				}
				if (this.isPublicLinkSettingsBlocked) {
					this.handleBlockedPublicLinkSettings();
					return;
				}
				this.savingState.password = true;
				try {
					const publicLink = await postAccessPublicRights(this.getTarget(), {
						enabled: this.isActivePublicLink,
						newPassword: password
					});
					this.applyPublicLink(publicLink);
					this.isPassword = true;
					this.publicPassword = '';
				} catch {
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				} finally {
					this.savingState.password = false;
				}
			},
			syncAccessEndDate(next) {
				this.accessEndDate = this.normalizeAccessEndDate(next?.publicLink?.publicLinkTtl);
			},
			onAccessEndDateChange(value) {
				if (!this.isActivePublicLink || this.savingState.publicLink) {
					return;
				}
				if (this.isPublicLinkSettingsBlocked) {
					this.handleBlockedPublicLinkSettings();
					return;
				}
				const nextValue = this.normalizeAccessEndDate(value);
				if (nextValue === this.accessEndDate) {
					return;
				}
				const previousValue = this.getPersistedAccessEndDate();
				this.accessEndDate = nextValue;
				this.scheduleAccessEndDateSave(nextValue, previousValue);
			},
			scheduleAccessEndDateSave(value, previousValue) {
				clearTimeout(this.accessEndDateSaveTimer);
				this.accessEndDateSave = {
					value,
					previousValue
				};
				this.accessEndDateSaveTimer = setTimeout(() => this.flushAccessEndDateSave(), SAVE_ACCESS_END_DATE_DELAY);
			},
			// the save waiting for the timer is sent off, never dropped: the date is a change of the user
			flushAccessEndDateSave() {
				const scheduled = this.accessEndDateSave;
				clearTimeout(this.accessEndDateSaveTimer);
				this.accessEndDateSaveTimer = null;
				this.accessEndDateSave = null;
				if (scheduled) {
					void this.saveAccessEndDate(scheduled.value, scheduled.previousValue);
				}
			},
			async saveAccessEndDate(value, previousValue = this.getPersistedAccessEndDate()) {
				const publicLinkTtl = this.normalizeAccessEndDate(value);
				try {
					const publicLink = await postAccessPublicRights(this.getTarget(), {
						enabled: this.isActivePublicLink,
						publicLinkTtl
					});
					this.applyPublicLink(publicLink);
				} catch {
					this.accessEndDate = previousValue;
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				}
			},
			syncIsDownload(next) {
				this.isDownload = next?.publicLink?.canDownloadWithReadAccess ?? true;
			},
			saveDownloadSetting(value) {
				return postAccessPublicRights(this.getTarget(), {
					enabled: this.isActivePublicLink,
					canDownloadWithReadAccess: value
				});
			},
			async onToggleDownload(value) {
				if (this.savingState.download || this.savingState.publicLink || !this.isActivePublicLink) {
					return;
				}
				if (this.isPublicLinkSettingsBlocked) {
					this.handleBlockedPublicLinkSettings();
					return;
				}
				const prev = this.isDownload;
				if (value === prev) {
					return;
				}
				this.isDownload = value;
				this.savingState.download = true;
				try {
					const publicLink = await this.saveDownloadSetting(value);
					this.applyPublicLink(publicLink);
				} catch {
					this.isDownload = prev;
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				} finally {
					this.savingState.download = false;
				}
			}
		},
		template: `
		<div>
			<div class="access-public-block__wrapper" data-testid="disk-sharing-access-public-block">
				<PublicAccessHeader
					:isActive="isActivePublicLink"
					:isDisabled="savingState.publicLink"
					:isToggleBlocked="isPublicLinkBlockedByPolicy"
					@toggle="onTogglePublicLink"
					@blockedToggle="onBlockedToggleAttempt"
				/>
				<div
					class="access-public-block__main"
					:class="{ 'access-public-block__main--filtered': !isActivePublicLink }"
					data-testid="disk-sharing-access-public-main"
				>
					<PublicAccessDescription
						:selectedAccessId="selectedAccessId"
						:entityType="entityType"
						:isActive="isActivePublicLink"
						:isFullSettings="isFullSettings"
						:accessEndDate="accessEndDate"
						:isPassword="hasSavedPassword"
						:isSettingsBlocked="isPublicLinkSettingsBlocked"
						@toggleSettings="showSettings"
						@blockedSettings="handleBlockedPublicLinkSettings"
					/>
					<div
						v-if="isActivePublicLink && isFullSettings"
						class="access-public-block__inputs"
						data-testid="disk-sharing-access-public-extended-settings"
					>
						<PublicAccessSelect
							v-if="accessItems.length > 0"
							:items="accessItems"
							:selectedId="selectedAccessId"
							variant="public"
							data-testid="disk-sharing-access-public-rights"
							@select="onAccessRights"
						/>
						<div v-if="hasEmptyAccessItems">
							${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_ACCESS_EMPTY')}
						</div>
						<PublicAccessDateRange
							:modelValue="accessEndDate"
							data-testid="disk-sharing-access-public-ttl"
							@update:modelValue="onAccessEndDateChange"
						/>
						<PublicAccessPassword
							:isPassword="isPassword"
							:hasSavedPassword="hasSavedPassword"
							:password="publicPassword"
							:isSaving="savingState.password"
							@update:isPassword="onPasswordToggle"
							@update:password="publicPassword = $event"
							@save="savePublicPassword"
						/>
					</div>
				</div>
				<PublicAccessFooter
					v-if="isActivePublicLink && isFullSettings && selectedAccessId === 'read'"
					:isDownload="isDownload"
					:isSaving="savingState.download"
					@update:isDownload="onToggleDownload"
				/>
			</div>
			<div v-if="visibleCopyLink" class="access-public-block__copy-link-wrapper">
				<AccessCopyLink :link="getPublicLink" />
			</div>
		</div>
	`
	};

	function getSelectorItemByAccessCode(accessCode) {
		const value = String(accessCode);
		if (value.startsWith('U')) {
			return ['user', value.slice(1)];
		}
		if (value.startsWith('SG')) {
			return ['project', value.slice(2)];
		}
		if (value.startsWith('DR')) {
			return ['department', value.slice(2)];
		}
		return null;
	}

	// The project provider keeps the workgroup avatar preset in the same `avatar` field as an
	// uploaded image (Socialnetwork\Helper\Workgroup::getAvatarEntitySelectorUrl), while the server
	// fills ownAvatar from IMAGE_ID only. Presets are static files shipped with the product, so the
	// directory they live in is the only thing that tells them apart from an uploaded image.
	const workgroupPresetAvatarPath = '/bitrix/images/socialnetwork/workgroup/';

	/**
	 * Returns the member own picture taken from a selector item, or null when the item carries
	 * nothing but a provider preset.
	 */
	function getOwnAvatarByDialogItem(item) {
		const avatar = item.avatar ?? null;
		if (avatar === null) {
			return null;
		}
		if (item.getEntityId() === 'project' && avatar.startsWith(workgroupPresetAvatarPath)) {
			return null;
		}
		return avatar;
	}
	function getAccessCodeByDialogItem(item) {
		const entityId = item.getEntityId();
		const id = String(item.getId());
		switch (entityId) {
			case 'user':
				return `U${id}`;
			case 'project':
				return `SG${id}`;
			case 'department':
				return `DR${id}`;
			default:
				return null;
		}
	}

	// Fallback for the dictionary served by SharingMemberType::forExtension(): the settings node
	// still wins, the copy only keeps appearance working on a page cached without that node.
	const fallbackMemberType = Object.freeze({
		employee: 'employee',
		extranet: 'extranet',
		collaber: 'collaber',
		group: 'group',
		department: 'department'
	});

	/**
	 * Builds the member type dictionary from the extension settings value,
	 * filling missing entries from the fallback so every type keeps a usable value.
	 */
	function resolveMemberTypeDictionary(settingsMemberTypes) {
		const settingsValues = main_core.Type.isPlainObject(settingsMemberTypes) ? settingsMemberTypes : {};
		const dictionary = {};
		for (const [key, fallbackValue] of Object.entries(fallbackMemberType)) {
			dictionary[key] = main_core.Type.isStringFilled(settingsValues[key]) ? settingsValues[key] : fallbackValue;
		}
		return Object.freeze(dictionary);
	}

	// Dictionary of member type values, served by SharingMemberType::forExtension().
	const MemberType = resolveMemberTypeDictionary(main_core.Extension.getSettings('disk.sharing-access-popup').get('memberTypes', null));
	const MemberImageKey = Object.freeze({
		Employee: 'employee',
		Extranet: 'extranet',
		Collaber: 'collaber',
		Group: 'group',
		Department: 'department',
		Unknown: 'unknown'
	});
	const appearanceByKey = Object.freeze({
		employee: {
			labelKey: null,
			labelColor: null,
			nameColor: '--ui-color-base-1',
			imageKey: MemberImageKey.Employee
		},
		extranet: {
			labelKey: 'DISK_SHARING_ACCESS_POPUP_MEMBER_TYPE_EXTRANET',
			labelColor: '--ui-color-accent-extra-orange',
			nameColor: '--ui-color-accent-extra-orange',
			imageKey: MemberImageKey.Extranet
		},
		collaber: {
			labelKey: 'DISK_SHARING_ACCESS_POPUP_MEMBER_TYPE_COLLABER',
			labelColor: '--ui-color-collab-element-1',
			nameColor: '--ui-color-collab-element-1',
			imageKey: MemberImageKey.Collaber
		},
		group: {
			labelKey: 'DISK_SHARING_ACCESS_POPUP_MEMBER_TYPE_GROUP',
			labelColor: '--ui-color-base-4',
			nameColor: '--ui-color-base-1',
			imageKey: MemberImageKey.Group
		},
		department: {
			labelKey: 'DISK_SHARING_ACCESS_POPUP_MEMBER_TYPE_DEPARTMENT_MSGVER_1',
			labelColor: '--ui-color-base-4',
			nameColor: '--ui-color-base-1',
			imageKey: MemberImageKey.Department
		}
	});
	const unknownAppearance = Object.freeze({
		labelKey: null,
		labelColor: null,
		nameColor: '--ui-color-base-1',
		imageKey: MemberImageKey.Unknown
	});

	// Keyed by the member type value: a Map avoids computed object keys, which would collapse
	// the whole map into one entry if the dictionary ever lost a value.
	const appearanceByType = new Map(Object.keys(appearanceByKey).map(key => [MemberType[key], appearanceByKey[key]]));

	/**
	 * Resolves the row appearance (label phrase key, colors, default image key) for a member type.
	 * `null` (chat branch or unrecognized selector type) resolves to the undefined appearance.
	 * The image key names the `access-private-user__avatar--*` class that carries the default image.
	 */
	function resolveMemberAppearance(memberType) {
		return appearanceByType.get(memberType) ?? unknownAppearance;
	}

	/**
	 * Normalizes a selector entity into a domain member type.
	 * Inputs come from UserProvider::getUserType(); the provider set is wider than the domain,
	 * so values cannot be accepted as-is. Returns `null` for the undefined appearance.
	 */
	function normalizeSelectorType(entityId, entityType) {
		if (entityId === 'project') {
			return MemberType.group;
		}
		if (entityId === 'department') {
			return MemberType.department;
		}
		switch (entityType) {
			case 'collaber':
				return MemberType.collaber;
			case 'extranet':
			case 'email':
				return MemberType.extranet;
			case 'employee':
			case 'integrator':
			case 'user':
				return MemberType.employee;
			default:
				return null;
		}
	}

	// @vue/component
	const PrivateUserItem = {
		name: 'PrivateUserItem',
		components: {
			TextXs: ui_system_typography_vue.TextXs,
			Text3Xs: ui_system_typography_vue.Text3Xs,
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			entityId: {
				type: [String, Number],
				default: ''
			},
			title: {
				type: String,
				default: ''
			},
			memberType: {
				type: String,
				default: null
			},
			ownAvatar: {
				type: String,
				default: null
			},
			taskName: {
				type: String,
				default: 'disk_access_read'
			},
			maxTaskName: {
				type: String,
				default: 'disk_access_full'
			},
			readOnly: {
				type: Boolean,
				default: false
			}
		},
		emits: ['changeRight'],
		data() {
			return {
				isMenuShown: false,
				selectedAccessId: 'view',
				accessItems: ACCESS_PRIVATE_LEVEL_ACCESS_ITEMS,
				accessItemsShorts: ACCESS_PRIVATE_LEVEL_ACCESS_ITEMS_SHORT
			};
		},
		computed: {
			appearance() {
				return resolveMemberAppearance(this.memberType);
			},
			avatarModifier() {
				return `access-private-user__avatar--${this.appearance.imageKey}`;
			},
			rowColor() {
				return `var(${this.appearance.nameColor})`;
			},
			memberLabelColor() {
				return this.appearance.labelColor ? `var(${this.appearance.labelColor})` : null;
			},
			memberLabel() {
				// missing phrase resolves to an empty label: the block must not render at all
				return (this.appearance.labelKey ? main_core.Loc.getMessage(this.appearance.labelKey) : '') ?? '';
			},
			accessButtonLabel() {
				// missing phrase must not strip the accessible name down to nothing
				return main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_MEMBER_ACCESS_LEVEL_FOR', {
					'#LEVEL#': this.selectedAccessLabel,
					'#NAME#': this.title
				}) ?? this.selectedAccessLabel;
			},
			selectedAccessLabel() {
				return this.accessItemsShorts.find(item => item.id === this.taskName)?.title ?? this.accessItemsShorts[0]?.title ?? '';
			},
			availableAccessItems() {
				return this.accessItems.filter(item => {
					return TASK_WEIGHT[this.maxTaskName] >= TASK_WEIGHT[item.id];
				});
			}
		},
		methods: {
			openMenu() {
				if (this.readOnly) {
					return;
				}
				this.isMenuShown = true;
			},
			getMenuOptions() {
				return {
					// the menu keeps aria-expanded of its trigger while it is open and puts the closed state back
					bindElement: this.$refs.accessButton,
					targetContainer: document.body,
					closeOnItemClick: true,
					items: this.availableAccessItems.map(item => ({
						title: item.title,
						isSelected: item.id === this.taskName,
						onClick: () => {
							this.$emit('changeRight', item.id);
							this.isMenuShown = false;
						}
					}))
				};
			}
		},
		template: `
		<div
			class="access-private-user__wrapper"
			:data-testid="'disk-sharing-access-private-member-' + entityId"
			role="row"
			:style="{ color: rowColor }"
		>
			<div class="access-private-user__member" role="cell">
				<img
					v-if="ownAvatar"
					class="access-private-user__avatar"
					data-testid="disk-sharing-member-avatar"
					loading="lazy"
					decoding="async"
					:src="ownAvatar"
					alt=""
				>
				<span
					v-else
					class="access-private-user__avatar"
					data-testid="disk-sharing-member-avatar"
					:class="avatarModifier"
				></span>
				<div class="access-private-user__info-wrapper">
					<Text3Xs
						v-if="memberLabel"
						tag="p"
						wrap="break-words"
						data-testid="disk-sharing-member-label"
						:title="memberLabel"
						:style="{ color: memberLabelColor }"
					>
						{{ memberLabel }}
					</Text3Xs>
					<TextXs
						tag="p"
						wrap="break-words"
						data-testid="disk-sharing-member-name"
						:title="title"
						:style="{ color: 'inherit' }"
					>
						{{ title }}
					</TextXs>
				</div>
			</div>
			<div class="access-private-user__change-access" role="cell">
				<button
					ref="accessButton"
					type="button"
					class="access-private-user__access-button"
					:data-testid="'disk-sharing-access-private-member-right-' + entityId"
					:aria-label="accessButtonLabel"
					aria-haspopup="menu"
					aria-expanded="false"
					:disabled="readOnly"
					@click="openMenu"
				>
					{{ selectedAccessLabel }}
				</button>
				<BMenu
					v-if="isMenuShown"
					:options="getMenuOptions()"
					@close="isMenuShown = false"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const PrivateAccessAddEmployess = {
		name: 'PrivateAccessAddEmployess',
		components: {
			UiButton: ui_vue3_components_button.Button,
			TextSm: ui_system_typography_vue.TextSm,
			PrivateUserItem
		},
		props: {
			items: {
				type: Array,
				default: () => []
			},
			isSaving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['selectionChange', 'selectionApply', 'changeRight'],
		data() {
			return {
				dialog: null,
				isUnmounting: false,
				isProjectEntityAvailable: false
			};
		},
		computed: {
			AirButtonStyle: () => ui_vue3_components_button.AirButtonStyle,
			ButtonSize: () => ui_vue3_components_button.ButtonSize
		},
		beforeUnmount() {
			this.isUnmounting = true;
			this.destroyDialog();
		},
		methods: {
			canUseInSelector(item) {
				const selectorItem = getSelectorItemByAccessCode(item.entityId);
				if (!selectorItem) {
					return false;
				}
				return !(selectorItem[0] === 'project' && !this.isProjectEntityAvailable);
			},
			getPreselectedItems() {
				return this.items.filter(item => this.canUseInSelector(item)).map(item => getSelectorItemByAccessCode(item.entityId)).filter(Boolean);
			},
			getUndeselectedItems() {
				return this.items.filter(item => item.readOnly && this.canUseInSelector(item)).map(item => getSelectorItemByAccessCode(item.entityId)).filter(Boolean);
			},
			getUnmanagedCurrentItems() {
				return this.items.filter(item => !this.canUseInSelector(item)).map(item => ({
					entityId: item.entityId,
					title: item.title,
					avatar: item.avatar,
					memberType: item.memberType ?? null,
					ownAvatar: item.ownAvatar ?? null
				}));
			},
			getSelectionSignature(items) {
				return items.map(item => item.entityId).filter(Boolean).sort().join('|');
			},
			getSelectedMembers() {
				if (!this.dialog) {
					return [];
				}
				return this.dialog.getSelectedItems().map(item => {
					const entityId = getAccessCodeByDialogItem(item);
					if (!entityId) {
						return null;
					}
					return {
						entityId,
						title: item.getTitle(),
						avatar: item.getAvatar(),
						memberType: normalizeSelectorType(item.getEntityId(), item.getEntityType()),
						// getAvatar() falls back to the provider default, and the public field still needs
						// the preset filtered out for entities whose provider puts one there
						ownAvatar: getOwnAvatarByDialogItem(item)
					};
				}).filter(Boolean);
			},
			getNextItems() {
				return [...this.getSelectedMembers(), ...this.getUnmanagedCurrentItems()];
			},
			emitSelectionChange() {
				const nextItems = this.getNextItems();
				if (this.getSelectionSignature(nextItems) === this.getSelectionSignature(this.items)) {
					return;
				}
				this.$emit('selectionChange', nextItems);
			},
			applySelection() {
				this.$emit('selectionApply', this.getNextItems());
			},
			getDialogEntities() {
				const entities = [{
					id: 'user',
					options: {
						inviteEmployeeLink: false,
						inviteGuestLink: true,
						selectFields: ['workDepartment']
					}
				}, {
					id: 'department',
					options: {
						selectMode: 'usersAndDepartments'
					}
				}];
				if (this.isProjectEntityAvailable) {
					entities.push({
						id: 'project'
					});
				}
				return entities;
			},
			initDialog() {
				if (this.dialog) {
					return;
				}
				const targetNode = this.getTargetNode();
				if (!targetNode) {
					return;
				}
				this.dialog = ui_vue3.markRaw(new ui_entitySelector.Dialog({
					id: 'disk-sharing-private-access-selector',
					targetNode,
					width: 420,
					height: 360,
					multiple: true,
					enableSearch: true,
					compactView: true,
					context: 'DISK_SHARING_PRIVATE_ACCESS',
					preselectedItems: this.getPreselectedItems(),
					undeselectedItems: this.getUndeselectedItems(),
					entities: this.getDialogEntities(),
					events: {
						'Item:onSelect': () => {
							if (!this.isUnmounting) {
								this.emitSelectionChange();
							}
						},
						'Item:onDeselect': () => {
							if (!this.isUnmounting) {
								this.emitSelectionChange();
							}
						},
						onHide: () => {
							if (!this.isUnmounting) {
								this.applySelection();
							}
						},
						onDestroy: () => {
							this.dialog = null;
						}
					}
				}));
			},
			destroyDialog() {
				if (!this.dialog) {
					return;
				}
				if (main_core.Type.isFunction(this.dialog.destroy)) {
					this.dialog.destroy();
				}
				this.dialog = null;
			},
			async openDialog() {
				if (this.isSaving) {
					return;
				}
				this.isProjectEntityAvailable = await main_core.Runtime.loadExtension('socialnetwork.entity-selector').then(() => true).catch(() => false);
				this.destroyDialog();
				this.initDialog();
				if (!this.dialog) {
					return;
				}
				const targetNode = this.getTargetNode();
				if (targetNode) {
					this.dialog.setTargetNode(targetNode);
				}
				this.dialog.show();
			},
			getTargetNode() {
				const buttonComponent = this.$refs.selectButton;
				if (!buttonComponent) {
					return null;
				}
				const button = buttonComponent.button;
				if (button && main_core.Type.isFunction(button.getContainer)) {
					return button.getContainer();
				}
				return buttonComponent.$el ?? buttonComponent;
			}
		},
		template: `
		<div class="access-private-add-employess_wrapper" data-testid="disk-sharing-members-add">
			<TextSm
				tag="div"
				className="access-private-add-employess__description"
			>
				${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_EMPLOYEES_LABEL')}
			</TextSm>
			<div class="access-private-add-employess__actions">
				<UiButton
					ref="selectButton"
					text="${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_EMPLOYEES_BUTTON')}"
					:dataset="{ testid: 'disk-sharing-access-private-add-employees' }"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.OUTLINE_ACCENT_2"
					:disabled="isSaving"
					@click="openDialog"
				/>
			</div>
		</div>
		<div
			v-if="items.length"
			class="access-private-add-employess__selected"
			data-testid="disk-sharing-members-selected"
			role="table"
		>
			<div class="access-private-head__menu" role="row">
				<TextSm
					tag="p"
					className="access-private-head__user-title"
					role="columnheader"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_USERS_NAME')}
				</TextSm>
				<TextSm
					tag="p"
					className="access-private-head__access-level"
					role="columnheader"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_ACCESS_LEVEL')}
				</TextSm>
			</div>
			<div
				class="access-private-user__users-container"
				data-testid="disk-sharing-access-private-members"
				role="rowgroup"
			>
				<PrivateUserItem
					v-for="item in items"
					:key="item.entityId"
					:entityId="item.entityId"
					:title="item.title"
					:memberType="item.memberType"
					:ownAvatar="item.ownAvatar"
					:taskName="item.right"
					:maxTaskName="item.maxTaskName"
					:readOnly="item.readOnly"
					@changeRight="$emit('changeRight', { entityId: item.entityId, right: $event })"
				/>
			</div>
		</div>
	`
	};

	const STATUS_IDLE = 'idle';
	const STATUS_LOADING = 'loading';
	const STATUS_EMPTY = 'empty';
	const STATUS_ERROR = 'error';

	// @vue/component
	const AccessContact = {
		name: 'AccessContact',
		components: {
			Popup: ui_vue3_components_popup.Popup
		},
		props: {
			objectId: {
				type: [Number, String],
				required: true
			},
			uniqueCode: {
				type: String,
				default: null
			},
			initialContact: {
				type: Object,
				default: null
			},
			openChatInNewTab: {
				type: Boolean,
				default: false
			}
		},
		data() {
			return {
				isOpen: false,
				contact: this.initialContact,
				status: STATUS_IDLE,
				requestPromise: null,
				profilePromise: null,
				popupId: `disk-sharing-access-contact-${main_core.Text.getRandom(8)}`,
				actionId: `disk-sharing-access-contact-action-${main_core.Text.getRandom(8)}`
			};
		},
		computed: {
			popupOptions() {
				return {
					id: this.popupId,
					bindElement: this.$refs.profileAnchor,
					width: 284,
					padding: 14,
					angle: true,
					autoHide: true,
					closeByEsc: true,
					targetContainer: document.body,
					className: 'disk-sharing-access-contact-popup'
				};
			}
		},
		watch: {
			initialContact(contact) {
				if (contact) {
					this.contact = contact;
					this.status = STATUS_IDLE;
				}
			}
		},
		methods: {
			// the phrases are read on render: a template string would freeze them at the import of the module
			loc(code) {
				return main_core.Loc.getMessage(code);
			},
			onOpen() {
				if (this.contact) {
					void this.showContactProfile();
					return;
				}
				this.isOpen = true;
				if (this.status === STATUS_IDLE) {
					void this.loadContact();
				}
			},
			onClose() {
				if (!this.isOpen) {
					// the window is taken away by the component itself for the mini profile, which owns the focus then
					return;
				}
				this.isOpen = false;
				this.returnFocus();
			},
			returnFocus() {
				const action = this.$refs.action;
				const activeElement = document.activeElement;
				const isFocusLost = !activeElement || activeElement === document.body || !activeElement.isConnected;
				const isFocusInside = Boolean(document.getElementById(this.popupId)?.contains(activeElement));

				// a click outside has already put the focus where the user wanted it
				if (action && (isFocusLost || isFocusInside)) {
					action.focus();
				}
			},
			loadContact() {
				if (this.requestPromise !== null) {
					return this.requestPromise;
				}
				this.status = STATUS_LOADING;
				this.requestPromise = getAccessContact({
					objectId: this.objectId,
					uniqueCode: this.uniqueCode
				}).then(async contact => {
					this.contact = contact;
					this.status = contact ? STATUS_IDLE : STATUS_EMPTY;
					if (contact && this.isOpen) {
						await this.showContactProfile();
					}
				}).catch(() => {
					this.status = STATUS_ERROR;
				}).finally(() => {
					this.requestPromise = null;
				});
				return this.requestPromise;
			},
			onRetry() {
				if (this.contact) {
					void this.showContactProfile();
					return;
				}
				void this.loadContact();
			},
			showContactProfile() {
				if (!this.contact?.id || this.profilePromise !== null) {
					return this.profilePromise;
				}
				const userId = Number(this.contact.id);
				if (this.isOpen) {
					this.status = STATUS_LOADING;
				}
				this.profilePromise = main_core.Runtime.loadExtension('intranet.user.mini-profile').then(async ({
					UserMiniProfileManager
				}) => {
					if (!UserMiniProfileManager) {
						throw new Error('UserMiniProfileManager is not available');
					}
					this.isOpen = false;
					await this.$nextTick();
					UserMiniProfileManager.create({
						id: `disk-sharing-access-contact-${userId}`,
						userId,
						bindElement: this.$refs.profileAnchor,
						direction: 'viewport',
						openChatInNewTab: this.openChatInNewTab
					}).show();
				}).catch(() => {
					this.status = STATUS_ERROR;
					this.isOpen = true;
				}).finally(() => {
					this.profilePromise = null;
				});
				return this.profilePromise;
			}
		},
		template: `
		<span
			ref="profileAnchor"
			data-testid="disk-sharing-access-contact-profile-anchor"
		>
			<button
				ref="action"
				:id="actionId"
				type="button"
				class="access-private-block__contact-action"
				data-testid="disk-sharing-access-contact-action"
				aria-haspopup="dialog"
				:aria-expanded="isOpen"
				@click.stop="onOpen"
			>
				{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_ACTION') }}
			</button>
		</span>
		<Popup
			v-if="isOpen"
			:options="popupOptions"
			@close="onClose"
		>
			<div
				class="disk-sharing-access-contact"
				data-testid="disk-sharing-access-contact-content"
				role="dialog"
				:aria-labelledby="actionId"
			>
				<div
					v-if="status === '${STATUS_LOADING}'"
					class="disk-sharing-access-contact__status"
					data-testid="disk-sharing-access-contact-loading"
					role="status"
					aria-live="polite"
					aria-busy="true"
				>
					<span>{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_SEARCHING') }}</span>
					<span class="disk-sharing-access-contact__dots" aria-hidden="true">
						<span v-for="dot in 3" :key="dot" data-testid="disk-sharing-access-contact-dot">.</span>
					</span>
				</div>
				<div
					v-else-if="status === '${STATUS_EMPTY}'"
					class="disk-sharing-access-contact__status"
					data-testid="disk-sharing-access-contact-empty"
					role="status"
				>
					{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_NOT_FOUND') }}
				</div>
				<div
					v-else-if="status === '${STATUS_ERROR}'"
					class="disk-sharing-access-contact__status"
					data-testid="disk-sharing-access-contact-error"
					role="status"
				>
					<span>{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_ERROR') }}</span>
					<button
						type="button"
						class="disk-sharing-access-contact__retry"
						data-testid="disk-sharing-access-contact-retry"
						@click="onRetry"
					>
						{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_RETRY') }}
					</button>
				</div>
			</div>
		</Popup>
	`
	};

	// @vue/component
	const PrivateAccessDescription = {
		name: 'PrivateAccessDescription',
		components: {
			AccessContact,
			TextSm: ui_system_typography_vue.TextSm,
			TextXl: ui_system_typography_vue.TextXl
		},
		props: {
			objectId: {
				type: [Number, String],
				required: true
			},
			uniqueCode: {
				type: String,
				default: null
			},
			accessContact: {
				type: Object,
				default: null
			},
			openChatInNewTab: {
				type: Boolean,
				default: false
			},
			isChangeSettings: {
				type: Boolean,
				required: true
			},
			selectedAccessId: {
				type: String
			},
			numberEmployees: {
				type: Number
			},
			entityType: {
				type: String,
				default: 'FILE'
			},
			canChangeRights: {
				type: Boolean,
				default: false
			},
			isSettingsBlocked: {
				type: Boolean,
				default: false
			},
			isReadOnlyCopyAccess: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			// read on render: a template string would freeze the phrase at the import of the module
			readOnlyHintText() {
				return main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_READ_ONLY_PRIVATE_HINT');
			},
			accessIdToText() {
				return ACCESS_PRIVATE_SELECT_FULL_TEXT[this.selectedAccessId];
			},
			privateDescriptionText() {
				if (this.isChangeSettings) {
					return main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_SELECT_ACCESS_PRIVATE_USERS');
				}
				if (this.isReadOnlyCopyAccess) {
					if (this.accessIdToText === 'DENIED' && this.numberEmployees > 0) {
						return main_core.Loc.getMessage(`DISK_SHARING_ACCESS_POPUP_READ_ONLY_PRIVATE_DESCRIPTION_DENIED_WITH_MEMBERS_${this.entityType}`);
					}
					return main_core.Loc.getMessage(`DISK_SHARING_ACCESS_POPUP_READ_ONLY_PRIVATE_DESCRIPTION_${this.accessIdToText}_${this.entityType}`);
				}
				if (this.numberEmployees > 0) {
					return main_core.Loc.getMessage(`DISK_SHARING_ACCESS_POPUP_EXTENDED_PRIVATE_DESCRIPTION_${this.entityType}`);
				}
				return main_core.Loc.getMessage(`DISK_SHARING_ACCESS_POPUP_DEFAULT_PRIVATE_DESCRIPTION_${this.accessIdToText}_${this.entityType}`);
			}
		},
		emits: ['changeSettings', 'blockedSettings', 'openDetails'],
		methods: {
			onChangeSettingsClick() {
				if (this.isSettingsBlocked) {
					this.$emit('blockedSettings');
					return;
				}
				this.$emit('changeSettings');
			},
			openHelpDesk() {
				helpDesk(HELP_DESK_SLIDER_CODE_DESCRIPTION, true);
			}
		},
		// the root is a fragment on purpose: the blocks below have to stay flex items of the parent
		// wrapper to keep their own align-self and z-index
		template: `
		<div class="access-private-block__description-wrapper">
			<TextXl
				tag="p"
				className="access-private-block__description-text"
				data-testid="disk-sharing-access-private-description"
			>
				{{ privateDescriptionText }}
			</TextXl>
			<TextSm
				v-if="isReadOnlyCopyAccess && !isChangeSettings"
				tag="p"
				className="access-private-block__read-only-hint"
				data-testid="disk-sharing-access-private-read-only-hint"
			>
				<span data-testid="disk-sharing-access-private-read-only-hint-text">
					{{ readOnlyHintText }}
				</span>
				<AccessContact
					:objectId="objectId"
					:uniqueCode="uniqueCode"
					:initialContact="accessContact"
					:openChatInNewTab="openChatInNewTab"
				/>
			</TextSm>
		</div>
		<button
			v-if="!isChangeSettings && (canChangeRights || isSettingsBlocked)"
			@click="onChangeSettingsClick"
			class="access-private-block__open-settings"
			data-testid="disk-sharing-access-private-settings-toggle"
			:class="{ 'access-private-block__open-settings--disabled': isSettingsBlocked }"
			:aria-disabled="isSettingsBlocked"
		>
			${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_CHANGE_BUTTON')}
		</button>
		<button
			v-if="isChangeSettings"
			@click="openHelpDesk"
			class="access-private-block__open-aside-popup"
			data-testid="disk-sharing-access-private-details"
		>
			${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_DETAILS_BUTTON')}
		</button>
	`
	};

	const PrivateAccessFullSettingsSwitcher = {
		name: 'PrivateAccessFullSettingsSwitcher',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher,
			TextXl: ui_system_typography_vue.TextXl
		},
		props: {
			isActive: {
				type: Boolean,
				required: true
			}
		},
		emits: ['toggle'],
		data() {
			const titleId = `disk-sharing-private-full-settings-title-${main_core.Text.getRandom()}`;
			return {
				titleId,
				switcherOptions: buildAccessibleSwitcherOptions(titleId)
			};
		},
		template: `
		<div class="access-private-switcher__wrapper">
			<Switcher
				class="access-private-block__switcher"
				data-testid="disk-sharing-access-private-switcher"
				:isChecked="isActive"
				:options="switcherOptions"
				@check="$emit('toggle', true)"
				@uncheck="$emit('toggle', false)"
			/>
			<TextXl
				tag="p"
				:id="titleId"
				className="access-private-block__title"
			>
				${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_FULL_SETTINGS')}
			</TextXl>
		</div>
	`
	};

	// @vue/component
	const PrivateAccessCheckout = {
		name: 'PrivateAccessCheckout',
		components: {
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			isDownload: {
				type: Boolean,
				required: true
			},
			isAllowControl: {
				type: Boolean,
				required: true
			}
		},
		emits: ['update:isAllowControl', 'update:isDownload'],
		data() {
			return {
				accessControlCheckboxId: `disk-sharing-private-access-control-checkbox-${main_core.Text.getRandom()}`,
				downloadCheckboxId: `disk-sharing-private-download-checkbox-${main_core.Text.getRandom()}`
			};
		},
		methods: {
			onToggleIsAllowControl(event) {
				this.$emit('update:isAllowControl', event.target.checked);
			},
			onToggleIsDownload(event) {
				this.$emit('update:isDownload', event.target.checked);
			}
		},
		template: `
		<div class="access-private-checkout__wrapper">
			<div class="ui-ctl ui-ctl-checkbox ui-ctl-xs access-private-block__allow-control">
				<input
					type="checkbox"
					:id="accessControlCheckboxId"
					:checked="isAllowControl"
					data-testid="disk-sharing-access-private-allow-control"
					@change="onToggleIsAllowControl"
				>
				<TextSm
					tag="label"
					:for="accessControlCheckboxId"
					data-testid="disk-sharing-access-private-allow-control-label"
					className="access-private-block__access-control-label"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_CHECKOUT_ACCESS_CONTROL_LABEL')}
				</TextSm>
			</div>
			<div class="ui-ctl ui-ctl-checkbox ui-ctl-xs access-private-block__download-wrapper">
				<input
					type="checkbox"
					:id="downloadCheckboxId"
					data-testid="disk-sharing-private-download-checkbox"
					:checked="isDownload"
					@change="onToggleIsDownload"
				>
				<TextSm
					tag="label"
					:for="downloadCheckboxId"
					data-testid="disk-sharing-private-download-label"
					className="access-private-block__download-label"
				>
					${main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PRIVATE_CHECKOUT_DOWNLOAD_LABEL')}
				</TextSm>
			</div>
		</div>
	`
	};

	// Merge selector items into the members draft while keeping the current row order stable:
	// retained members follow sourceMembersById order, new members are appended in items order,
	// and readOnly members that dropped out of items are kept at the end.
	function mergeMembersDraft(items, sourceMembersById, savedMembersById, maxTaskName, defaultRight) {
		const itemById = {};
		items.forEach(item => {
			itemById[item.entityId] = item;
		});
		const orderedEntityIds = [...Object.keys(sourceMembersById).filter(entityId => itemById[entityId]), ...items.map(item => item.entityId).filter(entityId => !sourceMembersById[entityId])];
		const nextDraftById = {};
		orderedEntityIds.forEach(entityId => {
			const item = itemById[entityId];
			const existing = sourceMembersById[entityId] ?? savedMembersById[entityId];
			// The selector classifies members by its own rules, so for a member we already have
			// the server values stay authoritative, including a meaningful null.
			const appearanceSource = existing ?? item;
			nextDraftById[entityId] = {
				entityId: item.entityId,
				title: item.title,
				avatar: item.avatar,
				memberType: appearanceSource.memberType ?? null,
				ownAvatar: appearanceSource.ownAvatar ?? null,
				right: existing?.right ?? defaultRight,
				maxTaskName: existing?.maxTaskName ?? maxTaskName,
				readOnly: existing?.readOnly ?? false
			};
		});
		Object.values({
			...savedMembersById,
			...sourceMembersById
		}).forEach(member => {
			if (member.readOnly && !nextDraftById[member.entityId]) {
				nextDraftById[member.entityId] = member;
			}
		});
		return nextDraftById;
	}

	const extensionSettings = main_core.Extension.getSettings('disk.sharing-access-popup');
	const membersAccessDisableReasons = extensionSettings.get('membersAccessDisableReasons', {});
	const limitSliders = extensionSettings.get('limitSliders', {});
	function cloneMembers(membersById) {
		const result = {};
		Object.keys(membersById).forEach(entityId => {
			result[entityId] = {
				...membersById[entityId]
			};
		});
		return result;
	}
	function getDefaultTaskName(maxTaskName = DEFAULT_MAX_TASK_NAME) {
		return TASK_WEIGHT[maxTaskName] >= TASK_WEIGHT[PREFERRED_DEFAULT_TASK_NAME] ? PREFERRED_DEFAULT_TASK_NAME : maxTaskName;
	}
	function getMembersDraftByIdFromAccessRights(accessRights) {
		const members = accessRights?.membersAccess?.members ?? [];
		const owner = accessRights?.membersAccess?.owner ?? {};
		const maxTaskName = owner.maxTaskName ?? DEFAULT_MAX_TASK_NAME;
		const readOnly = owner.canOnlyShare === true;
		return members.reduce((acc, member) => {
			acc[member.entityId] = {
				entityId: member.entityId,
				title: member.name,
				avatar: member.avatar,
				memberType: member.memberType ?? null,
				ownAvatar: member.ownAvatar ?? null,
				right: member.right,
				maxTaskName,
				readOnly
			};
			return acc;
		}, {});
	}
	function stringifyBoolean(value) {
		return String(value === true);
	}
	function getAvailableAccessLevelIds(unifiedLink) {
		if (!Array.isArray(unifiedLink?.availableAccessLevels)) {
			return [];
		}
		return unifiedLink.availableAccessLevels.map(accessLevel => accessLevel.value);
	}

	// @vue/component
	const SharingAccessPrivateSettings = {
		name: 'SharingAccessPrivateSettings',
		components: {
			PrivateAccessDescription,
			PrivateAccessSelect: AccessSelect,
			PrivateAccessFullSettingsSwitcher,
			PrivateAccessCheckout,
			PrivateAccessAddEmployess,
			AccessCopyLink
		},
		props: {
			accessRights: {
				type: Object,
				default: null
			},
			objectId: {
				type: [Number, String],
				required: true
			},
			uniqueCode: {
				type: String,
				default: null
			},
			entityType: {
				type: String,
				default: 'FILE'
			},
			openChatInNewTab: {
				type: Boolean,
				default: false
			},
			// called directly instead of an event: saving may outlive the block on a tab switch
			reloadAccessRights: {
				type: Function,
				required: true
			}
		},
		data() {
			return {
				isChangeSettings: false,
				selectedAccessId: 'D',
				isAccessRightsSaving: false,
				isActiveFullSettings: false,
				isDownload: false,
				isAllowControl: false,
				membersDraftById: {}
			};
		},
		computed: {
			getLink() {
				const membersAccess = this.accessRights?.membersAccess;
				if (!membersAccess) {
					return '';
				}
				const unifiedLink = membersAccess.unifiedLink;
				if (unifiedLink?.link) {
					return unifiedLink.link;
				}

				// the grid helper comes with the legacy script of the disk, which not every page carries
				if (this.entityType === 'FOLDER' || !main_core.Type.isFunction(BX.Disk?.getUrlToShowObjectInGrid)) {
					return '';
				}
				return new URL(BX.Disk.getUrlToShowObjectInGrid(this.objectId), window.location.origin).href;
			},
			canChangeRights() {
				return this.accessRights?.membersAccess?.canChangeRights === true;
			},
			membersAccessDisableReason() {
				return this.accessRights?.membersAccessDisableReason ?? null;
			},
			isSettingsBlocked() {
				return this.membersAccessDisableReason === membersAccessDisableReasons.feature;
			},
			// only a link for employees makes the read-only texts true: the internal fallback link is no such link
			isReadOnlyCopyAccess() {
				return this.accessRights?.membersAccess?.canChangeRights === false && this.membersAccessDisableReason === null && Boolean(this.accessRights?.membersAccess?.unifiedLink?.link);
			},
			memberItems() {
				return Object.values(this.membersDraftById);
			},
			numberEmployees() {
				return this.memberItems.length;
			},
			accessItems() {
				const unifiedLink = this.accessRights?.membersAccess?.unifiedLink;
				const availableAccessLevelIds = getAvailableAccessLevelIds(unifiedLink);
				if (availableAccessLevelIds.length === 0) {
					return ACCESS_PRIVATE_SELECT_ITEMS;
				}
				const items = ACCESS_PRIVATE_SELECT_ITEMS.filter(item => availableAccessLevelIds.includes(item.id));
				return items.length > 0 ? items : ACCESS_PRIVATE_SELECT_ITEMS;
			}
		},
		watch: {
			accessRights: {
				immediate: true,
				handler(next) {
					this.syncPrivateFlags(next);
					this.syncUnifiedLink(next);
					this.syncMembers(next);
				}
			}
		},
		methods: {
			getTariffSliderCode() {
				return limitSliders.membersAccessFileTariff;
			},
			handleBlockedPrivateSettings() {
				if (!this.isSettingsBlocked) {
					return;
				}
				helpDesk(this.getTariffSliderCode());
			},
			toggleSettings() {
				if (!this.canChangeRights) {
					return;
				}
				this.isChangeSettings = !this.isChangeSettings;
			},
			syncPrivateFlags(next) {
				this.isDownload = next?.allowDownloadingWithViewingRights === true;
				this.isAllowControl = next?.allowManagePublicAccessWithViewingRights === true;
			},
			syncUnifiedLink(next) {
				const currentAccessLevel = next?.membersAccess?.unifiedLink?.currentAccessLevel;
				const fallbackAccessLevel = this.accessItems[0]?.id ?? 'D';
				if (currentAccessLevel && this.accessItems.some(item => item.id === currentAccessLevel)) {
					this.selectedAccessId = currentAccessLevel;
					return;
				}
				this.selectedAccessId = fallbackAccessLevel;
			},
			syncMembers(next) {
				this.membersDraftById = getMembersDraftByIdFromAccessRights(next);
				if ((next?.membersAccess?.members?.length ?? 0) > 0) {
					this.isActiveFullSettings = true;
				}
			},
			async onFullSettingsToggle(next) {
				if (this.isAccessRightsSaving || next === this.isActiveFullSettings) {
					return;
				}
				if (next) {
					this.isActiveFullSettings = true;
					return;
				}
				const prevMembersDraftById = cloneMembers(this.membersDraftById);
				const prevIsActiveFullSettings = this.isActiveFullSettings;
				this.isActiveFullSettings = false;
				this.membersDraftById = {};
				try {
					await this.savePrivateRights();
				} catch {
					this.membersDraftById = prevMembersDraftById;
					this.isActiveFullSettings = prevIsActiveFullSettings;
				}
			},
			getMembersSignature(membersById) {
				return Object.values(membersById).map(member => `${member.entityId}:${member.right}`).sort().join('|');
			},
			buildMembersDraftById(items, sourceMembersById = this.membersDraftById) {
				const owner = this.accessRights?.membersAccess?.owner ?? {};
				const savedMembersById = getMembersDraftByIdFromAccessRights(this.accessRights);
				const maxTaskName = owner.maxTaskName ?? DEFAULT_MAX_TASK_NAME;
				return mergeMembersDraft(items, sourceMembersById, savedMembersById, maxTaskName, getDefaultTaskName(maxTaskName));
			},
			buildEntityToNewShared(unifiedAccessLevel = this.selectedAccessId) {
				const payload = {};
				if (this.accessRights?.membersAccess?.unifiedLink) {
					payload.unifiedLink = {
						newAccessLevel: unifiedAccessLevel
					};
				}
				Object.values(this.membersDraftById).forEach(member => {
					payload[member.entityId] = {
						right: member.right
					};
				});
				return payload;
			},
			buildSavePayload(unifiedAccessLevel = this.selectedAccessId) {
				return {
					entityToNewShared: this.buildEntityToNewShared(unifiedAccessLevel),
					allowDownloadingWithViewingRights: stringifyBoolean(this.isDownload),
					allowManagePublicAccessWithViewingRights: stringifyBoolean(this.isAllowControl)
				};
			},
			async savePrivateRights(unifiedAccessLevel = this.selectedAccessId) {
				if (this.isAccessRightsSaving) {
					return;
				}
				this.isAccessRightsSaving = true;
				try {
					await postAccessPrivateRights(this.objectId, this.buildSavePayload(unifiedAccessLevel));
					this.reloadAccessRights();
				} catch (error) {
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
					throw error;
				} finally {
					this.isAccessRightsSaving = false;
				}
			},
			async onAccessRights(next) {
				if (this.isAccessRightsSaving || next === this.selectedAccessId) {
					return;
				}
				const prev = this.selectedAccessId;
				this.selectedAccessId = next;
				try {
					await this.savePrivateRights(next);
				} catch {
					this.selectedAccessId = prev;
				}
			},
			async onMembersSelection(items) {
				if (this.isAccessRightsSaving) {
					return;
				}
				const prevSaved = getMembersDraftByIdFromAccessRights(this.accessRights);
				const nextDraftById = this.buildMembersDraftById(items);
				this.membersDraftById = nextDraftById;
				if (this.getMembersSignature(prevSaved) === this.getMembersSignature(nextDraftById)) {
					return;
				}
				try {
					await this.savePrivateRights();
				} catch {
					this.membersDraftById = prevSaved;
				}
			},
			onMembersSelectionChange(items) {
				if (this.isAccessRightsSaving) {
					return;
				}
				const nextDraftById = this.buildMembersDraftById(items);
				if (this.getMembersSignature(this.membersDraftById) === this.getMembersSignature(nextDraftById)) {
					return;
				}
				this.membersDraftById = nextDraftById;
			},
			async onMemberRightChange({
				entityId,
				right
			}) {
				if (this.isAccessRightsSaving) {
					return;
				}
				const prev = cloneMembers(this.membersDraftById);
				const current = prev[entityId];
				if (!current || current.readOnly || current.right === right) {
					return;
				}
				this.membersDraftById = {
					...this.membersDraftById,
					[entityId]: {
						...current,
						right
					}
				};
				try {
					await this.savePrivateRights();
				} catch {
					this.membersDraftById = prev;
				}
			},
			async updatePrivateFlag(flagName, value) {
				if (this.isAccessRightsSaving || this[flagName] === value) {
					return;
				}
				const prev = this[flagName];
				this[flagName] = value;
				try {
					await this.savePrivateRights();
				} catch {
					this[flagName] = prev;
				}
			},
			async onToggleDownload(value) {
				await this.updatePrivateFlag('isDownload', value);
			},
			async onToggleAllowControl(value) {
				await this.updatePrivateFlag('isAllowControl', value);
			}
		},
		template: `
		<div>
			<div class="access-private-block__wrapper" data-testid="disk-sharing-access-private-block">
				<PrivateAccessDescription
					:objectId="objectId"
					:uniqueCode="uniqueCode"
					:accessContact="accessRights?.membersAccess?.accessContact ?? null"
					:openChatInNewTab="openChatInNewTab"
					:isChangeSettings="isChangeSettings"
					:entityType="entityType"
					:selectedAccessId="selectedAccessId"
					:numberEmployees="numberEmployees"
					:canChangeRights="canChangeRights"
					:isSettingsBlocked="isSettingsBlocked"
					:isReadOnlyCopyAccess="isReadOnlyCopyAccess"
					@changeSettings="toggleSettings"
					@blockedSettings="handleBlockedPrivateSettings"
				/>
				<PrivateAccessSelect
					v-if="isChangeSettings"
					:items="accessItems"
					variant="private"
					:selectedId="selectedAccessId"
					data-testid="disk-sharing-access-private-rights"
					@select="onAccessRights"
				/>
			</div>
			<div
				v-if="isChangeSettings"
				class="access-private-full-settings__wrapper"
				data-testid="disk-sharing-access-private-extended-settings"
			>
				<PrivateAccessFullSettingsSwitcher
					:isActive="isActiveFullSettings"
					@toggle="onFullSettingsToggle"
				/>
				<div v-if="isActiveFullSettings">
					<PrivateAccessAddEmployess
						:items="memberItems"
						:isSaving="isAccessRightsSaving"
						@selectionChange="onMembersSelectionChange"
						@selectionApply="onMembersSelection"
						@changeRight="onMemberRightChange"
					/>
					<PrivateAccessCheckout
						:isDownload="isDownload"
						@update:isDownload="onToggleDownload"
						:isAllowControl="isAllowControl"
						@update:isAllowControl="onToggleAllowControl"
					/>
				</div>
			</div>
			<div v-if="getLink" class="access-private-block__copy-link-wrapper" data-testid="disk-sharing-access-copy-link">
				<AccessCopyLink :link="getLink" />
			</div>
		</div>
	`
	};

	// @vue/compontents
	const SharingAccessLoader = {
		name: 'SharingAccessLoader',
		created() {
			this.loader = null;
		},
		mounted() {
			this.loader = new main_loader.Loader({
				target: this.$refs.container,
				size: 36,
				mode: 'inline'
			});
			this.loader.show();
		},
		beforeUnmount() {
			this.loader?.destroy();
			this.loader = null;
		},
		template: `
		<div class="disk-sharing-access-popup__loader" aria-hidden="true">
			<span ref="container"></span>
		</div>
	`
	};

	// @vue/component
	const AnimateWrapper = {
		data() {
			return {
				isReady: false
			};
		},
		created() {
			this.observer = null;
			this.rafId = 0;
		},
		mounted() {
			const outer = this.$refs.outer;
			const inner = this.$refs.inner;
			this.observer = new ResizeObserver(([entry]) => {
				const nextHeight = Math.ceil(entry.contentRect.height);
				if (!this.isReady) {
					outer.style.height = `${nextHeight}px`;
					this.isReady = true;
					return;
				}
				const currentHeight = Math.ceil(outer.getBoundingClientRect().height);
				if (currentHeight === nextHeight) {
					return;
				}
				outer.classList.add('--animating');
				outer.style.height = `${currentHeight}px`;
				cancelAnimationFrame(this.rafId);
				this.rafId = requestAnimationFrame(() => {
					outer.style.height = `${nextHeight}px`;
				});
			});
			this.observer.observe(inner);
		},
		beforeUnmount() {
			cancelAnimationFrame(this.rafId);
			this.observer?.disconnect();
		},
		methods: {
			onTransitionEnd(event) {
				if (event.propertyName === 'height') {
					event.currentTarget.classList.remove('--animating');
				}
			}
		},
		template: `
			<div
				ref="outer"
				class="disk-sharing-access-popup__auto-height"
				@transitionend="onTransitionEnd"
			>
				<div ref="inner">
					<slot />
				</div>
			</div>
		`
	};

	// @vue/component
	const SharingAccessMainSettings = {
		name: 'SharingAccessState',
		components: {
			SharingAccessPublicSettings,
			SharingAccessPrivateSettings,
			SharingAccessLoader,
			AnimateWrapper
		},
		props: {
			isPublic: {
				type: Boolean,
				required: true
			},
			tabsId: {
				type: String,
				required: true
			},
			objectId: {
				type: [Number, String],
				required: true
			},
			uniqueCode: {
				type: String,
				default: null
			},
			initialAccessRights: {
				type: Object,
				default: null
			},
			mode: {
				type: String,
				default: 'default'
			},
			openChatInNewTab: {
				type: Boolean,
				default: false
			},
			closeDialog: {
				type: Function,
				required: true
			}
		},
		data() {
			return {
				accessRights: this.initialAccessRights,
				accessRightsLoading: this.initialAccessRights === null,
				accessRightsReading: false,
				// a saving of the public tab outlives the block that started it, so what it blocks is kept
				// here, above the tabs, and comes back together with the tab
				publicSavingState: {
					publicLink: false,
					accessRights: false,
					password: false,
					download: false
				}
			};
		},
		computed: {
			tabPanelId() {
				return getTabPanelId(this.tabsId);
			},
			selectedTabId() {
				return getTabId(this.tabsId, this.isPublic);
			},
			entityType() {
				const typeFile = this.accessRights?.typeFile;
				if (typeFile === null) {
					return 'FOLDER';
				}
				switch (Number(typeFile)) {
					case TYPE_FILE_DOCUMENT:
						return 'DOCUMENT';
					case TYPE_FILE_BOARD:
						return 'BOARD';
					default:
						return 'FILE';
				}
			}
		},
		mounted() {
			if (this.accessRightsLoading) {
				this.loadAccessRights();
			}
		},
		methods: {
			async loadAccessRights() {
				this.accessRightsReading = true;
				try {
					this.accessRights = await getAccessRights({
						objectId: this.objectId,
						uniqueCode: this.uniqueCode
					});
				} catch {
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
					this.closeDialog();
				} finally {
					this.accessRightsLoading = false;
					this.accessRightsReading = false;
				}
			},
			applyPublicLink(publicLink) {
				if (!this.accessRights) {
					return;
				}
				this.accessRights = {
					...this.accessRights,
					publicLink
				};
			}
		},
		template: `
		<SharingAccessLoader v-if="accessRightsLoading"/>
		<div
			v-else-if="accessRights"
			:id="tabPanelId"
			class="disk-sharing-access-popup__state"
			data-testid="disk-sharing-access-tabpanel"
			role="tabpanel"
			:aria-labelledby="selectedTabId"
			:aria-busy="accessRightsReading ? 'true' : null"
		>
			<AnimateWrapper>
				<SharingAccessPublicSettings
					v-if="isPublic"
					:objectId="objectId"
					:accessRights="accessRights"
					:uniqueCode="uniqueCode"
					:entityType="entityType"
					:applyPublicLink="applyPublicLink"
					:savingState="publicSavingState"
				/>
				<SharingAccessPrivateSettings
					v-else
					:accessRights="accessRights"
					:objectId="objectId"
					:uniqueCode="uniqueCode"
					:entityType="entityType"
					:openChatInNewTab="openChatInNewTab"
					:reloadAccessRights="loadAccessRights"
				/>
			</AnimateWrapper>
		</div>
	`
	};

	// @vue/component
	const RootApp = {
		name: 'SharingAccessRoot',
		components: {
			SharingAccessWrapper,
			SharingAccessButtons,
			SharingAccessMainSettings
		},
		props: {
			objectId: {
				type: [Number, String],
				required: true
			},
			uniqueCode: {
				type: String,
				default: null
			},
			initialTab: {
				type: String,
				default: null
			},
			initialAccessRights: {
				type: Object,
				default: null
			},
			mode: {
				type: String,
				default: 'default'
			},
			openChatInNewTab: {
				type: Boolean,
				default: false
			},
			closeDialog: {
				type: Function,
				required: true
			}
		},
		data() {
			return {
				isPublic: this.initialTab === 'public',
				tabsId: `disk-sharing-access-tabs-${main_core.Text.getRandom(8)}`
			};
		},
		template: `
		<SharingAccessWrapper data-testid="disk-sharing-access-popup">
			<SharingAccessButtons v-model:isPublic="isPublic" :tabsId="tabsId" />
			<SharingAccessMainSettings
				:objectId="objectId"
				:uniqueCode="uniqueCode"
				:initialAccessRights="initialAccessRights"
				:mode="mode"
				:openChatInNewTab="openChatInNewTab"
				:closeDialog="closeDialog"
				:isPublic="isPublic"
				:tabsId="tabsId"
			/>
		</SharingAccessWrapper>
	`
	};

	class SharingPopupDialog {
		#dialog = null;
		#app = null;
		#container = null;
		#objectId = null;
		#uniqueCode = null;
		#initialTab = null;
		#mode = 'default';
		#openChatInNewTab = false;
		#onAfterHide = null;
		#initialAccessRights = null;
		#openGeneration = 0;
		#pendingHide = null;
		// a close of the window is under way and its handler has not been called yet
		#hiding = false;
		#focusTrap = null;
		async open(params = {}) {
			const openGeneration = ++this.#openGeneration;
			const objectId = params.objectId;
			const uniqueCode = params.uniqueCode ?? null;
			const initialTab = params.initialTab ?? null;
			const mode = params.mode ?? 'default';
			const openChatInNewTab = params.openChatInNewTab === true;
			const onAfterHide = params.onAfterHide ?? null;
			if (!objectId) {
				throw new Error('SharingPopupDialog.open: objectId is required');
			}
			announce('DISK_SHARING_ACCESS_POPUP_ANNOUNCE_LOADING');
			let initialAccessRights;
			try {
				initialAccessRights = await getAccessRights({
					objectId,
					uniqueCode
				});
			} catch {
				if (this.#isCurrentOpen(openGeneration)) {
					notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				}
				return;
			}
			if (!this.#isCurrentOpen(openGeneration)) {
				return;
			}
			let hadFocusInRebuiltContent = false;
			if (this.#dialog && !this.#canShowDialog()) {
				this.#discardDialog();

				// the handler of the discarded close may have opened the popup anew
				if (!this.#isCurrentOpen(openGeneration)) {
					return;
				}
			} else if (this.#app) {
				// the application is rebuilt inside a window that stays where it is: style.css keeps the window in
				// the centre of the viewport on its own, so the content may change height without being repositioned
				hadFocusInRebuiltContent = this.#findPopupNode()?.contains(document.activeElement) ?? false;
				this.#unmount();
			}
			this.#objectId = objectId;
			this.#uniqueCode = uniqueCode;
			this.#initialTab = initialTab;
			this.#mode = mode;
			this.#openChatInNewTab = openChatInNewTab;
			this.#onAfterHide = onAfterHide;
			this.#initialAccessRights = initialAccessRights;
			if (!this.#dialog) {
				this.#container = main_core.Tag.render`<div class="disk-sharing-access-popup__content"></div>`;
				this.#dialog = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_DIALOG_TITLE'),
					content: this.#container,
					// no width is asked for here: style.css sizes the window
					hasOverlay: true,
					background: ui_system_dialog.DialogBackground.vibrant,
					events: {
						onShow: () => this.#createFocusTrap(),
						onAfterShow: () => {
							this.#markPopup();
							this.#focusTrap?.activate();
						},
						// every hide is seen here first: close(), the close button, the overlay and Esc alike
						onHide: () => this.#handleHide(),
						onAfterHide: () => this.#handleAfterHide()
					}
				});
			}
			if (!this.#app) {
				this.#mount();
			}
			this.#dialog.show();
			if (hadFocusInRebuiltContent) {
				this.#restoreInitialFocus();
			}
		}
		#findPopupNode() {
			return this.#container?.closest('.popup-window') ?? null;
		}
		#markPopup() {
			const popup = this.#findPopupNode();
			if (popup) {
				main_core.Dom.addClass(popup, 'disk-sharing-access-popup');
				// the window belongs to main.popup and is built outside the application tree
				popup.dataset.testid = 'disk-sharing-access-popup';
				// the dialog draws its title but never binds it to the window
				main_core.Dom.attr(popup, 'aria-label', main_core.Loc.getMessage('DISK_SHARING_ACCESS_POPUP_ACCESS_DIALOG_TITLE'));
			}
		}

		// main.popup keeps a trap of its own when the portal turns it on: a second one would fight it for the focus
		#createFocusTrap() {
			const popupNode = this.#findPopupNode();
			const popup = popupNode ? main_popup.PopupManager.getPopupById(popupNode.id) : null;
			if (!popup || popup.getFocusTrap() !== null) {
				return;
			}
			this.#focusTrap = new ui_a11y.FocusTrap(popupNode, {
				initialFocus: ['[data-autofocus]', 'container'],
				isolateOutside: true,
				restoreFocus: true
			});
			// the focus is still on the initiator here and comes back to it on release
			this.#focusTrap.captureActiveElement();
			// exempts the overlay from the isolation the way main.popup does: an inert overlay takes no click to close
			const overlay = document.getElementById(`popup-window-overlay-${popup.getId()}`);
			main_core.Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
		}

		// the window is shown already, so no trap sets its initial focus again, and the focused node is gone
		// together with the old content
		#restoreInitialFocus() {
			const popupNode = this.#findPopupNode();
			const trap = this.#focusTrap ?? main_popup.PopupManager.getPopupById(popupNode?.id)?.getFocusTrap();
			if (trap?.isActive()) {
				trap.applyInitialFocus();
			}
		}
		#releaseFocusTrap() {
			this.#focusTrap?.destroy();
			this.#focusTrap = null;
		}
		close() {
			if (this.#hiding) {
				// a hide is already under way and #pendingHide holds the debt of its close: asking for one more
				// would land a second handler of the caller on a single close
				return;
			}
			if (this.#dialog) {
				// the hide begins here and #handleHide() captures it, as it does for a hide of the dialog itself
				this.#dialog.hide();
				return;
			}

			// there is no window to hide, so the openings in flight are devalued here
			++this.#openGeneration;
			const callback = this.#onAfterHide;
			this.#reset();
			this.#runAfterHide(callback);
		}

		// a window that is closing shows nothing on show(), and a destroyed one is gone from the popup registry
		#canShowDialog() {
			if (this.#hiding) {
				return false;
			}
			const popupId = this.#findPopupNode()?.id;
			return Boolean(popupId) && main_popup.PopupManager.getPopupById(popupId) !== null;
		}

		// the dialog is left behind for a new one: its close is settled here, so nothing of it lands on the next
		#discardDialog() {
			// a hide that began holds the debt of its close: the handler of the caller is still owed
			const pendingHide = this.#pendingHide;
			this.#dialog.unsubscribeAll();
			this.#pendingHide = null;
			this.#hiding = false;
			this.#reset();
			if (pendingHide) {
				this.#runAfterHide(pendingHide.callback);
			}
		}

		// the single place a hide is captured: the generation devalues the openings in flight and the handler
		// is taken before a new open() replaces it
		#handleHide() {
			this.#pendingHide ??= {
				generation: ++this.#openGeneration,
				callback: this.#onAfterHide
			};
			this.#hiding = true;
			this.#releaseFocusTrap();
		}
		#handleAfterHide() {
			const pendingHide = this.#pendingHide;

			// a hide that was captured is settled once: a landing of a hide nobody started is nothing to settle
			if (!pendingHide) {
				return;
			}
			this.#pendingHide = null;
			this.#hiding = false;
			if (pendingHide.generation === this.#openGeneration) {
				this.#reset();
			}
			this.#runAfterHide(pendingHide.callback);
		}
		#mount() {
			this.#app = ui_vue3.BitrixVue.createApp(RootApp, {
				objectId: this.#objectId,
				uniqueCode: this.#uniqueCode,
				initialTab: this.#initialTab,
				initialAccessRights: this.#initialAccessRights,
				mode: this.#mode,
				openChatInNewTab: this.#openChatInNewTab,
				closeDialog: this.close.bind(this)
			});
			this.#app.mount(this.#container);
		}
		#runAfterHide(onAfterHide) {
			if (typeof onAfterHide === 'function') {
				onAfterHide();
			}
		}
		#unmount() {
			if (this.#app) {
				this.#app.unmount();
				this.#app = null;
				this.#uniqueCode = null;
				this.#initialTab = null;
				this.#initialAccessRights = null;
				this.#mode = 'default';
				this.#openChatInNewTab = false;
			}
		}

		// called after the app is unmounted, so unmounting still reaches its nodes; the release is explicit but
		// idempotent today: ui.system.dialog builds its popup with cacheable: false, so main.popup destroys the
		// window itself right after a close
		#destroyDialog() {
			const popupId = this.#findPopupNode()?.id;
			if (popupId) {
				// the dialog keeps its popup private, but the window node carries the popup id
				main_popup.PopupManager.getPopupById(popupId)?.destroy();
			}
			this.#dialog = null;
			this.#container = null;
		}
		#reset() {
			// the generation is left alone: the start of the hide has already devalued the openings in flight,
			// and one more increment would cancel an opening started after the close
			this.#releaseFocusTrap();
			this.#unmount();
			this.#destroyDialog();
			this.#objectId = null;
			this.#initialTab = null;
			this.#initialAccessRights = null;
			this.#mode = 'default';
			this.#openChatInNewTab = false;
			this.#onAfterHide = null;
		}
		#isCurrentOpen(openGeneration) {
			return this.#openGeneration === openGeneration;
		}
	}

	exports.SharingPopupDialog = SharingPopupDialog;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX.Main, BX.UI.Accessibility, BX.UI.System, BX.Vue3, BX.Vue3.Components, BX.UI.IconSet, BX.UI, BX.UI.IconSet, window, BX.Disk.SharingEvents, BX.UI.System.Input.Vue, BX.UI.System.Menu, BX.UI.DatePicker, BX.UI.System.Typography.Vue, BX.Main, BX.UI.Vue3.Components, BX.UI.EntitySelector, BX.UI.Vue3.Components, BX);
//# sourceMappingURL=sharing-popup.bundle.js.map
