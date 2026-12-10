/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, tasks_v2_component_elements_growingTextArea, tasks_v2_provider_service_taskService, main_core, tasks_v2_const) {
	'use strict';

	const titleMeta = Object.freeze({
		id: tasks_v2_const.TaskField.Title,
		getTitle: (isTemplate, isRegular = false) => {
			if (isRegular) {
				return main_core.Loc.getMessage('TASKS_V2_REGULAR_TASK_TITLE_PLACEHOLDER');
			}
			if (isTemplate) {
				return main_core.Loc.getMessage('TASKS_V2_TEMPLATE_TITLE_PLACEHOLDER');
			}
			return main_core.Loc.getMessage('TASKS_V2_TITLE_PLACEHOLDER');
		},
		getEditLabel: (isTemplate, isRegular = false) => {
			if (isRegular) {
				return main_core.Loc.getMessage('TASKS_V2_REGULAR_TASK_TITLE_EDIT_LABEL');
			}
			if (isTemplate) {
				return main_core.Loc.getMessage('TASKS_V2_TEMPLATE_TITLE_EDIT_LABEL');
			}
			return main_core.Loc.getMessage('TASKS_V2_TITLE_EDIT_LABEL');
		}
	});

	// @vue/component
	const Title = {
		name: 'TaskTitle',
		components: {
			GrowingTextArea: tasks_v2_component_elements_growingTextArea.GrowingTextArea
		},
		inject: {
			task: {},
			taskId: {},
			isEdit: {},
			isTemplate: {},
			// Hosts that know nothing about regularity (compact card) keep the plain template wording.
			isRegular: {
				default: false
			},
			focusVisible: {
				default: true
			}
		},
		props: {
			disabled: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				titleMeta
			};
		},
		computed: {
			title: {
				get() {
					return this.task.title;
				},
				set(title) {
					void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
						title
					});
				}
			}
		},
		methods: {
			handleInput(title) {
				if (!this.isEdit) {
					this.title = title;
				}
			}
		},
		template: `
		<GrowingTextArea
			v-model="title"
			class="tasks-field-title print-padding-left-inset-md"
			:data-task-id="taskId"
			:data-task-field-id="titleMeta.id"
			:data-task-field-value="task.title"
			:data-testid="'tasks-title-field-' + taskId"
			data-field-container
			:placeholder="titleMeta.getTitle(isTemplate, isRegular)"
			:ariaLabel="titleMeta.getTitle(isTemplate, isRegular)"
			:editButtonLabel="titleMeta.getEditLabel(isTemplate, isRegular)"
			:initialFocusVisible="focusVisible"
			:readonly="!task.rights.edit || disabled"
			@input="handleInput"
		/>
	`
	};

	exports.Title = Title;
	exports.titleMeta = titleMeta;

})(this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {}, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Provider.Service, BX, BX.Tasks.V2.Const);
//# sourceMappingURL=title.bundle.js.map
