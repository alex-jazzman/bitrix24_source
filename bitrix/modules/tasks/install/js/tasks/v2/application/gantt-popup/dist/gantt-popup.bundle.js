/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, main_popup, ui_vue3, ui_vue3_mixins_locMixin, tasks_v2_core, ui_vue3_components_richLoc, ui_vue3_components_button, ui_system_input_vue, ui_system_typography_vue, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_const, tasks_v2_lib_analytics, tasks_v2_lib_entitySelectorDialog, tasks_v2_lib_relationError, tasks_v2_lib_relationTasksDialog, tasks_v2_provider_service_relationService, tasks_v2_provider_service_taskService, ui_system_menu_vue, ui_vue3_components_popup) {
	'use strict';

	const sectionCodeHelp = 'help';

	// @vue/component
	const GanttMenu = {
		components: {
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			id: {
				type: String,
				required: true
			},
			type: {
				type: String,
				required: true
			},
			bindElement: {
				type: HTMLElement,
				required: true
			}
		},
		emits: ['update:type', 'close'],
		computed: {
			menuOptions() {
				return {
					bindElement: this.bindElement,
					ariaLabel: this.loc('TASKS_V2_GANTT_POPUP_TYPE_MENU_ARIA_LABEL'),
					sections: [{
						code: sectionCodeHelp
					}],
					closeOnItemClick: false,
					items: [...Object.keys(this.types).map(type => ({
						title: this.types[type].title,
						subtitle: this.types[type].description,
						isSelected: type === this.type,
						onClick: () => {
							this.$emit('update:type', type);
							this.$emit('close');
						}
					})), {
						sectionCode: sectionCodeHelp,
						design: ui_system_menu_vue.MenuItemDesign.Accent2,
						title: this.loc('TASKS_V2_GANTT_TYPE_HELP'),
						icon: ui_iconSet_api_vue.Outline.QUESTION,
						onClick: () => this.showHelpDesk()
					}],
					offsetTop: 4,
					targetContainer: this.bindElement.closest('body')
				};
			},
			types() {
				return {
					finish_start: {
						title: this.loc('TASKS_V2_GANTT_FINISH_START'),
						description: this.loc('TASKS_V2_GANTT_FINISH_START_DESCRIPTION')
					},
					start_start: {
						title: this.loc('TASKS_V2_GANTT_START_START'),
						description: this.loc('TASKS_V2_GANTT_START_START_DESCRIPTION')
					},
					start_finish: {
						title: this.loc('TASKS_V2_GANTT_START_FINISH'),
						description: this.loc('TASKS_V2_GANTT_START_FINISH_DESCRIPTION')
					},
					finish_finish: {
						title: this.loc('TASKS_V2_GANTT_FINISH_FINISH'),
						description: this.loc('TASKS_V2_GANTT_FINISH_FINISH_DESCRIPTION')
					}
				};
			}
		},
		methods: {
			showHelpDesk() {
				top.BX.Helper.show('redirect=detail&code=18100344');
			}
		},
		template: `
		<BMenu :id="id" :options="menuOptions" @close="$emit('close')"/>
	`
	};

	const ganttPopupTaskFieldSelector = '[data-gantt-popup-task-field]';

	// @vue/component
	const GanttPopupContent = {
		components: {
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			UiButton: ui_vue3_components_button.Button,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			GanttMenu
		},
		inject: {
			// The popup is also mounted as a standalone app by GanttPopupApi, which provides nothing.
			analytics: {
				default: () => ({})
			},
			cardType: {
				default: tasks_v2_const.CardType.Full
			},
			embedded: {
				default: false
			}
		},
		props: {
			taskId: {
				type: [Number, String],
				required: true
			},
			close: {
				type: Function,
				required: true
			},
			freeze: {
				type: Function,
				required: true
			},
			unfreeze: {
				type: Function,
				required: true
			},
			updated: {
				type: Function,
				default: null
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				task: null,
				type: 'finish_start',
				taskDialogId: `tasks-v2-gantt-popup-task-dialog-${main_core.Text.getRandom(8).toLowerCase()}`,
				typeMenuId: `tasks-v2-gantt-popup-type-menu-${main_core.Text.getRandom(8).toLowerCase()}`,
				taskErrorId: `tasks-v2-gantt-popup-task-error-${main_core.Text.getRandom(8).toLowerCase()}`,
				isDialogShown: false,
				isMenuShown: false,
				error: null
			};
		},
		computed: {
			taskAriaLabel() {
				if (!this.task) {
					return this.loc('TASKS_V2_GANTT_POPUP_TASK');
				}
				return this.loc('TASKS_V2_GANTT_POPUP_TASK_ARIA_LABEL', {
					'#VALUE#': this.task.title
				});
			},
			typeTitle() {
				return {
					finish_start: this.loc('TASKS_V2_GANTT_FINISH_START'),
					start_start: this.loc('TASKS_V2_GANTT_START_START'),
					start_finish: this.loc('TASKS_V2_GANTT_START_FINISH'),
					finish_finish: this.loc('TASKS_V2_GANTT_FINISH_FINISH')
				}[this.type];
			},
			typeAriaLabel() {
				return this.loc('TASKS_V2_GANTT_POPUP_TYPE_ARIA_LABEL', {
					'#VALUE#': this.typeTitle
				});
			}
		},
		mounted() {
			this.syncFieldAccessibility();
		},
		updated() {
			this.syncFieldAccessibility();
		},
		beforeUnmount() {
			this.handleClose = null;
			if (this.isDialogShown) {
				this.isDialogShown = false;
				tasks_v2_lib_relationTasksDialog.ganttDialog.dialog.hide();
			}
		},
		methods: {
			showDialog() {
				if (this.isDialogShown) {
					return;
				}
				this.isDialogShown = true;
				this.freeze();
				this.handleClose = this.handleDialogClose;
				tasks_v2_lib_relationTasksDialog.ganttDialog.show({
					targetNode: this.$refs.task.$el,
					targetContainer: this.$refs.task.$el.closest('body'),
					taskId: this.taskId,
					ids: this.task ? [this.task.id] : [],
					analyticsContext: {
						params: this.analytics,
						cardType: this.cardType,
						embedded: this.embedded
					},
					onClose: items => this.handleClose?.(items[0])
				});
				tasks_v2_lib_relationTasksDialog.ganttDialog.dialog.getPopup().getPopupContainer().id = this.taskDialogId;
			},
			clearTask() {
				const taskField = this.$refs.task.$el;
				this.handleClose = null;
				this.task = null;
				this.error = null;
				this.$nextTick(() => taskField.focus());
			},
			handleDialogClose(item) {
				const taskField = this.$refs.task?.$el;
				if (!taskField) {
					return;
				}
				this.isDialogShown = false;
				this.unfreeze();
				tasks_v2_lib_entitySelectorDialog.restoreOpenerFocus(taskField);
				if (this.task && item && this.task.id === item.getId()) {
					return;
				}
				this.task = item ? {
					id: item.getId(),
					title: item.getTitle()
				} : null;
				this.error = null;
				if (this.task) {
					void this.checkDependence(this.task.id);
				}
			},
			showMenu() {
				if (this.isMenuShown) {
					return;
				}
				this.isMenuShown = true;
				this.freeze();
			},
			hideMenu() {
				this.isMenuShown = false;
				this.unfreeze();
			},
			showHelpDesk() {
				top.BX.Helper.show('redirect=detail&code=18127718');
			},
			handleTaskKeyDown(event) {
				if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.showDialog();
			},
			handleTypeKeyDown(event) {
				if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.showMenu();
			},
			syncFieldAccessibility() {
				this.syncField(this.$refs.task, this.taskAriaLabel);
				this.syncField(this.$refs.type, this.typeAriaLabel);
				const error = this.$refs.task.$el.querySelector('.ui-system-input-label.--error');
				if (error) {
					error.id = this.taskErrorId;
				}
			},
			syncField(field, ariaLabel) {
				field.$el.setAttribute('aria-label', ariaLabel);
				field.$refs.input.setAttribute('tabindex', '-1');
			},
			async checkDependence(dependentId) {
				this.error = await tasks_v2_provider_service_relationService.ganttService.checkDependence({
					taskId: this.taskId,
					dependentId
				});
			},
			async handleAdd() {
				this.close();
				const error = await tasks_v2_provider_service_relationService.ganttService.addDependence({
					taskId: this.taskId,
					dependentId: this.task.id,
					type: this.type
				});
				this.sendAnalytics(!error);
				if (error) {
					void tasks_v2_lib_relationError.relationError.setTaskId(this.taskId).showError(error, tasks_v2_const.TaskField.Gantt);
					return;
				}
				this.updated?.();
			},
			// The component `task` is the dependent task, so the counters come from the store.
			sendAnalytics(isSuccess) {
				const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(this.taskId);
				const group = tasks_v2_core.Core.getStore().getters[`${tasks_v2_const.Model.Groups}/getById`](task?.groupId);
				tasks_v2_lib_analytics.analytics.sendGanttAdd(this.analytics, {
					cardType: this.cardType,
					embedded: this.embedded,
					isSuccess,
					taskId: this.taskId,
					viewersCount: task?.auditorsIds?.length ?? 0,
					coexecutorsCount: task?.accomplicesIds?.length ?? 0,
					collabId: group?.type === tasks_v2_const.GroupType.Collab ? group.id : null
				});
			}
		},
		template: `
		<div class="tasks-field-gantt-popup" :data-testid="'tasks-gantt-popup-content-' + taskId">
			<div class="tasks-field-gantt-popup-header">
				<HeadlineMd>{{ loc('TASKS_V2_GANTT_POPUP_TITLE') }}</HeadlineMd>
				<button
					type="button"
					class="tasks-field-gantt-popup-icon-button"
					:data-testid="'tasks-gantt-popup-close-btn-' + taskId"
					:aria-label="loc('TASKS_V2_GANTT_POPUP_CLOSE_ARIA_LABEL')"
					@click="close"
				>
					<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
				</button>
			</div>
			<TextMd className="tasks-field-gantt-popup-description">
				<RichLoc :text="loc('TASKS_V2_GANTT_POPUP_DESCRIPTION')" placeholder="[helpdesk]">
					<template #helpdesk="{ text }">
						<button
							type="button"
							class="tasks-field-gantt-popup-description-help"
							:data-testid="'tasks-gantt-popup-help-btn-' + taskId"
							@click="showHelpDesk"
						>
							<BIcon :name="Outline.KNOWLEDGE_BASE" aria-hidden="true"/>
							<TextXs>{{ text }}</TextXs>
						</button>
					</template>
				</RichLoc>
			</TextMd>
			<div class="tasks-field-gantt-popup-task-field">
				<BInput
					:modelValue="task?.title ?? ''"
					:label="loc('TASKS_V2_GANTT_POPUP_TASK')"
					:ariaLabel="taskAriaLabel"
					dropdown
					clickable
					:error
					ref="task"
					:data-testid="'tasks-gantt-popup-task-field-' + taskId"
					role="combobox"
					aria-haspopup="dialog"
					:aria-expanded="String(isDialogShown)"
					:aria-controls="taskDialogId"
					tabindex="0"
					:data-gantt-popup-task-field="true"
					:aria-invalid="error ? 'true' : null"
					:aria-describedby="error ? taskErrorId : null"
					@click="showDialog"
					@keydown="handleTaskKeyDown"
				/>
				<button
					v-if="task"
					type="button"
					class="tasks-field-gantt-popup-task-clear"
					:data-testid="'tasks-gantt-popup-task-clear-btn-' + taskId"
					:aria-label="loc('TASKS_V2_GANTT_POPUP_TASK_CLEAR_ARIA_LABEL')"
					@click="clearTask"
				>
					<BIcon :name="Outline.CROSS_L" aria-hidden="true"/>
				</button>
			</div>
			<BInput
				:modelValue="typeTitle"
				:label="loc('TASKS_V2_GANTT_POPUP_TYPE')"
				:ariaLabel="typeAriaLabel"
				dropdown
				clickable
				:active="isMenuShown"
				ref="type"
				:data-testid="'tasks-gantt-popup-type-field-' + taskId"
				role="combobox"
				aria-haspopup="menu"
				aria-expanded="false"
				:aria-controls="typeMenuId"
				tabindex="0"
				:data-gantt-popup-type-field="true"
				@click="showMenu"
				@keydown="handleTypeKeyDown"
			/>
			<div class="tasks-field-gantt-popup-buttons">
				<UiButton
					:text="loc('TASKS_V2_GANTT_POPUP_ADD')"
					:style="AirButtonStyle.PRIMARY"
					:size="ButtonSize.LARGE"
					:disabled="Boolean(!task || error)"
					:data-testid="'tasks-gantt-popup-add-btn-' + taskId"
					@click="handleAdd"
				/>
				<UiButton
					:text="loc('TASKS_V2_GANTT_POPUP_CANCEL')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.LARGE"
					:data-testid="'tasks-gantt-popup-cancel-btn-' + taskId"
					@click="close"
				/>
			</div>
		</div>
		<GanttMenu
			v-if="isMenuShown"
			v-model:type="type"
			:id="typeMenuId"
			:bindElement="$refs.type.$el"
			@close="hideMenu"
		/>
	`
	};

	const popupId = 'tasks-gantt-popup';
	class GanttPopupApi {
		#params;
		#popup;
		#application;
		#onUpdate = null;
		constructor(params = {}) {
			this.#params = params;
		}
		onUpdate(callback) {
			this.#onUpdate = callback;
		}
		async showTo(bindElement, targetContainer) {
			if (main_popup.PopupManager.getPopupById(popupId)) {
				return;
			}
			const content = document.createElement('div');
			await this.#mountApplication(content);
			this.#popup = new main_popup.Popup({
				id: popupId,
				content,
				bindElement,
				targetContainer,
				padding: 14,
				width: 470,
				offsetTop: 4,
				cacheable: false,
				autoHide: true,
				closeByEsc: true,
				animation: 'fading',
				ariaLabel: main_core.Loc.getMessage('TASKS_V2_GANTT_POPUP_TITLE'),
				focusTrap: {
					initialFocus: ganttPopupTaskFieldSelector
				},
				bindOptions: {
					forceBindPosition: true
				},
				events: {
					onAfterClose: () => this.#unmountApplication()
				}
			});
			this.#popup.show();
		}
		destroy() {
			main_popup.PopupManager.getPopupById(popupId)?.destroy();
		}
		async #mountApplication(container) {
			await tasks_v2_core.Core.init();
			const application = ui_vue3.BitrixVue.createApp(GanttPopupContent, {
				...this.#params,
				close: () => this.#popup.close(),
				freeze: () => {
					this.#popup.setAutoHide(false);
					this.#popup.setClosingByEsc(false);
				},
				unfreeze: () => {
					this.#popup.setAutoHide(true);
					this.#popup.setClosingByEsc(true);
				},
				updated: this.#onUpdate
			});
			application.mixin(ui_vue3_mixins_locMixin.locMixin);
			application.mount(container);
			this.#application = application;
		}
		#unmountApplication() {
			this.#application.unmount();
		}
	}

	// @vue/component
	const GanttPopup = {
		name: 'TaskGanttPopup',
		components: {
			Popup: ui_vue3_components_popup.Popup,
			GanttPopupContent
		},
		inject: {
			taskId: {}
		},
		props: {
			bindElement: {
				type: HTMLElement,
				required: true
			}
		},
		emits: ['close'],
		computed: {
			options() {
				return {
					className: 'tasks-field-gantt-popup-container',
					bindElement: this.bindElement,
					padding: 14,
					width: 470,
					targetContainer: document.body,
					ariaLabel: this.loc('TASKS_V2_GANTT_POPUP_TITLE'),
					focusTrap: {
						initialFocus: ganttPopupTaskFieldSelector
					}
				};
			}
		},
		template: `
		<Popup
			v-slot="{ freeze, unfreeze }"
			:options
			@close="$emit('close')"
		>
			<GanttPopupContent
				:taskId
				:close="() => $emit('close')"
				:freeze
				:unfreeze
			/>
		</Popup>
	`
	};

	exports.GanttMenu = GanttMenu;
	exports.GanttPopup = GanttPopup;
	exports.GanttPopupApi = GanttPopupApi;

})(this.BX.Tasks.V2.Application = this.BX.Tasks.V2.Application || {}, BX, BX.Main, BX.Vue3, BX.Vue3.Mixins, BX.Tasks.V2, BX.UI.Vue3.Components, BX.Vue3.Components, BX.UI.System.Input.Vue, BX.UI.System.Typography.Vue, BX.UI.IconSet, window, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.UI.System.Menu, BX.UI.Vue3.Components);
//# sourceMappingURL=gantt-popup.bundle.js.map
