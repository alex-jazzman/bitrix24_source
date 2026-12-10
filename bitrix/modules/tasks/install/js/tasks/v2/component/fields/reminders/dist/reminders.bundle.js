/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, ui_vue3_directives_hint, ui_system_typography_vue, ui_iconSet_api_vue, ui_vue3, ui_iconSet_outline, tasks_v2_const, tasks_v2_component_elements_hint, main_core, ui_system_chip_vue, tasks_v2_lib_fieldHighlighter, tasks_v2_lib_timezone) {
	'use strict';

	function createReminderTooltip(params) {
		return tasks_v2_component_elements_hint.tooltip(params);
	}

	const remindersMeta = Object.freeze({
		id: tasks_v2_const.TaskField.Reminders,
		title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_TITLE_CHIP') ?? '',
		recipientOrder: Object.freeze([tasks_v2_const.RemindTo.Responsible, tasks_v2_const.RemindTo.Creator, tasks_v2_const.RemindTo.Accomplice, tasks_v2_const.RemindTo.Myself]),
		to: {
			[tasks_v2_const.RemindTo.Responsible]: {
				icon: ui_iconSet_api_vue.Outline.PERSON,
				title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_RESPONSIBLE') ?? '',
				listTitle: getRecipientListTitle('RESPONSIBLE')
			},
			[tasks_v2_const.RemindTo.Creator]: {
				icon: ui_iconSet_api_vue.Outline.CROWN,
				title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_CREATOR') ?? '',
				listTitle: getRecipientListTitle('CREATOR')
			},
			[tasks_v2_const.RemindTo.Accomplice]: {
				icon: ui_iconSet_api_vue.Outline.GROUP,
				title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_ACCOMPLICE') ?? '',
				listTitle: getRecipientListTitle('ACCOMPLICE')
			},
			[tasks_v2_const.RemindTo.Myself]: {
				icon: ui_iconSet_api_vue.Outline.BOOKMARK,
				title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_MYSELF') ?? '',
				listTitle: getRecipientListTitle('MYSELF')
			}
		},
		by: {
			[tasks_v2_const.RemindBy.Date]: main_core.Loc.getMessage('TASKS_V2_REMINDERS_REMIND_BY_DATE') ?? '',
			[tasks_v2_const.RemindBy.Deadline]: main_core.Loc.getMessage('TASKS_V2_REMINDERS_REMIND_BY_DEADLINE') ?? ''
		},
		via: {
			[tasks_v2_const.RemindVia.Notification]: {
				icon: ui_iconSet_api_vue.Outline.EMPTY_MESSAGE,
				title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_SEND_VIA_NOTIFICATION') ?? '',
				shortTitle: getViaShortTitle('NOTIFICATION'),
				design: ui_system_chip_vue.ChipDesign.Tinted
			},
			[tasks_v2_const.RemindVia.Email]: {
				icon: ui_iconSet_api_vue.Outline.MAIL,
				title: main_core.Loc.getMessage('TASKS_V2_REMINDERS_SEND_VIA_EMAIL') ?? '',
				shortTitle: getViaShortTitle('EMAIL'),
				design: ui_system_chip_vue.ChipDesign.Tinted
			}
		}
	});
	function getRecipientListTitle(recipient) {
		const listTitle = main_core.Loc.getMessage(`TASKS_V2_REMINDERS_RECIPIENT_${recipient}_LIST`);
		return main_core.Type.isStringFilled(listTitle) ? listTitle : main_core.Loc.getMessage(`TASKS_V2_REMINDERS_RECIPIENT_${recipient}`) ?? '';
	}
	function getViaShortTitle(via) {
		const short = main_core.Loc.getMessage(`TASKS_V2_REMINDERS_SEND_VIA_${via}_SHORT`);
		return main_core.Type.isStringFilled(short) ? short : main_core.Loc.getMessage(`TASKS_V2_REMINDERS_SEND_VIA_${via}`) ?? '';
	}

	const editorExtensionName = 'tasks.v2.component.fields.reminders.editor';
	const listExtensionName = 'tasks.v2.component.fields.reminders.list';
	function loadReminderEditorExtension() {
		return main_core.Runtime.loadExtension(editorExtensionName);
	}
	function loadReminderListExtension() {
		return main_core.Runtime.loadExtension(listExtensionName);
	}
	const AsyncReminderSheet = ui_vue3.defineAsyncComponent(async () => {
		const {
			ReminderSheet
		} = await loadReminderEditorExtension();
		return ReminderSheet;
	});
	const AsyncRemindersSheet = ui_vue3.defineAsyncComponent(async () => {
		const {
			RemindersSheet
		} = await loadReminderListExtension();
		return RemindersSheet;
	});
	async function showLazyScopeDialog(options) {
		const {
			showScopeDialog
		} = await loadReminderEditorExtension();
		return showScopeDialog(options);
	}

	const Reminders = ui_vue3.defineComponent({
		name: 'TasksReminders',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			TextMd: ui_system_typography_vue.TextMd,
			RemindersSheet: AsyncRemindersSheet,
			ReminderSheet: AsyncReminderSheet
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			isSheetShown: {
				type: Boolean,
				required: true
			},
			isListSheetShown: {
				type: Boolean,
				required: true
			},
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		emits: ['update:isSheetShown', 'update:isListSheetShown'],
		setup() {
			return {
				task: ui_vue3.inject('task'),
				taskId: ui_vue3.inject('taskId'),
				remindersMeta,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			text() {
				return this.loc('TASKS_V2_REMINDERS_TITLE', {
					'#NUMBER#': this.task.numberOfReminders
				});
			},
			readonly() {
				return !this.task.rights.reminder;
			},
			isCompleted() {
				return this.task.status === tasks_v2_const.TaskStatus.Completed;
			},
			tooltip() {
				return () => createReminderTooltip({
					text: this.loc('TASKS_V2_REMINDERS_ADD'),
					popupOptions: {
						offsetLeft: this.$refs.add.offsetWidth / 2
					}
				});
			}
		},
		watch: {
			isCompleted(completed) {
				if (completed) {
					this.setSheetShown(false);
					this.setListSheetShown(false);
				}
			}
		},
		methods: {
			async openSheet() {
				await loadReminderEditorExtension();
				this.setSheetShown(true);
			},
			setSheetShown(isShown) {
				this.$emit('update:isSheetShown', isShown);
			},
			setListSheetShown(isShown) {
				this.$emit('update:isListSheetShown', isShown);
			}
		},
		template: `
		<div
			v-if="!isCompleted"
			class="tasks-field-reminders"
			:data-task-id="taskId"
			:data-task-field-id="remindersMeta.id"
			data-testid="tasks-reminders"
		>
			<div class="tasks-field-reminders-title">
				<button
					type="button"
					class="tasks-field-reminders-main"
					:class="{ '--readonly': readonly }"
					ref="title"
					aria-haspopup="dialog"
					:aria-expanded="isListSheetShown"
					data-testid="tasks-reminders-open-list-btn"
					@click="setListSheetShown(true)"
				>
					<BIcon :name="Outline.NOTIFICATION" aria-hidden="true"/>
					<TextMd accent>{{ text }}</TextMd>
				</button>
				<div
					v-if="!readonly"
					v-hint="tooltip"
					class="tasks-field-reminders-edit-container"
				>
					<button
						type="button"
						class="tasks-field-reminders-icon"
						ref="add"
						data-testid="tasks-reminders-add-btn"
						:aria-label="loc('TASKS_V2_REMINDERS_ADD')"
						aria-haspopup="dialog"
						:aria-expanded="isSheetShown"
						@click="openSheet"
					>
						<BIcon :name="Outline.PLUS_L" hoverable aria-hidden="true"/>
					</button>
				</div>
			</div>
		</div>
		<ReminderSheet
			v-if="isSheetShown && !isCompleted"
			:sheetBindProps
			@close="setSheetShown(false)"
		/>
		<RemindersSheet
			v-if="isListSheetShown && !isCompleted"
			:sheetBindProps
			@close="setListSheetShown(false)"
		/>
	`
	});

	const RemindersChip = ui_vue3.defineComponent({
		name: 'TasksRemindersChip',
		components: {
			Chip: ui_system_chip_vue.Chip,
			ReminderSheet: AsyncReminderSheet
		},
		props: {
			isSheetShown: {
				type: Boolean,
				required: true
			},
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		emits: ['update:isSheetShown'],
		setup() {
			return {
				task: ui_vue3.inject('task'),
				taskId: ui_vue3.inject('taskId'),
				remindersMeta,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			design() {
				return this.isSelected ? ui_system_chip_vue.ChipDesign.ShadowAccent : ui_system_chip_vue.ChipDesign.ShadowNoAccent;
			},
			isSelected() {
				return this.task.filledFields[remindersMeta.id];
			},
			isCompleted() {
				return this.task.status === tasks_v2_const.TaskStatus.Completed;
			},
			opensSheet() {
				return !this.isSelected;
			}
		},
		watch: {
			isCompleted(completed) {
				if (completed) {
					this.setSheetShown(false);
				}
			},
			isSheetShown() {
				this.syncAria();
			},
			opensSheet() {
				this.syncAria();
			}
		},
		mounted() {
			this.syncAria();
		},
		methods: {
			syncAria() {
				const el = this.$refs.chip?.$el;
				if (!el) {
					return;
				}
				main_core.Dom.attr(el, 'role', 'button');
				main_core.Dom.attr(el, 'aria-haspopup', this.opensSheet ? 'dialog' : null);
				main_core.Dom.attr(el, 'aria-expanded', this.opensSheet ? String(this.isSheetShown) : null);
			},
			handleKeydown(event) {
				if (event.key !== ' ') {
					return;
				}
				event.preventDefault();
				void this.handleClick();
			},
			async handleClick() {
				if (this.isSelected) {
					this.highlightField();
					return;
				}
				await this.openSheet();
			},
			async openSheet() {
				await loadReminderEditorExtension();
				this.setSheetShown(true);
			},
			highlightField() {
				const root = this.$root?.$el;
				if (root) {
					void tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(root).highlight(remindersMeta.id);
				}
			},
			setSheetShown(isShown) {
				this.$emit('update:isSheetShown', isShown);
			}
		},
		template: `
		<Chip
			v-if="!isCompleted && (isSelected || task.rights.reminder)"
			:design
			:icon="Outline.NOTIFICATION"
			:text="loc('TASKS_V2_REMINDERS_TITLE_CHIP')"
			:data-task-id="taskId"
			:data-task-chip-id="remindersMeta.id"
			data-testid="tasks-reminders-chip"
			ref="chip"
			@click="handleClick"
			@keydown="handleKeydown"
		/>
		<ReminderSheet
			v-if="isSheetShown && !isCompleted"
			:sheetBindProps
			@close="setSheetShown(false)"
		/>
	`
	});

	const settings = main_core.Extension.getSettings('tasks.v2.component.fields.reminders');
	const defaultTimeZone = 'UTC';
	function normalizeProfileTimeZone(timeZone) {
		if (!main_core.Type.isStringFilled(timeZone) || timeZone.trim() === '') {
			return defaultTimeZone;
		}
		try {
			new Intl.DateTimeFormat('en-US', {
				timeZone
			}).format(0);
			return timeZone;
		} catch {
			return defaultTimeZone;
		}
	}
	const profileTimeZone = normalizeProfileTimeZone(settings.get('timeZone'));
	function getProfileTimeZone() {
		return profileTimeZone;
	}
	function getProfileDate(dateTs, timeZone = getProfileTimeZone()) {
		return new Date(dateTs + tasks_v2_lib_timezone.timezone.getOffset(dateTs, timeZone));
	}
	function formatProfileDate(date) {
		return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
	}
	function formatProfileTime(date) {
		return [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
	}

	exports.AsyncReminderSheet = AsyncReminderSheet;
	exports.AsyncRemindersSheet = AsyncRemindersSheet;
	exports.Reminders = Reminders;
	exports.RemindersChip = RemindersChip;
	exports.createReminderTooltip = createReminderTooltip;
	exports.formatProfileDate = formatProfileDate;
	exports.formatProfileTime = formatProfileTime;
	exports.getProfileDate = getProfileDate;
	exports.getProfileTimeZone = getProfileTimeZone;
	exports.loadReminderEditorExtension = loadReminderEditorExtension;
	exports.loadReminderListExtension = loadReminderListExtension;
	exports.normalizeProfileTimeZone = normalizeProfileTimeZone;
	exports.remindersMeta = remindersMeta;
	exports.showLazyScopeDialog = showLazyScopeDialog;

})(this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {}, BX.Vue3.Directives, BX.UI.System.Typography.Vue, BX.UI.IconSet, BX.Vue3, window, BX.Tasks.V2.Const, BX.Tasks.V2.Component.Elements, BX, BX.UI.System.Chip.Vue, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=reminders.bundle.js.map
