/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_vue3_mixins_locMixin, ui_a11y, tasks_v2_lib_analytics, tasks_v2_application_taskCard, tasks_v2_lib_idUtils, tasks_v2_provider_service_taskService, tasks_v2_core, tasks_v2_const, tasks_v2_model_users, ui_vue3_vuex, ui_notificationManager, ui_uploader_tileWidget, ui_vue3_components_button, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_component_addTaskButton, tasks_v2_component_fields_title, tasks_v2_component_fields_importance, tasks_v2_component_fields_description, tasks_v2_component_elements_fieldList, tasks_v2_component_dropZone, tasks_v2_component_fields_responsible, tasks_v2_component_fields_deadline, tasks_v2_component_fields_checkList, tasks_v2_component_fields_files, tasks_v2_component_fields_group, tasks_v2_lib_interactionSignal, tasks_v2_provider_service_fileService, tasks_v2_provider_service_viewersService, main_popup, tasks_v2_component_elements_hint, tasks_v2_lib_fieldHighlighter, tasks_v2_lib_ahaMoments) {
	'use strict';

	// @vue/component
	const FullCardButton = {
		components: {
			Hint: tasks_v2_component_elements_hint.Hint,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			compactCardFocus: {
				default: null
			},
			analytics: {},
			task: {},
			taskId: {}
		},
		props: {
			isOpening: {
				type: Boolean,
				required: true
			}
		},
		emits: ['update:isOpening'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isHintShown: false,
				hintBindElement: null,
				showAuditorsHint: false,
				auditorsHintBindElement: null,
				reasonId: `tasks-compact-card-full-button-reason-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			checkLists() {
				return this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](this.task.checklist);
			},
			isDisabled() {
				return this.isUploading || this.isCheckListUploading;
			},
			isUploading() {
				return tasks_v2_provider_service_fileService.fileService.get(this.taskId).isUploading();
			},
			isCheckListUploading() {
				return this.task.checklist?.some(itemId => tasks_v2_provider_service_fileService.fileService.get(itemId, tasks_v2_provider_service_fileService.EntityTypes.CheckListItem).isUploading());
			},
			hasAuditors() {
				return Array.isArray(this.task?.auditorsIds) && this.task.auditorsIds.length > 0;
			},
			hasAccomplices() {
				return Array.isArray(this.task?.accomplicesIds) && this.task.accomplicesIds.length > 0;
			},
			isCreatedFromCheckListItem() {
				return Number(this.task?.checkListItemId) > 0;
			},
			// A checklist item hands its accomplice over as well, and it may have no auditor at all.
			hasTransferredParticipants() {
				if (this.isCreatedFromCheckListItem) {
					return this.hasAuditors || this.hasAccomplices;
				}
				return this.hasAuditors;
			},
			participantsHintTitle() {
				return this.isCreatedFromCheckListItem ? this.loc('TASKS_V2_TCC_CHECK_LIST_ITEM_HINT_TITLE') : this.loc('TASKS_V2_TCC_AUDITORS_HINT_TITLE');
			},
			auditorsHintOptions() {
				return {
					closeIcon: true,
					offsetLeft: -60,
					angle: {
						offset: 140
					},
					bindOptions: {
						forceBindPosition: true,
						forceTop: true,
						position: 'top'
					},
					focusTrap: {
						initialFocus: false,
						...(this.compactCardFocus ? {
							looped: true,
							startBoundary: () => this.compactCardFocus.getShellBoundary('last'),
							endBoundary: () => this.compactCardFocus.getShellBoundary('first'),
							restoreFocus: () => this.compactCardFocus.getHintRestoreTarget(this.getFullCardButton())
						} : {})
					}
				};
			}
		},
		watch: {
			isDisabled() {
				this.syncAria();
			}
		},
		mounted() {
			this.syncAria();

			// Show the hint if the source of the task handed its participants over
			if (this.hasTransferredParticipants && this.isParticipantsHintAllowed() && tasks_v2_lib_ahaMoments.ahaMoments.shouldShow(tasks_v2_const.Option.AhaAuditorsInCompactFormPopup)) {
				tasks_v2_lib_ahaMoments.ahaMoments.setActive(tasks_v2_const.Option.AhaAuditorsInCompactFormPopup);
				this.participantsHintActive = true;
				this.$nextTick(async () => {
					if (!this.isParticipantsHintAllowed()) {
						this.closeAuditorsHint();
						return;
					}

					// Bind to the button element
					this.auditorsHintBindElement = this.$refs.fullCardButtonContainer;
					this.showAuditorsHint = true;
					await this.$nextTick();
					if (!this.isParticipantsHintAllowed() || !this.showAuditorsHint) {
						this.closeAuditorsHint();
						return;
					}
					const hint = this.$refs.participantsHint;
					const popup = main_popup.PopupManager.getPopupById(hint?.getContainer()?.id);
					if (popup && this.compactCardFocus) {
						this.releaseParticipantsHint = this.compactCardFocus.registerParticipantsHint({
							identity: popup,
							getContainer: () => hint.getContainer(),
							close: () => popup.close()
						});
					}
				});
			}
		},
		beforeUnmount() {
			this.participantsHintUnmounted = true;
			this.releaseParticipantsHint?.();
			this.releaseParticipantsHint = null;
			this.closeAuditorsHint();
			this.dismissHint();
		},
		methods: {
			isParticipantsHintAllowed() {
				return !this.participantsHintUnmounted && (!this.compactCardFocus || this.compactCardFocus.isShellActive());
			},
			getFullCardButton() {
				return this.$refs.fullCardButtonContainer?.querySelector('.tasks-compact-card-full-button') ?? null;
			},
			handleClick() {
				if (this.isUploading) {
					this.highlightFiles();
				} else if (this.isCheckListUploading) {
					this.highlightChecklist();
				} else {
					this.openFullCard();
				}
			},
			syncAria() {
				const button = this.getFullCardButton();
				if (!button) {
					return;
				}
				main_core.Dom.attr(button, 'aria-disabled', this.isDisabled ? 'true' : null);
				main_core.Dom.attr(button, 'aria-describedby', this.isDisabled ? this.reasonId : null);

				// ui.buttons styles the disabled look via [disabled]/.ui-btn-disabled. We keep the
				// button in tab order (no native disabled), so drive the visual state by the class.
				main_core.Dom.toggleClass(button, 'ui-btn-disabled', this.isDisabled);
			},
			highlightFiles() {
				this.hintBindElement = tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(this.$root.$el).addChipHighlight(tasks_v2_const.TaskField.Files).getChipContainer(tasks_v2_const.TaskField.Files);
				this.showHint();
			},
			highlightChecklist() {
				this.hintBindElement = tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(this.$root.$el).addChipHighlight(tasks_v2_const.TaskField.CheckList).getChipContainer(tasks_v2_const.TaskField.CheckList);
				this.showHint();
			},
			showHint() {
				this.dismissHint();

				// Esc is intentionally excluded here: on keyup main.popup's checkEscPressed
				// closes the top popup (the hint) by z-index, leaving the shell open; a second
				// Esc closes the shell. Other keys dismiss the hint (preserved behavior).
				this.onHintKeyDown = event => {
					if (event.key === 'Escape') {
						return;
					}
					this.dismissHint();
				};
				main_core.Event.bind(window, 'keydown', this.onHintKeyDown);
				this.isHintShown = true;
			},
			dismissHint() {
				if (this.onHintKeyDown) {
					main_core.Event.unbind(window, 'keydown', this.onHintKeyDown);
					this.onHintKeyDown = null;
				}
				this.isHintShown = false;
			},
			openFullCard() {
				if (this.isOpening) {
					return;
				}
				this.$emit('update:isOpening', true);
				const features = tasks_v2_core.Core.getParams().features;
				tasks_v2_lib_analytics.analytics.sendOpenFullCard(this.analytics);
				const canOpenFullCard = features.isV2Enabled || main_core.Type.isArray(features.allowedGroups) && features.allowedGroups.includes(this.task.groupId);
				if (canOpenFullCard) {
					main_core.Event.EventEmitter.emit(`${tasks_v2_const.EventName.OpenFullCard}:${this.taskId}`, this.taskId);
				} else {
					main_core.Event.EventEmitter.emit(`${tasks_v2_const.EventName.OpenSliderCard}:${this.taskId}`, {
						task: this.task,
						checkLists: this.checkLists
					});
				}
			},
			closeAuditorsHint() {
				if (!this.participantsHintActive && !this.showAuditorsHint) {
					return;
				}
				this.showAuditorsHint = false;
				this.participantsHintActive = false;
				this.auditorsHintBindElement = null;
				tasks_v2_lib_ahaMoments.ahaMoments.setInactive(tasks_v2_const.Option.AhaAuditorsInCompactFormPopup);
			},
			handleAuditorsHintLinkClick() {
				tasks_v2_lib_ahaMoments.ahaMoments.setShown(tasks_v2_const.Option.AhaAuditorsInCompactFormPopup);
				const popup = main_popup.PopupManager.getPopupById(this.$refs.participantsHint?.getContainer()?.id);
				if (popup) {
					popup.close();
				} else {
					this.closeAuditorsHint();
				}
			}
		},
		template: `
		<div
			ref="fullCardButtonContainer"
			class="tasks-compact-card-full-button-container"
			:class="{ '--disabled': isDisabled }"
		>
			<UiButton
				class="tasks-compact-card-full-button"
				:text="loc('TASKS_V2_TCC_FULL_CARD_BTN')"
				:size="ButtonSize.SMALL"
				:style="AirButtonStyle.PLAIN_NO_ACCENT"
				:loading="isOpening"
				:dataset="{taskButtonId: 'full'}"
				@click="handleClick"
			/>
			<span :id="reasonId" class="tasks-compact-card-vh">{{ loc('TASKS_V2_TCC_FULL_CARD_DISABLED_REASON') }}</span>
			<Hint
				ref="participantsHint"
				v-if="showAuditorsHint"
				:bindElement="auditorsHintBindElement"
				@close="closeAuditorsHint"
				:options="auditorsHintOptions"
			>
				<div class="tasks-compact-card-full-button-auditors-hint --ui-context-edge-dark">
					<div class="tasks-compact-card-full-button-auditors-hint-title">
						{{ participantsHintTitle }}
					</div>
					<div class="tasks-compact-card-full-button-auditors-hint-content">
						{{ loc('TASKS_V2_TCC_AUDITORS_HINT_CONTENT') }}
					</div>
					<button
						type="button"
						class="tasks-compact-card-full-button-auditors-hint-link"
						@click.stop="handleAuditorsHintLinkClick"
					>
						{{ loc('TASKS_V2_TCC_AUDITORS_HINT_DO_NOT_SHOW_AGAIN') }}
					</button>
				</div>
			</Hint>
		</div>
		<Hint
			v-if="isHintShown"
			:bindElement="hintBindElement"
			@close="dismissHint"
		>
			{{ loc('TASKS_V2_TCC_FILE_IS_UPLOADING') }}
		</Hint>
	`
	};

	// @vue/component
	const App = {
		name: 'TaskCompactCard',
		components: {
			FieldTitle: tasks_v2_component_fields_title.Title,
			DescriptionInline: tasks_v2_component_fields_description.DescriptionInline,
			Importance: tasks_v2_component_fields_importance.Importance,
			FieldList: tasks_v2_component_elements_fieldList.FieldList,
			UiButton: ui_vue3_components_button.Button,
			AddTaskButton: tasks_v2_component_addTaskButton.AddTaskButton,
			CheckList: tasks_v2_component_fields_checkList.CheckList,
			FullCardButton,
			DropZone: tasks_v2_component_dropZone.DropZone
		},
		mixins: [ui_uploader_tileWidget.DragOverMixin],
		provide() {
			return {
				settings: tasks_v2_core.Core.getParams(),
				analytics: this.analytics,
				focusVisible: this.focusVisible,
				cardType: tasks_v2_const.CardType.Compact,
				/** @type { TaskModel } */
				task: ui_vue3.computed(() => tasks_v2_provider_service_taskService.taskService.getStoreTask(this.taskId)),
				/** @type { number | string } */
				taskId: ui_vue3.computed(() => this.taskId),
				/** @type { boolean } */
				isEdit: ui_vue3.computed(() => false),
				/** @type { boolean } */
				isTemplate: ui_vue3.computed(() => tasks_v2_lib_idUtils.idUtils.isTemplate(this.taskId))
			};
		},
		props: {
			id: {
				type: [Number, String],
				required: true
			},
			initialTask: {
				/**
				 * @type TaskModel
				 */
				type: Object,
				required: true
			},
			analytics: {
				type: Object,
				default: () => ({})
			},
			focusVisible: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			return {
				ButtonSize: ui_vue3_components_button.ButtonSize,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				Outline: ui_iconSet_api_vue.Outline,
				EntityTypes: tasks_v2_provider_service_fileService.EntityTypes
			};
		},
		data() {
			return {
				taskId: this.id,
				openingFullCard: false,
				isCheckListPopupShown: false,
				checkListId: 0,
				creationError: false,
				popupCount: 0
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				titleFieldOffsetHeight: `${tasks_v2_const.Model.Interface}/titleFieldOffsetHeight`,
				currentUserId: `${tasks_v2_const.Model.Interface}/currentUserId`,
				deadlineUserOption: `${tasks_v2_const.Model.Interface}/deadlineUserOption`,
				defaultDeadlineTs: `${tasks_v2_const.Model.Interface}/defaultDeadlineTs`,
				stateFlags: `${tasks_v2_const.Model.Interface}/stateFlags`,
				templateStateFlags: `${tasks_v2_const.Model.Interface}/templateStateFlags`
			}),
			task() {
				return tasks_v2_provider_service_taskService.taskService.getStoreTask(this.taskId);
			},
			isTemplate() {
				return tasks_v2_lib_idUtils.idUtils.isTemplate(this.taskId);
			},
			group() {
				return this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.task.groupId);
			},
			checklist() {
				if (!this.task.checklist) {
					return [];
				}
				return this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](this.task.checklist);
			},
			fields() {
				return [{
					title: tasks_v2_component_fields_responsible.responsibleMeta.getTitle(false),
					component: tasks_v2_component_fields_responsible.Responsible,
					props: {
						taskId: this.taskId,
						isSingle: true,
						isTemplate: this.isTemplate
					}
				}, {
					title: tasks_v2_component_fields_deadline.deadlineMeta.title,
					component: tasks_v2_component_fields_deadline.Deadline,
					props: {
						taskId: this.taskId,
						isTemplate: this.isTemplate,
						isAutonomous: true,
						isHovered: false
					}
				}, tasks_v2_core.Core.getParams().features.disk && {
					chip: {
						component: tasks_v2_component_fields_files.FilesChip,
						props: {
							taskId: this.taskId
						}
					}
				}, {
					chip: {
						component: tasks_v2_component_fields_checkList.CheckListChip,
						props: {
							isAnySheetShown: this.isCheckListPopupShown
						},
						events: {
							showCheckList: this.showCheckListPopup
						}
					}
				}, tasks_v2_core.Core.getParams().features.isProjectsEnabled && {
					chip: {
						component: tasks_v2_component_fields_group.GroupChip
					}
				}].filter(field => field);
			},
			primaryFields() {
				return this.getFields(new WeakMap([[tasks_v2_component_fields_responsible.Responsible, true], [tasks_v2_component_fields_deadline.Deadline, true]]));
			},
			chips() {
				return this.fields.filter(({
					chip
				}) => chip).map(({
					chip
				}) => chip);
			},
			isDiskModuleInstalled() {
				return tasks_v2_core.Core.getParams().features.disk;
			}
		},
		created() {
			const flags = this.isTemplate ? this.templateStateFlags : this.stateFlags;
			this.insert({
				...this.initialTask,
				id: this.taskId,
				creator: {
					id: this.currentUserId,
					isDeleted: false
				},
				responsibleIds: [this.currentUserId],
				deadlineTs: this.initialTask.deadlineTs ?? this.defaultDeadlineTs,
				// a deadline coming from outside is the user's own, the auto default is not
				deadlineManuallySet: !main_core.Type.isNil(this.initialTask.deadlineTs),
				needsControl: flags.needsControl ?? null,
				matchesWorkTime: flags.matchesWorkTime ?? null,
				allowsTimeTracking: flags.allowsTimeTracking ?? null,
				requireResult: tasks_v2_core.Core.getParams().restrictions.requiredResult.available && (flags.defaultRequireResult ?? false),
				allowsChangeDeadline: this.deadlineUserOption.canChangeDeadline,
				requireDeadlineChangeReason: this.deadlineUserOption.requireDeadlineChangeReason,
				maxDeadlineChangeDate: this.deadlineUserOption.maxDeadlineChangeDate,
				maxDeadlineChanges: this.deadlineUserOption.maxDeadlineChanges
			});
			void tasks_v2_provider_service_fileService.fileService.get(this.taskId).list(this.task.fileIds);
			tasks_v2_lib_analytics.analytics.sendClickCreate(this.analytics, {
				collabId: this.group?.type === tasks_v2_const.GroupType.Collab ? this.group.id : null,
				cardType: tasks_v2_const.CardType.Compact,
				viewersCount: this.initialTask?.auditorsIds?.length ?? 0,
				coexecutorsCount: this.initialTask?.accomplicesIds?.length ?? 0
			});
		},
		mounted() {
			this.resizeObserver = new ResizeObserver(async entries => {
				const title = entries.find(({
					target
				}) => target === this.$refs.title);
				if (title) {
					await this.updateTitleFieldOffsetHeight(title.contentRect.height);
				}
			});
			this.resizeObserver.observe(this.$refs.title);
			this.syncCloseButtonAria();
			this.subscribeEvents();
			tasks_v2_lib_interactionSignal.interactionSignal.start(this.taskId);
		},
		updated() {
			this.syncCloseButtonAria();
		},
		beforeUnmount() {
			this.resizeObserver?.disconnect();
			this.unsubscribeEvents();
		},
		unmounted() {
			if (this.openingFullCard === false) {
				this.destroy();
			}
		},
		methods: {
			...ui_vue3_vuex.mapActions(tasks_v2_const.Model.Tasks, ['insert', 'delete']),
			...ui_vue3_vuex.mapActions(tasks_v2_const.Model.Interface, ['updateTitleFieldOffsetHeight']),
			getFields(map) {
				return this.fields.filter(({
					component
				}) => map.get(component));
			},
			close() {
				main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.CloseCard}:${this.id}`);
			},
			// UiButton renders its <button> through ui.buttons and forwards no aria-*, so ARIA goes on the live nodes.
			// ui.buttons replaces the icon node when the icon changes, hence the resync after every re-render.
			syncCloseButtonAria() {
				const button = this.$refs.main?.querySelector('.tasks-compact-card-fields-close');
				if (!button) {
					return;
				}
				main_core.Dom.attr(button, 'aria-label', this.loc('TASKS_V2_TCC_CLOSE_BTN'));
				const icon = button.querySelector('.ui-icon-set');
				if (icon) {
					main_core.Dom.attr(icon, 'aria-hidden', 'true');
				}
			},
			async addTask() {
				const checklists = this.checklist;
				const [id, error] = await tasks_v2_provider_service_taskService.taskService.add({
					task: this.task,
					view: true,
					// SC-003 (AC-013): the server marker keeps its narrow meaning - the user
					// picked a non-empty deadline; the draft flag also covers a manual clear.
					deadlineManuallySet: this.task.deadlineManuallySet === true && this.task.deadlineTs > 0
				});
				if (!id) {
					this.creationError = true;
					ui_notificationManager.Notifier.notifyViaBrowserProvider({
						id: 'task-notify-add-error',
						text: error.message
					});
					this.sendAddTaskAnalytics(false, checklists);
					return;
				}
				this.taskId = id;

				// The task is the server's already, so nothing below may keep the form open: a form left open on a
				// created task offers a repeat, and a repeat of a task born from an item is refused as a taken item.
				try {
					this.showTaskAddedNotification();
					this.sendAddTaskAnalytics(true, checklists);
					tasks_v2_lib_analytics.analytics.sendDescription(this.analytics, {
						hasDescription: main_core.Type.isStringFilled(this.task?.description),
						hasScroll: this.$refs?.description?.hasScroll(),
						cardType: tasks_v2_const.CardType.Compact
					});
					tasks_v2_provider_service_fileService.fileService.replace(this.id, id);
					main_core_events.EventEmitter.emit(tasks_v2_const.EventName.LegacyTasksTaskEvent, new main_core_events.BaseEvent({
						data: id,
						compatData: ['ADD', {
							task: {
								ID: id
							},
							taskUgly: {
								id
							},
							options: {}
						}]
					}));
					if (!this.isTemplate) {
						tasks_v2_provider_service_viewersService.viewersService.count(this.taskId);
					}
				} catch (applyError) {
					console.error('TaskCompactCard: the created task is applied only in part', applyError);
				}
				this.close();
			},
			sendAddTaskAnalytics(isSuccess, checklists) {
				const collabId = this.group?.type === tasks_v2_const.GroupType.Collab ? this.group.id : null;
				const viewersCount = this.task.auditorsIds.length;
				const coexecutorsCount = this.task.accomplicesIds.length;
				if (this.task.templateId) {
					tasks_v2_lib_analytics.analytics.sendAddTask(this.analytics, {
						isSuccess,
						collabId,
						viewersCount,
						coexecutorsCount,
						event: tasks_v2_const.Analytics.Event.PatternTaskCreate,
						cardType: tasks_v2_const.CardType.Compact,
						taskId: this.taskId,
						task: this.task
					});
				} else if (this.task.parentId) {
					tasks_v2_lib_analytics.analytics.sendAddTask(this.analytics, {
						isSuccess,
						collabId,
						viewersCount,
						coexecutorsCount,
						event: tasks_v2_const.Analytics.Event.SubTaskAdd,
						cardType: tasks_v2_const.CardType.Compact,
						taskId: this.taskId,
						task: this.task
					});
				} else if (checklists.length > 0) {
					const checklistCount = checklists.filter(({
						parentId
					}) => parentId === 0).length;
					const checklistItemsCount = checklists.filter(({
						parentId
					}) => parentId !== 0).length;
					tasks_v2_lib_analytics.analytics.sendAddTaskWithCheckList(this.analytics, {
						isSuccess,
						collabId,
						viewersCount: this.task.auditorsIds.length,
						checklistCount,
						checklistItemsCount,
						cardType: tasks_v2_const.CardType.Compact,
						taskId: this.taskId,
						task: this.task
					});
				} else {
					tasks_v2_lib_analytics.analytics.sendAddTask(this.analytics, {
						isSuccess,
						collabId,
						viewersCount,
						coexecutorsCount,
						event: tasks_v2_const.Analytics.Event.TaskCreate,
						cardType: tasks_v2_const.CardType.Compact,
						taskId: this.taskId,
						task: this.task
					});
				}
			},
			showTaskAddedNotification() {
				const url = tasks_v2_application_taskCard.TaskCard.getUrl(this.taskId);
				BX.UI.Notification.Center.notify({
					id: main_core.Text.getRandom(),
					content: main_core.Loc.getMessage('TASKS_V2_TCC_NOTIFY_TASK_CREATED'),
					actions: [{
						title: main_core.Loc.getMessage('TASKS_V2_TCC_NOTIFY_TASK_DO_VIEW'),
						events: {
							click: (event, balloon) => {
								balloon.close();
								BX.SidePanel.Instance.open(url);
							}
						}
					}]
				});
			},
			handleShowingPopup(event) {
				main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.ShowOverlay}:${this.taskId}`);
				main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.AdjustPosition}:${this.taskId}`);
				this.externalPopup = event.popupInstance;
				this.adjustCardPopup(true);
			},
			handleHidingPopup() {
				main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.HideOverlay}:${this.taskId}`);
				main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.AdjustPosition}:${this.taskId}`);
				this.externalPopup = null;
			},
			handleResizingPopup() {
				this.adjustCardPopup();
			},
			adjustCardPopup(animate = false) {
				if (!this.externalPopup) {
					main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.AdjustPosition}:${this.taskId}`);
					return;
				}
				main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.AdjustPosition}:${this.taskId}`, {
					titleFieldHeight: this.titleFieldOffsetHeight,
					innerPopup: this.externalPopup,
					animate
				});
			},
			showCheckListPopup(checkListId = 0) {
				this.checkListId = checkListId;
				this.isCheckListPopupShown = true;
			},
			closeCheckListPopup() {
				this.isCheckListPopupShown = false;
				this.checkListId = 0;
			},
			subscribeEvents() {
				main_core_events.EventEmitter.subscribe('BX.Main.Popup:onShow', this.handlePopupShow);
				main_core.Event.bind(document, 'keydown', this.handleKeyDown, {
					capture: true
				});
			},
			unsubscribeEvents() {
				main_core_events.EventEmitter.unsubscribe('BX.Main.Popup:onShow', this.handlePopupShow);
				main_core.Event.unbind(document, 'keydown', this.handleKeyDown, {
					capture: true
				});
			},
			handlePopupShow(event) {
				const popup = event.getCompatData()[0];
				const onClose = () => {
					popup.unsubscribe('onClose', onClose);
					popup.unsubscribe('onDestroy', onClose);
					this.popupCount--;
				};
				popup.subscribe('onClose', onClose);
				popup.subscribe('onDestroy', onClose);
				this.popupCount++;
			},
			handleKeyDown(event) {
				if (this.popupCount > 0) {
					return;
				}
				if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
					void this.$refs.addTaskButton.handleClick();
				}
			},
			destroy() {
				this.delete(this.id);
				tasks_v2_provider_service_fileService.fileService.delete(this.id);
			}
		},
		template: `
		<div v-drop class="tasks-compact-card-container" ref="main">
			<div v-if="task" class="tasks-compact-card" :data-task-id="taskId" data-task-compact>
				<div class="tasks-compact-card-fields">
					<div
						class="tasks-compact-card-fields-title"
						:class="{'--no-gap': task.description.length > 0}"
						ref="title"
					>
						<FieldTitle :disabled="isCheckListPopupShown"/>
						<Importance/>
					</div>
					<DescriptionInline ref="description"/>
					<div class="tasks-compact-card-fields-list">
						<FieldList :fields="primaryFields"/>
					</div>
					<CheckList
						v-if="isCheckListPopupShown"
						isAutonomous
						:checkListId
						@show="handleShowingPopup"
						@close="handleHidingPopup(); closeCheckListPopup();"
						@resize="handleResizingPopup"
					/>
				</div>
				<div class="tasks-compact-card-footer">
					<div class="tasks-compact-card-chips">
						<template v-for="(chip, key) of chips" :key>
							<component
								:is="chip.component"
								v-bind="{ isAutonomous: true, ...chip.props }"
								v-on="chip.events ?? {}"
							/>
						</template>
					</div>
					<div class="tasks-compact-card-buttons">
						<div class="tasks-compact-card-main-buttons">
							<AddTaskButton
								ref="addTaskButton"
								:size="ButtonSize.LARGE"
								v-model:hasError="creationError"
								@addTask="addTask"
							/>
							<UiButton
								:text="loc('TASKS_V2_TCC_CANCEL_BTN')"
								:size="ButtonSize.LARGE"
								:style="AirButtonStyle.PLAIN"
								:dataset="{
									taskButtonId: 'cancel',
								}"
								@click="close"
							/>
						</div>
						<FullCardButton v-model:isOpening="openingFullCard"/>
					</div>
				</div>
				<UiButton
					class="tasks-compact-card-fields-close"
					:size="ButtonSize.LARGE"
					:style="AirButtonStyle.PLAIN"
					:leftIcon="Outline.CROSS_L"
					:dataset="{ taskButtonId: 'close' }"
					@click="close"
				/>
			</div>
			<DropZone
				v-if="isDiskModuleInstalled && !isCheckListPopupShown"
				:container="$refs.main || {}"
				:entityId="taskId"
				:entityType="EntityTypes.Task"
				:bottom="18"
			/>
		</div>
	`
	};

	class TaskCompactCard {
		#params;
		#popup;
		#application;
		#handlers;
		#openingFullCard;
		#closing = false;
		#unmounted = false;
		#participantsHint = null;
		#releaseParticipantsHint = null;
		constructor(params = {}) {
			this.#params = params;
			this.#params.taskId ||= main_core.Text.getRandom();
			if (this.#params.taskId === 'template0') {
				this.#params.taskId = tasks_v2_lib_idUtils.idUtils.boxTemplate(main_core.Text.getRandom());
			}
			this.#params.groupId = this.#getInitialGroupId();
		}
		async mount(popup) {
			// Esc or the overlay can close the popup before this extension loads: onAfterClose had no card to
			// unmount, so the lifecycle is finished here; consumers still wait for CardClosed.
			if (this.#closing || this.#unmounted || popup.isDestroyed() || !popup.isShown()) {
				this.unmount();
				return;
			}
			this.#popup = popup;
			await this.#mountApplication(popup.getContentContainer());

			// Esc or the overlay on the skeleton closes and destroys the popup while the application is still loading:
			// focus has already been restored to the trigger, so nothing below may touch it. onAfterClose ran before
			// the application existed and already sent CardClosed, so only unmounting it is left over.
			if (!this.#isShellActive()) {
				this.#application?.unmount();
				this.#application = null;
				this.unmount();
				return;
			}

			// The trap activates on the skeleton before Vue mounts, so the default initialFocus
			// cannot find the title yet; move focus to the first field (title) once mounted.
			const focusOptions = this.#params.focusVisible === false ? {
				focusVisible: false
			} : undefined;
			popup.getFocusTrap()?.focusFirst(focusOptions);
			this.#adjustPosition();
			this.#subscribe();
			const dragHandle = main_core.Tag.render`<div class="tasks-compact-card-popup-drag-handle" aria-hidden="true"/>`;
			main_core.Dom.append(dragHandle, popup.getContentContainer());
			this.#popup.setDraggable({
				element: dragHandle,
				restrict: true
			});
		}
		unmount() {
			if (this.#unmounted) {
				return;
			}
			this.onClose();
			this.#unmounted = true;
			this.#unmountApplication();
			this.#unsubscribe();
		}
		onClose() {
			if (this.#closing) {
				return;
			}
			this.#closing = true;
			this.#closeParticipantsHint();
		}
		getParticipantsHintBoundary(edge) {
			const hint = this.#participantsHint;
			const container = hint?.getContainer();
			if (!this.#isShellActive() || hint !== this.#participantsHint || !container?.isConnected || hint.identity.isDestroyed() || !hint.identity.isShown() || !hint.identity.getFocusTrap()?.isActive()) {
				return null;
			}
			return this.#getBoundary(container, edge);
		}
		#isShellActive() {
			return Boolean(!this.#closing && !this.#unmounted && this.#popup && !this.#popup.isDestroyed() && this.#popup.isShown() && this.#popup.getPopupContainer().isConnected && this.#popup.getFocusTrap()?.isActive());
		}
		#getBoundary(container, edge) {
			return edge === 'first' ? ui_a11y.FocusNavigator.getFirst(container, {
				tabbableOnly: true
			}) : ui_a11y.FocusNavigator.getLast(container, {
				tabbableOnly: true
			});
		}
		#getShellBoundary(edge) {
			return this.#isShellActive() ? this.#getBoundary(this.#popup.getPopupContainer(), edge) : null;
		}
		#registerParticipantsHint(hint) {
			if (hint.identity === this.#participantsHint?.identity) {
				return this.#releaseParticipantsHint;
			}
			this.#closeParticipantsHint();
			if (!this.#isShellActive()) {
				hint.identity.getFocusTrap()?.setRestoreFocus(false);
				hint.close();
				return () => {};
			}
			const release = () => {
				hint.identity.unsubscribe('onClose', onClose);
				hint.identity.unsubscribe('onDestroy', release);
				if (this.#participantsHint?.identity === hint.identity) {
					this.#participantsHint = null;
					this.#releaseParticipantsHint = null;
				}
			};
			const onClose = () => {
				const trap = hint.identity.getFocusTrap();
				if (this.#isShellActive() && this.#participantsHint?.identity === hint.identity && !trap?.isActive()) {
					// A pointer can dismiss the hint before its opening animation activates the trap.
					trap?.activate({
						initialFocus: false
					});
				}
				release();
			};
			this.#participantsHint = hint;
			this.#releaseParticipantsHint = release;
			hint.identity.subscribe('onClose', onClose);
			hint.identity.subscribe('onDestroy', release);
			return release;
		}
		#closeParticipantsHint() {
			const hint = this.#participantsHint;
			const release = this.#releaseParticipantsHint;
			if (hint) {
				hint.identity.getFocusTrap()?.setRestoreFocus(false);
				hint.close();
				release?.();
			}
		}
		#getHintRestoreTarget(fullButton) {
			if (!this.#isShellActive()) {
				return null;
			}
			const container = this.#popup.getPopupContainer();
			const activeElement = ui_a11y.FocusNavigator.getActiveElement(container);
			if (activeElement?.isConnected && container.contains(activeElement) && ui_a11y.InteractivityChecker.isFocusable(activeElement)) {
				return activeElement;
			}
			if (fullButton?.isConnected && container.contains(fullButton) && fullButton.getAttribute('aria-disabled') !== 'true' && ui_a11y.InteractivityChecker.isFocusable(fullButton)) {
				return fullButton;
			}
			return this.#getShellBoundary('first');
		}
		async #mountApplication(container) {
			await tasks_v2_core.Core.init();
			if (!this.#isShellActive()) {
				return;
			}
			const {
				taskId,
				analytics,
				url,
				closeCompleteUrl,
				focusVisible,
				...initialTask
			} = this.#params;
			const application = ui_vue3.BitrixVue.createApp(App, {
				id: taskId,
				initialTask: Object.fromEntries(Object.entries(initialTask).filter(([, value]) => !main_core.Type.isNil(value))),
				analytics,
				focusVisible
			});
			application.mixin(ui_vue3_mixins_locMixin.locMixin);
			application.use(tasks_v2_core.Core.getStore());
			application.provide('compactCardFocus', {
				isShellActive: () => this.#isShellActive(),
				getShellBoundary: edge => this.#getShellBoundary(edge),
				registerParticipantsHint: hint => this.#registerParticipantsHint(hint),
				getHintRestoreTarget: fullButton => this.#getHintRestoreTarget(fullButton)
			});
			this.#application = application;
			application.mount(container);
		}
		#unmountApplication() {
			this.#application?.unmount();
			this.#application = null;
			if (!this.#openingFullCard) {
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.CardClosed, this.#params);
			}
		}
		#subscribe() {
			this.#handlers = {
				[`${tasks_v2_const.EventName.CloseCard}:${this.#params.taskId}`]: this.#closeCard,
				[`${tasks_v2_const.EventName.OpenFullCard}:${this.#params.taskId}`]: this.#openFullCard,
				[`${tasks_v2_const.EventName.OpenSliderCard}:${this.#params.taskId}`]: this.#openSliderCard,
				[`${tasks_v2_const.EventName.ShowOverlay}:${this.#params.taskId}`]: this.#showOverlay,
				[`${tasks_v2_const.EventName.HideOverlay}:${this.#params.taskId}`]: this.#hideOverlay,
				[`${tasks_v2_const.EventName.AdjustPosition}:${this.#params.taskId}`]: this.#handleAdjustPosition,
				'BX.Main.Popup:onShow': this.#handlePopupShow
			};
			Object.entries(this.#handlers).forEach(([event, handler]) => main_core_events.EventEmitter.subscribe(event, handler));
		}
		#unsubscribe() {
			Object.entries(this.#handlers ?? {}).forEach(([event, handler]) => main_core_events.EventEmitter.unsubscribe(event, handler));
		}
		#openFullCard = () => {
			this.#openingFullCard = true;
			this.#closeCard();

			// The flag belongs to the gesture that opened this card: the full card must read the current modality.
			delete this.#params.focusVisible;
			tasks_v2_application_taskCard.TaskCard.showFullCard(this.#params);
		};
		#openSliderCard = baseEvent => {
			const task = baseEvent.getData().task;
			const checkLists = baseEvent.getData().checkLists;
			const data = tasks_v2_provider_service_taskService.TaskMappers.mapModelToSliderData(task, checkLists);
			// Analytic data
			// ta_sec=tasks&ta_sub=list&ta_el=create_button&p1=isDemo_N&p2=user_intranet
			const path = BX.Uri.addParam(tasks_v2_core.Core.getParams().paths.editPath, {
				SCOPE: 'tasks_grid',
				ta_sec: this.#params.analytics?.context,
				ta_sub: this.#params.analytics?.additionalContext,
				ta_el: this.#params.analytics?.element,
				p1: tasks_v2_const.Analytics.Params.IsDemo(tasks_v2_lib_analytics.settings.isDemo),
				p2: tasks_v2_lib_analytics.settings.userType
			});
			BX.SidePanel.Instance.open(path, {
				requestMethod: 'post',
				requestParams: data,
				cacheable: false
			});
			this.#closeCard();
		};
		#closeCard = () => {
			this.#popup.close();
		};
		#showOverlay = () => {
			main_core.Dom.addClass(this.#popup.getPopupContainer(), '--overlay');
		};
		#hideOverlay = () => {
			main_core.Dom.removeClass(this.#popup.getPopupContainer(), '--overlay');
		};
		#handleAdjustPosition = baseEvent => {
			const {
				innerPopup,
				titleFieldHeight,
				animate
			} = baseEvent?.getData() ?? {};
			if (!innerPopup) {
				this.#popup.setOffset({
					offsetTop: 0
				});
				this.#adjustPosition();
				return;
			}
			const innerPopupContainer = innerPopup.getPopupContainer();
			const popupContainer = this.#popup.getPopupContainer();
			const heightDifference = innerPopupContainer.offsetHeight - popupContainer.offsetHeight;
			const popupPaddingTop = 20;
			const offset = titleFieldHeight + heightDifference / 2 + popupPaddingTop * 2;
			main_core.Dom.style(popupContainer, '--overlay-offset-top', `-${offset}px`);
			if (!animate) {
				this.#adjustPosition();
				main_core.Dom.style(popupContainer, 'transition', 'none');
				setTimeout(() => main_core.Dom.style(popupContainer, 'transition', null));
			}
		};
		#adjustPosition() {
			this.#popup.adjustPosition({
				forceBindPosition: true
			});
		}
		#handlePopupShow = event => {
			const popup = event.getCompatData()[0];
			if (!this.#ownsPopup(popup)) {
				return;
			}
			this.#handlePopupShow.openedPopupsCount ??= 0;
			const popupContainer = this.#popup.getPopupContainer();
			const onClose = () => {
				popup.unsubscribe('onClose', onClose);
				popup.unsubscribe('onDestroy', onClose);
				this.#handlePopupShow.openedPopupsCount--;
				if (this.#handlePopupShow.openedPopupsCount === 0) {
					main_core.Dom.removeClass(popupContainer, '--disable-drag');
					this.#popup.setAutoHide(true);
				}
			};
			popup.subscribe('onClose', onClose);
			popup.subscribe('onDestroy', onClose);
			this.#handlePopupShow.openedPopupsCount++;
			main_core.Dom.addClass(popupContainer, '--disable-drag');
			this.#popup.setAutoHide(false);
		};
		#ownsPopup(popup) {
			if (!popup || popup === this.#popup) {
				return false;
			}
			const cardContainer = this.#popup.getPopupContainer();
			const childContainer = popup.getPopupContainer?.();
			if (childContainer && cardContainer.contains(childContainer)) {
				return true;
			}

			// Nested field popups can render into document.body, so DOM ancestry misses them;
			// identify card-owned popups by their bind element living inside the card.
			return main_core.Type.isElementNode(popup.bindElement) && cardContainer.contains(popup.bindElement);
		}
		#getInitialGroupId() {
			if (this.#params.groupId && tasks_v2_core.Core.getParams().currentUser?.type === tasks_v2_model_users.UserTypes.Collaber) {
				const group = tasks_v2_core.Core.getStore()?.getters[`${tasks_v2_const.Model.Groups}/getById`](this.#params.groupId);
				if (group && group.type !== tasks_v2_const.GroupType.Collab) {
					return tasks_v2_core.Core.getParams().defaultCollab?.id;
				}
			}
			return this.#params.groupId || tasks_v2_core.Core.getParams().defaultCollab?.id || undefined;
		}
	}

	exports.TaskCompactCard = TaskCompactCard;

})(this.BX.Tasks.V2.Application = this.BX.Tasks.V2.Application || {}, BX, BX.Event, BX.Vue3, BX.Vue3.Mixins, BX.UI.Accessibility, BX.Tasks.V2.Lib, BX.Tasks.V2.Application, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Model, BX.Vue3.Vuex, BX.UI.NotificationManager, BX.UI.Uploader, BX.Vue3.Components, BX.UI.IconSet, window, BX.Tasks.V2.Component, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Main, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=task-compact-card.bundle.js.map
