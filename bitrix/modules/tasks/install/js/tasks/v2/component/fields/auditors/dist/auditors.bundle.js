/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, main_core, tasks_v2_core, tasks_v2_const, tasks_v2_component_elements_participants, tasks_v2_lib_idUtils, tasks_v2_provider_service_taskService, tasks_v2_lib_analytics, ui_system_chip_vue, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_lib_fieldHighlighter, tasks_v2_lib_showLimit, tasks_v2_lib_entitySelectorDialog, tasks_v2_lib_userSelectorDialog) {
	'use strict';

	const auditorsMeta = Object.freeze({
		id: tasks_v2_const.TaskField.Auditors,
		title: main_core.Loc.getMessage('TASKS_V2_AUDITORS_TITLE')
	});

	// @vue/component
	const Auditors = {
		name: 'TaskAuditors',
		components: {
			Participants: tasks_v2_component_elements_participants.Participants
		},
		inject: {
			task: {},
			taskId: {},
			analytics: {},
			cardType: {}
		},
		setup() {
			return {
				CardType: tasks_v2_const.CardType,
				auditorsMeta
			};
		},
		computed: {
			dataset() {
				return {
					'data-task-id': this.taskId,
					'data-task-field-id': auditorsMeta.id,
					'data-task-field-value': this.task.auditorsIds.join(',')
				};
			},
			isEdit() {
				return tasks_v2_lib_idUtils.idUtils.isReal(this.taskId);
			},
			isTemplateTask() {
				return tasks_v2_lib_idUtils.idUtils.isTemplate(this.taskId);
			},
			isLocked() {
				return !tasks_v2_core.Core.getParams().restrictions.stakeholder.available;
			},
			featureId() {
				return tasks_v2_core.Core.getParams().restrictions.stakeholder.featureId;
			},
			auditorsCount() {
				return this.task.auditorsIds?.length ?? 0;
			}
		},
		methods: {
			update(auditorsIds, isIntermediateSelection = false, initialAuditorsIds) {
				const previousAuditorsIds = initialAuditorsIds ?? this.task.auditorsIds ?? [];
				const hasChanges = !isIntermediateSelection && (initialAuditorsIds ? auditorsIds.some(id => !initialAuditorsIds.includes(id)) : tasks_v2_provider_service_taskService.taskService.hasChanges(this.task, {
					auditorsIds
				})) && auditorsIds.length > 0 && auditorsIds.length >= previousAuditorsIds.length;
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					auditorsIds
				});
				if (hasChanges) {
					tasks_v2_lib_analytics.analytics.sendAddViewer(this.analytics, {
						cardType: this.cardType,
						taskId: main_core.Type.isNumber(this.taskId) ? this.taskId : 0,
						viewersCount: auditorsIds.length,
						coexecutorsCount: this.task.accomplicesIds?.length ?? 0
					});
				}
			}
		},
		template: `
		<Participants
			:taskId
			:context="auditorsMeta.id"
			:userIds="task.auditorsIds"
			:canAdd="task.rights.addAuditors"
			:canRemove="task.rights.edit"
			:forceEdit="!isEdit"
			:updateOnSelection="!isEdit && !isTemplateTask && cardType === CardType.Full"
			:dataset
			:isLocked
			:featureId
			:ariaLabel="loc('TASKS_V2_AUDITORS_TITLE')"
			ariaHaspopup="dialog"
			:clearAriaLabel="loc('TASKS_V2_AUDITORS_REMOVE_ARIA_LABEL')"
			useRemoveAll
			@update="update"
		/>
	`
	};

	// @vue/component
	const AuditorsChip = {
		components: {
			Chip: ui_system_chip_vue.Chip
		},
		inject: {
			task: {},
			taskId: {},
			analytics: {},
			cardType: {}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				auditorsMeta
			};
		},
		data() {
			return {
				isDialogShown: false,
				dialogAuditorsIds: []
			};
		},
		computed: {
			design() {
				return this.isSelected ? ui_system_chip_vue.ChipDesign.ShadowAccent : ui_system_chip_vue.ChipDesign.ShadowNoAccent;
			},
			isSelected() {
				return this.task.filledFields[auditorsMeta.id];
			},
			isLocked() {
				return !tasks_v2_core.Core.getParams().restrictions.stakeholder.available;
			},
			opensDialog() {
				return !this.isSelected && !this.isLocked;
			},
			ariaLabel() {
				return this.loc('TASKS_V2_AUDITORS_TITLE_CHIP');
			}
		},
		watch: {
			isDialogShown() {
				this.syncAria();
			}
		},
		mounted() {
			this.syncAria();
		},
		updated() {
			this.syncAria();
		},
		methods: {
			handleClick() {
				if (this.isSelected) {
					this.highlightField();
					return;
				}
				if (this.isLocked) {
					void tasks_v2_lib_showLimit.showLimit({
						featureId: tasks_v2_core.Core.getParams().restrictions.stakeholder.featureId,
						bindElement: this.$el
					});
					return;
				}
				this.isDialogShown = true;
				this.dialogAuditorsIds = [...this.task.auditorsIds];
				void tasks_v2_lib_userSelectorDialog.usersDialog.show({
					targetNode: this.$el,
					ids: this.task.auditorsIds,
					onClose: this.handleClose,
					onSelect: this.cardType === tasks_v2_const.CardType.Full && !tasks_v2_lib_idUtils.idUtils.isReal(this.taskId) && !tasks_v2_lib_idUtils.idUtils.isTemplate(this.taskId) ? this.handleDialogSelection : null,
					onDeselect: this.cardType === tasks_v2_const.CardType.Full && !tasks_v2_lib_idUtils.idUtils.isReal(this.taskId) && !tasks_v2_lib_idUtils.idUtils.isTemplate(this.taskId) ? this.handleDialogSelection : null
				});
			},
			handleDialogSelection() {
				const auditorsIds = tasks_v2_lib_userSelectorDialog.usersDialog.getDialog().getSelectedItems().map(item => item.getId());
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					auditorsIds
				});
			},
			handleClose(auditorsIds) {
				this.isDialogShown = false;
				const hasAddedAuditor = auditorsIds.some(id => !this.dialogAuditorsIds.includes(id));
				if (hasAddedAuditor) {
					this.highlightField();
					tasks_v2_lib_analytics.analytics.sendAddViewer(this.analytics, {
						cardType: this.cardType,
						taskId: main_core.Type.isNumber(this.taskId) ? this.taskId : 0,
						viewersCount: auditorsIds.length,
						coexecutorsCount: this.task.accomplicesIds?.length ?? 0
					});
				}
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					auditorsIds
				});
				tasks_v2_lib_entitySelectorDialog.restoreOpenerFocus(this.$el);
			},
			highlightField() {
				void tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(this.$root.$el).highlight(auditorsMeta.id);
			},
			syncAria() {
				const el = this.$el;
				if (!(el instanceof Element)) {
					return;
				}
				main_core.Dom.attr(el, 'role', 'button');
				main_core.Dom.attr(el, 'aria-haspopup', this.opensDialog ? 'dialog' : null);
				main_core.Dom.attr(el, 'aria-expanded', this.opensDialog ? String(this.isDialogShown) : null);
				main_core.Dom.attr(el, 'aria-label', this.ariaLabel);
			}
		},
		template: `
		<Chip
			v-if="isSelected || task.rights.addAuditors"
			:design
			:icon="Outline.OBSERVER"
			:lock="isLocked"
			:text="loc('TASKS_V2_AUDITORS_TITLE_CHIP')"
			:data-task-id="taskId"
			:data-task-chip-id="auditorsMeta.id"
			:data-task-chip-value="task.auditorsIds.join(',')"
			@click="handleClick"
		/>
	`
	};

	exports.Auditors = Auditors;
	exports.AuditorsChip = AuditorsChip;
	exports.auditorsMeta = auditorsMeta;

})(this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {}, BX, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Lib, BX.UI.System.Chip.Vue, BX.UI.IconSet, window, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=auditors.bundle.js.map
