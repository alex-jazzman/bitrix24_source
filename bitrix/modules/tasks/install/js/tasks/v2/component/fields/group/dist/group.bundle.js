/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_const, tasks_v2_component_elements_hint, tasks_v2_component_elements_hoverPill, tasks_v2_component_elements_fieldAdd, tasks_v2_lib_showLimit, tasks_v2_provider_service_taskService, main_core, tasks_v2_core, ui_a11y, ui_vue3_components_button, ui_vue3_components_popup, tasks_v2_provider_service_groupService, tasks_v2_provider_service_userService, main_core_events, ui_notificationManager, im_public, tasks_v2_lib_entitySelectorDialog, ui_dialogs_messagebox, ui_system_menu_vue, ui_system_skeleton_vue, ui_iconSet_api_core, ui_iconSet_crm, tasks_v2_lib_color, tasks_v2_lib_scrumManager, ui_system_typography_vue, ui_entitySelector, ui_system_chip_vue, tasks_v2_lib_fieldHighlighter, tasks_v2_lib_analytics) {
	'use strict';

	const getMessageIdByGroupType = (groupId, messageIds) => {
		const group = tasks_v2_core.Core.getStore().getters[`${tasks_v2_const.Model.Groups}/getById`](groupId);
		const collabMessageId = tasks_v2_core.Core.getParams().features.isNewProjectsOn ? messageIds.project : messageIds.collab;
		return {
			[tasks_v2_const.GroupType.Collab]: collabMessageId,
			[tasks_v2_const.GroupType.Scrum]: messageIds.scrum
		}[group?.type] ?? messageIds.project;
	};
	const groupMeta = Object.freeze({
		id: tasks_v2_const.TaskField.Group,
		title: main_core.Loc.getMessage('TASKS_V2_GROUP_TITLE'),
		stageTitle: main_core.Loc.getMessage('TASKS_V2_GROUP_STAGE_TITLE'),
		epicTitle: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_TITLE'),
		storyPointsTitle: main_core.Loc.getMessage('TASKS_V2_GROUP_STORY_POINTS_TITLE'),
		getTitle: groupId => main_core.Loc.getMessage(getMessageIdByGroupType(groupId, {
			project: 'TASKS_V2_GROUP_TITLE',
			collab: 'TASKS_V2_GROUP_TITLE_COLLAB',
			scrum: 'TASKS_V2_GROUP_TITLE_SCRUM'
		})),
		getAbout: groupId => main_core.Loc.getMessage(getMessageIdByGroupType(groupId, {
			project: 'TASKS_V2_GROUP_ABOUT',
			collab: 'TASKS_V2_GROUP_ABOUT_COLLAB',
			scrum: 'TASKS_V2_GROUP_ABOUT_SCRUM'
		})),
		getAboutAriaLabel: (groupId, groupName) => main_core.Loc.getMessage(getMessageIdByGroupType(groupId, {
			project: 'TASKS_V2_GROUP_ABOUT_ARIA_LABEL',
			collab: 'TASKS_V2_GROUP_ABOUT_COLLAB_ARIA_LABEL',
			scrum: 'TASKS_V2_GROUP_ABOUT_SCRUM_ARIA_LABEL'
		}), {
			'#VALUE#': groupName
		})
	});

	const GroupPopup = {
		components: {
			Popup: ui_vue3_components_popup.Popup,
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			task: {}
		},
		props: {
			getBindElement: {
				type: Function,
				required: true
			}
		},
		emits: ['openGroup', 'close'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				isPopupShown: false,
				/** @type GroupInfo */
				groupInfo: {}
			};
		},
		computed: {
			group() {
				return this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.task.groupId);
			},
			bindElement() {
				return this.getBindElement();
			},
			options() {
				return {
					id: 'tasks-field-group-popup',
					bindElement: this.bindElement,
					padding: 24,
					minWidth: 260,
					maxWidth: 400,
					offsetTop: 8,
					closeByEsc: true,
					targetContainer: document.body,
					ariaLabel: this.group?.name || this.loc('TASKS_V2_GROUP_HIDDEN'),
					focusTrap: {
						initialFocus: false,
						restoreFocus: false,
						startBoundary: () => this.keyboardTrigger
					}
				};
			},
			groupOwnerUrl() {
				return tasks_v2_provider_service_userService.userService.getUrl(this.groupInfo.ownerId);
			},
			groupMembersCountFormatted() {
				return main_core.Loc.getMessagePlural('TASKS_V2_GROUP_COUNT_MEMBERS', this.groupInfo.numberOfMembers, {
					'#COUNT#': this.groupInfo.numberOfMembers
				});
			},
			groupAboutFormatted() {
				return groupMeta.getAbout(this.task.groupId);
			},
			groupRestricted() {
				return !this.group || Boolean(this.group.isRestrictedView);
			}
		},
		created() {
			this.isUnmounted = false;
			this.reopenGuard = false;
			this.isOpeningByKeyboard = false;
		},
		mounted() {
			main_core.Event.bind(this.bindElement, 'click', this.handleClick);
			main_core.Event.bind(this.bindElement, 'mouseenter', this.handleMouseEnter);
			main_core.Event.bind(this.bindElement, 'mouseleave', this.handleMouseLeave);
			main_core.Event.bind(this.bindElement, 'focusin', this.handleFocusIn);
			main_core.Event.bind(this.bindElement, 'focusout', this.handleFocusOut);
			main_core.Event.bind(this.bindElement, 'keydown', this.handleTriggerKeyDown);
		},
		beforeUnmount() {
			this.isUnmounted = true;
			this.clearTimeouts();
			main_core.Event.unbind(this.bindElement, 'click', this.handleClick);
			main_core.Event.unbind(this.bindElement, 'mouseenter', this.handleMouseEnter);
			main_core.Event.unbind(this.bindElement, 'mouseleave', this.handleMouseLeave);
			main_core.Event.unbind(this.bindElement, 'focusin', this.handleFocusIn);
			main_core.Event.unbind(this.bindElement, 'focusout', this.handleFocusOut);
			main_core.Event.unbind(this.bindElement, 'keydown', this.handleTriggerKeyDown);
			main_core.Event.unbind(document, 'mouseover', this.updateHoverElement);
		},
		methods: {
			openGroup() {
				if (this.groupRestricted) {
					return;
				}
				this.closePopup();
				this.$emit('openGroup');
			},
			handleClick() {
				this.clearTimeouts();
			},
			handleMouseEnter() {
				if (this.groupRestricted) {
					return;
				}
				this.groupInfoPromise = tasks_v2_provider_service_groupService.groupService.getGroupInfo(this.group.id);
				this.clearTimeouts();
				this.showTimeout = setTimeout(() => this.showPopup(), 400);
			},
			handleFocusIn() {
				if (this.groupRestricted) {
					return;
				}
				this.groupInfoPromise = tasks_v2_provider_service_groupService.groupService.getGroupInfo(this.group.id);
			},
			handleMouseLeave() {
				main_core.Event.unbind(document, 'mouseover', this.updateHoverElement);
				main_core.Event.bind(document, 'mouseover', this.updateHoverElement);
				this.clearTimeouts();
				this.closeTimeout = setTimeout(() => {
					if (this.containsFocus()) {
						return;
					}
					if (!this.$refs.container?.contains(this.hoverElement) && !this.bindElement?.contains(this.hoverElement)) {
						this.reopenGuard = false;
						this.closePopup();
					}
				}, 100);
			},
			handleFocusOut() {
				this.clearTimeouts();
				this.closeTimeout = setTimeout(() => {
					if (!this.containsFocus()) {
						this.reopenGuard = false;
						this.closePopup();
					}
				}, 100);
			},
			handleTriggerKeyDown(event) {
				if (event.key !== 'Tab' || event.shiftKey) {
					return;
				}
				if (this.groupRestricted) {
					return;
				}
				if (this.reopenGuard || this.isOpeningByKeyboard) {
					return;
				}
				if (ui_a11y.FocusNavigator.getNext(this.bindElement)) {
					return;
				}
				const trigger = ui_a11y.FocusNavigator.getActiveElement();
				if (this.isPopupShown) {
					if (!this.focusPopupContent()) {
						return;
					}
					this.keyboardTrigger = trigger;
					this.reopenGuard = true;
					event.preventDefault();
					return;
				}
				event.preventDefault();
				this.isOpeningByKeyboard = true;
				void this.openByKeyboard(trigger);
			},
			async openByKeyboard(trigger) {
				try {
					this.groupInfoPromise ??= tasks_v2_provider_service_groupService.groupService.getGroupInfo(this.group.id);
					await this.groupInfoPromise;
					if (this.isUnmounted || !this.containsFocus()) {
						return;
					}
					const isShown = await this.showPopup();
					if (this.isUnmounted) {
						return;
					}
					if (!isShown) {
						ui_a11y.FocusNavigator.focusNext(document.body, {
							from: trigger
						});
						return;
					}
					await this.waitForShowAnimation();
					if (this.isUnmounted || !this.containsFocus()) {
						return;
					}
					if (!this.focusPopupContent()) {
						ui_a11y.FocusNavigator.focusNext(document.body, {
							from: trigger
						});
						return;
					}
					this.keyboardTrigger = trigger;
					this.reopenGuard = true;
				} finally {
					this.isOpeningByKeyboard = false;
				}
			},
			// until the opening frame is played out, the popup content is fully transparent and cannot be focused
			async waitForShowAnimation() {
				const container = this.$refs.popup?.getPopupInstance?.()?.getPopupContainer?.();
				const animations = container?.getAnimations?.() ?? [];
				await Promise.allSettled(animations.map(animation => animation.finished));
			},
			focusPopupContent() {
				const focusTrap = this.$refs.popup?.getPopupInstance?.()?.getFocusTrap?.();
				return Boolean(focusTrap?.focusFirst());
			},
			containsFocus() {
				if (this.isUnmounted) {
					return false;
				}
				const activeElement = ui_a11y.FocusNavigator.getActiveElement();
				if (activeElement === null) {
					return false;
				}
				return this.bindElement?.contains(activeElement) || Boolean(this.$refs.popup?.contains(activeElement));
			},
			popupContainsFocus() {
				const activeElement = ui_a11y.FocusNavigator.getActiveElement();
				return activeElement !== null && Boolean(this.$refs.popup?.contains(activeElement));
			},
			updateHoverElement(event) {
				this.hoverElement = event.target;
			},
			async showPopup() {
				if (this.isUnmounted) {
					return false;
				}
				if (this.groupInfoPromise) {
					this.groupInfo = await this.groupInfoPromise;
					if (this.isUnmounted) {
						return false;
					}
				}
				if (!this.group || Object.keys(this.groupInfo).length === 0) {
					return false;
				}
				this.clearTimeouts();
				this.isPopupShown = true;
				await this.$nextTick();
				if (this.isUnmounted || !this.$refs.popup) {
					return false;
				}
				this.$refs.popup.adjustPosition();
				return true;
			},
			closePopup() {
				this.clearTimeouts();
				main_core.Event.unbind(document, 'mouseover', this.updateHoverElement);

				// main.popup reports the closing twice: onClose and onDestroy both arrive as @close;
				// by the second one focus is already back on the trigger, which would drop the reopen guard
				if (!this.isPopupShown) {
					return;
				}
				const closedWithFocusInside = this.popupContainsFocus();
				if (!closedWithFocusInside) {
					this.reopenGuard = false;
				}
				const trigger = closedWithFocusInside ? this.keyboardTrigger : null;
				this.keyboardTrigger = null;
				this.isPopupShown = false;
				main_core.Event.unbind(this.$refs.container, 'mouseleave', this.handleMouseLeave);
				void this.restoreTriggerFocus(trigger);
			},
			async restoreTriggerFocus(trigger) {
				if (!trigger) {
					return;
				}
				await this.$nextTick();
				if (!document.body.contains(trigger)) {
					return;
				}
				ui_a11y.FocusNavigator.restoreFocus(trigger);
			},
			clearTimeouts() {
				clearTimeout(this.closeTimeout);
				clearTimeout(this.showTimeout);
			}
		},
		template: `
		<Popup v-if="isPopupShown" :options ref="popup" @close="closePopup">
			<div
				class="tasks-field-group-popup"
				:data-testid="'tasks-group-popup-content-' + task.groupId"
				ref="container"
			>
				<div class="tasks-field-group-popup-header">
					<img class="tasks-field-group-popup-image" :src="encodeURI(group?.image)" :alt="group?.name">
					<div class="tasks-field-group-popup-title-container">
						<div class="tasks-field-group-popup-title" :title="group?.name">{{ group?.name }}</div>
						<div class="tasks-field-group-popup-subtitle">{{ groupMembersCountFormatted }}</div>
					</div>
				</div>
				<div class="tasks-field-group-popup-button">
					<UiButton
						:text="groupAboutFormatted"
						:style="AirButtonStyle.OUTLINE_ACCENT_2"
						:size="ButtonSize.SMALL"
						wide
						:data-testid="'tasks-group-popup-open-btn-' + task.groupId"
						@click="openGroup"
					/>
				</div>
				<div class="tasks-field-group-popup-info">
					<div class="tasks-field-group-popup-field">
						<div class="tasks-field-group-popup-field-title">{{ loc('TASKS_V2_GROUP_OWNER') }}</div>
						<div class="tasks-field-group-popup-field-value">
							<a
								:href="groupOwnerUrl"
								:data-testid="'tasks-group-popup-owner-link-' + task.groupId"
							>
								{{ groupInfo.ownerName }}
							</a>
						</div>
					</div>
					<div class="tasks-field-group-popup-field">
						<div class="tasks-field-group-popup-field-title">{{ loc('TASKS_V2_GROUP_DATE_CREATE') }}</div>
						<div class="tasks-field-group-popup-field-value">{{ groupInfo.dateCreate }}</div>
					</div>
					<div class="tasks-field-group-popup-field">
						<div class="tasks-field-group-popup-field-title">{{ loc('TASKS_V2_GROUP_SUBJECT') }}</div>
						<div class="tasks-field-group-popup-field-value">{{ groupInfo.subjectTitle }}</div>
					</div>
				</div>
			</div>
		</Popup>
	`
	};

	const groupDialog = new class {
		#dialog;
		#taskId;
		#onClose;
		show(params) {
			this.#taskId = params.taskId;
			this.#onClose = params.onClose;
			this.#dialog ??= this.#createDialog();
			this.#dialog.selectItemsByIds(this.#items);
			this.#dialog.showTo(params.targetNode);
		}
		#openInMessenger(group) {
			const externalId = `sg${group.id}`;
			if (group.type === tasks_v2_const.GroupType.Collab) {
				im_public.Messenger.openChat(externalId);
				return;
			}
			im_public.Messenger.openCollab(externalId);
		}
		async openGroup(isAutonomous, group, taskId = 0) {
			if (tasks_v2_core.Core.getParams().features.isNewProjectsOn && (im_public.Messenger.isEmbeddedMode() || im_public.Messenger.isMessengerSliderOpened()) && group.type !== tasks_v2_const.GroupType.Scrum) {
				const closeEventName = isAutonomous ? tasks_v2_const.EventName.CardClosed : tasks_v2_const.EventName.FullCardClosed;
				main_core_events.EventEmitter.subscribeOnce(closeEventName, () => {
					this.#openInMessenger(group);
				});
				if (isAutonomous) {
					main_core_events.EventEmitter.emit(`${tasks_v2_const.EventName.CloseCard}:${taskId}`);
				} else {
					main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TryCloseFullCard, {
						taskId
					});
				}
			} else {
				void this.#emulateAnchorClick(group);
			}
		}
		async openProject(group) {
			if (tasks_v2_core.Core.getParams().features.isNewProjectsOn && (im_public.Messenger.isEmbeddedMode() || im_public.Messenger.isMessengerSliderOpened()) && group.type !== tasks_v2_const.GroupType.Scrum) {
				this.#openInMessenger(group);
			} else {
				void this.#emulateAnchorClick(group);
			}
		}
		async #emulateAnchorClick(group) {
			const href = await tasks_v2_provider_service_groupService.groupService.getUrl(group.id, group.type);
			BX.SidePanel.Instance.emulateAnchorClick(href);
		}
		#createDialog() {
			return new tasks_v2_lib_entitySelectorDialog.EntitySelectorDialog({
				context: 'tasks-card',
				multiple: false,
				hideOnDeselect: true,
				enableSearch: true,
				entities: [{
					id: tasks_v2_const.EntitySelectorEntity.Project
				}],
				preselectedItems: this.#items,
				events: {
					onLoad: this.#fillStore
				},
				popupOptions: {
					events: {
						onClose: this.#handleGroupSelect
					}
				}
			});
		}
		#handleGroupSelect = async () => {
			const onClose = this.#onClose;
			this.#onClose = null;
			if (!this.#dialog.isLoaded()) {
				onClose?.();
				return;
			}

			// Singleton dialog: a show() for another card can overwrite this.#taskId while an await
			// below is in flight, so capture the id and current group synchronously and use only these.
			const taskId = this.#taskId;
			const currentGroupId = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId).groupId;
			const groupId = await this.#fillStore();
			if (currentGroupId === groupId) {
				onClose?.();
				return;
			}
			tasks_v2_provider_service_taskService.taskService.setSilentErrorMode(true);
			const updatePromise = tasks_v2_provider_service_taskService.taskService.update(taskId, {
				groupId,
				stageId: 0
			});
			tasks_v2_provider_service_groupService.groupService.setHasScrumInfo(taskId, updatePromise);
			onClose?.(groupId);
			const result = await updatePromise;
			tasks_v2_provider_service_taskService.taskService.setSilentErrorMode(false);
			if (result[tasks_v2_const.Endpoint.TaskUpdate]?.length) {
				const error = result[tasks_v2_const.Endpoint.TaskUpdate][0];
				ui_notificationManager.Notifier.notifyViaBrowserProvider({
					id: 'task-notify-update-group-error',
					text: error?.message
				});
			}

			// Refetch canCreateEpic unconditionally: setHasScrumInfo() cleared it as a fail-safe, so on
			// update failure (server unchanged) the refetch restores the old group's real right, and on
			// success the new group's. The synthetic promise from setHasScrumInfo() would otherwise
			// short-circuit the mount-fetch with the stale flag. Each call self-guards by task id kind:
			// getScrumInfo runs for a real task, getEpicCreationRight for a create-mode draft.
			void tasks_v2_provider_service_groupService.groupService.getScrumInfo(taskId, {
				force: true
			});
			void tasks_v2_provider_service_groupService.groupService.getEpicCreationRight(taskId);
		};
		#fillStore = async () => {
			const item = this.#dialog.getSelectedItems()[0];
			if (!item) {
				return 0;
			}
			const group = {
				id: item.getId(),
				name: item.getTitle(),
				image: item.getAvatar(),
				type: item.getEntityType()
			};
			await tasks_v2_core.Core.getStore().dispatch(`${tasks_v2_const.Model.Groups}/insert`, group);
			return group.id;
		};
		get #items() {
			return this.#groupId ? [[tasks_v2_const.EntitySelectorEntity.Project, this.#groupId]] : [];
		}
		get #groupId() {
			return tasks_v2_provider_service_taskService.taskService.getStoreTask(this.#taskId).groupId;
		}
	}();

	// @vue/component
	const Group = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Hint: tasks_v2_component_elements_hint.Hint,
			HoverPill: tasks_v2_component_elements_hoverPill.HoverPill,
			FieldAdd: tasks_v2_component_elements_fieldAdd.FieldAdd,
			GroupPopup
		},
		inject: {
			settings: {},
			task: {},
			taskId: {},
			isEdit: {},
			embedded: {}
		},
		setup() {
			return {
				groupMeta,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				isHintShown: false,
				isDialogShown: false
			};
		},
		computed: {
			group() {
				return this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.task.groupId);
			},
			groupName() {
				return this.group?.name ?? this.loc('TASKS_V2_GROUP_HIDDEN');
			},
			groupImage() {
				return encodeURI(this.group?.image);
			},
			ariaLabel() {
				if (this.readonly) {
					return this.aboutAriaLabel;
				}
				return this.loc('TASKS_V2_GROUP_VALUE_ARIA_LABEL', {
					'#TITLE#': groupMeta.getTitle(this.task.groupId),
					'#VALUE#': this.groupName
				});
			},
			aboutAriaLabel() {
				if (!this.readonly) {
					return '';
				}
				if (!this.isEdit && this.hasFlow) {
					return '';
				}
				if (this.isSecret || this.isRestrictedView) {
					return '';
				}
				return groupMeta.getAboutAriaLabel(this.task.groupId, this.groupName);
			},
			addAriaLabel() {
				return this.readonly ? '' : this.loc('TASKS_V2_GROUP_ADD_ARIA_LABEL');
			},
			isSecret() {
				return Boolean(this.task.groupId) && !this.group;
			},
			hasFlow() {
				return this.task.flowId > 0;
			},
			readonly() {
				return !this.task.rights.edit || this.hasFlow;
			},
			isRestrictedView() {
				return Boolean(this.group?.isRestrictedView);
			},
			isLocked() {
				return !this.settings.restrictions.project.available;
			},
			withClear() {
				return !this.readonly && (this.task.flowId ?? 0) <= 0;
			}
		},
		methods: {
			handleClick() {
				if (!this.isEdit && this.hasFlow) {
					this.isHintShown = true;
					return;
				}
				if (this.readonly) {
					if (!this.isSecret && !this.isRestrictedView) {
						void this.openGroup();
					}
					return;
				}
				if (this.isLocked) {
					this.showLimitDialog();
				} else {
					this.showDialog();
				}
			},
			async openGroup() {
				if (!this.group || this.isRestrictedView) {
					return;
				}
				if (this.embedded) {
					void groupDialog.openProject(this.group);
				} else {
					void groupDialog.openGroup(false, this.group, this.taskId);
				}
			},
			showDialog() {
				this.isDialogShown = true;
				groupDialog.show({
					targetNode: this.$refs.group,
					taskId: this.taskId,
					onClose: this.handleDialogClose
				});
			},
			async handleDialogClose() {
				this.isDialogShown = false;
				await this.focusTrigger();
			},
			async focusTrigger() {
				await this.$nextTick();
				this.$refs.group?.querySelector('.b24-hover-pill-content')?.focus();
			},
			async clear() {
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					groupId: 0,
					stageId: 0
				});
				await this.focusTrigger();
			},
			showLimitDialog() {
				void tasks_v2_lib_showLimit.showLimit({
					featureId: this.settings.restrictions.project.featureId
				});
			}
		},
		template: `
		<div
			:data-task-id="taskId"
			:data-task-field-id="groupMeta.id"
			:data-task-field-value="task.groupId"
			ref="group"
		>
			<div class="tasks-field-group-group" :class="{ '--secret': isSecret, '--restricted': isRestrictedView, }" @click="handleClick">
				<HoverPill
					v-if="task.groupId"
					:withClear
					:clearAriaLabel="loc('TASKS_V2_GROUP_CLEAR_ARIA_LABEL')"
					@clear="clear"
					:readonly
					:ariaLabel
					:ariaHaspopup="readonly ? '' : 'dialog'"
					:ariaExpanded="readonly ? null : isDialogShown"
				>
					<img v-if="groupImage" class="tasks-field-group-image" :src="groupImage" :alt="groupName"/>
					<BIcon v-else class="tasks-field-group-icon" :name="Outline.FOLDER"/>
					<div class="tasks-field-group-title">{{ groupName }}</div>
				</HoverPill>
				<FieldAdd
					v-else
					:icon="Outline.FOLDER_PLUS"
					:ariaLabel="addAriaLabel"
					:ariaHaspopup="readonly ? '' : 'dialog'"
					:ariaExpanded="readonly ? null : isDialogShown"
				/>
			</div>
		</div>
		<Hint v-if="isHintShown" :bindElement="$refs.group" @close="isHintShown = false">
			{{ loc('TASKS_V2_GROUP_CANT_CHANGE_FLOW') }}
		</Hint>
		<GroupPopup :getBindElement="() => $refs.group" @openGroup="openGroup"/>
	`
	};

	// The backlog item is an action, not a stage, so it moves into a titleless section of its own below
	// the stages: the separator then falls between them instead of inside the stage list.
	const BACKLOG_SECTION_CODE = 'backlog';

	// e2e anchors of the subfield, one per ALG-01 state: the chip, the add button and the skeleton
	// carry theirs in the template, completed with the id of the task the way the neighbours of the
	// same field list do (title.js, crm.js) - a stack of sliders keeps several cards in the DOM at
	// once, and a bare name would answer for every one of them. The stage items of the menu get theirs
	// from the constant below, completed with the id of the stage, and stay unparameterized on purpose:
	// the menu is teleported to the body and lives in a single instance. Two of them are worth a note:
	// - the anchor of the add button is written on the <FieldAdd> tag and not inside the shared
	//   component: it falls through to the ROOT of the pill, so the trigger is reached from it by
	//   .b24-hover-pill-content (the root is a wrapper, the trigger is the inner node);
	// - the backlog item needs no key of its own: ui.system.menu turns the id of an item into its
	//   data-testid, so the id of the backlog item is already its anchor (the e2e spec of the feature
	//   uses it), and a second key would only split the name in two. That it therefore stands outside
	//   the -menu-item- family is deliberate: no single selector takes both, but renaming the anchor
	//   the spec is built on would cost more than the second read it saves.
	const STAGE_MENU_ITEM_TEST_ID = 'tasks-field-group-stage-menu-item';

	// e2e anchors of the confirmation of the backlog move: a new interactive surface of the feature,
	// and its OK button is the point of no return of the operation. Neither ui.dialogs.messagebox nor
	// main.popup takes a data-* through its options, so they are written on the instance instead, see
	// markConfirmAnchors() below.
	const CONFIRM_TEST_ID = 'tasks-field-group-stage-backlog-confirm';
	const CONFIRM_BUTTON_TEST_IDS = Object.freeze({
		[ui_dialogs_messagebox.MessageBoxButtons.OK]: 'tasks-field-group-stage-backlog-confirm-ok',
		[ui_dialogs_messagebox.MessageBoxButtons.CANCEL]: 'tasks-field-group-stage-backlog-confirm-cancel'
	});

	// Focus anchors of the row. Both moves rewrite the state of the subfield, so v-if/v-else-if
	// unmount the control the user is standing on and the focus has to be handed over to the one that
	// takes its place. The container is the last thing left standing when the whole row goes away.
	const HOVER_PILL_TRIGGER_SELECTOR = '.b24-hover-pill-content';
	const FIELD_CONTAINER_SELECTOR = '[data-field-container]';
	const LOST_FOCUS_ANCHOR_SELECTOR = '.tasks-field-group-group [role="button"]';

	// The refusals of a move the server answers with a phrase of the portal next to the code
	// (Scrum.php buildPlacementError, plus the refusal of the right of BaseController): that text is
	// written for the user, so it is announced as it is. Everything else that can answer these two
	// endpoints carries an internal text or none at all - an engine filter answers a code of its own
	// with an English message ('Wrong method for current action'), a broken transport answers no code
	// at all - and the row speaks its own phrase instead of reading diagnostics out loud. A code the
	// server adds later lands in the same place, and its own common phrase says the same thing
	// (TASKS_V2_SCRUM_PLACEMENT_ERROR_DEFAULT).
	const LOCALIZED_MOVE_ERROR_CODES = new Set(['TASK_NOT_IN_SCRUM', 'TASK_ALREADY_PLACED', 'TASK_IN_ANOTHER_SCRUM_PROJECT', 'SCRUM_ENTITY_NOT_FOUND', 'BACKLOG_NOT_FOUND', 'ACTIVE_SPRINT_NOT_FOUND', 'COMPLETED_SPRINT_IS_CLOSED', 'COULD_NOT_MOVE_TASK', 'access_denied']);

	// ALG-01 states. RowHidden is executed by the card row condition (app.js): the row must be gone
	// together with its title, not emptied out.
	const StageState = Object.freeze({
		Skeleton: 'skeleton',
		StageChip: 'stageChip',
		AddToSprint: 'addToSprint',
		RowHidden: 'rowHidden'
	});

	// @vue/component
	const Stage = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_system_menu_vue.BMenu,
			BLine: ui_system_skeleton_vue.BLine,
			FieldAdd: tasks_v2_component_elements_fieldAdd.FieldAdd
		},
		inject: {
			task: {},
			taskId: {}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			const scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState(this.taskId);
			return {
				isMenuShown: false,
				isStageLoading: false,
				isStageUnmounted: false,
				stageLoadGen: 0,
				stageMenuGen: 0,
				stageRequests: new Map(),
				// The backlog move is reached through the stage menu, and the menu takes the focus into
				// itself, so whether the focus belonged to the row is decided when the menu opens.
				hadFieldFocus: false,
				hasScrumInfo: scrumInfoState === 'loaded',
				scrumInfoFailed: scrumInfoState === 'error' || scrumInfoState === 'missing',
				unsubscribeScrumInfoState: null,
				// Ordering guard of the two flags above, by the shape of #scrumInfoGen in group-service and
				// of the operation window in epic-dialog.js: bumped before every fetch of the subfield and
				// captured before its await, so a stale continuation - the mount fetch of the previous
				// project, an earlier force of a burst - cannot take the field out of the skeleton for an
				// answer that never came.
				scrumInfoGen: 0
			};
		},
		computed: {
			group() {
				return this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.groupId);
			},
			groupId() {
				return this.task?.groupId ?? 0;
			},
			stageId() {
				return this.task?.stageId ?? 0;
			},
			projectContext() {
				return `${this.taskId}:${this.groupId}:${Boolean(this.task)}:${Boolean(this.group)}`;
			},
			stage() {
				return this.$store.getters[`${tasks_v2_const.Model.Stages}/getById`](this.stageId);
			},
			menuOptions() {
				return () => ({
					id: 'tasks-field-group-stage-menu',
					bindElement: this.$refs.stage,
					offsetTop: 8,
					maxWidth: 500,
					items: this.menuItems,
					sections: this.menuSections,
					maxHeight: window.innerHeight / 2,
					targetContainer: document.body
				});
			},
			// The new item is gated on the state that allows the move and not on the type of the project:
			// ALG-01 reaches StageChip two ways, the active sprint and a failed request, and in the second
			// one the place of the task is not known - the stage stays filled outside the active sprint
			// too, so the chip alone proves nothing. Offered there, the move would take a task out of a
			// PLANNED sprint under a confirmation saying it leaves the active one (BRIEF, the table of
			// states: a failed request gains no new actions).
			// The failed request is excluded by its own flag and not by the place, in the order ALG-01
			// checks them: the failure comes BEFORE the place, so a place still standing in the store is
			// exactly what the failure leaves stale. The way in is a project change that arrives by push:
			// the delayed branch writes the new groupId and resets the epic and the story points, but not
			// the place (task-pull-handler mapPushToModel); the watcher here then forces a refetch, and a
			// refetch that fails writes nothing at all (group-service getScrumInfo), so 'activeSprint' from
			// the answer of the PREVIOUS project stays in the store. Reading it there would offer a move out
			// of a sprint the task has already left.
			isBacklogItemShown() {
				return this.state === StageState.StageChip && !this.scrumInfoFailed && this.task.placement === 'activeSprint';
			},
			menuSections() {
				// The titleless section is the one the backlog item lives in, so it exists exactly as long
				// as that item: a section declared with nothing in it would draw a bare separator.
				return this.isBacklogItemShown ? [{
					code: BACKLOG_SECTION_CODE
				}] : [];
			},
			menuItems() {
				const stages = this.$store.getters[`${tasks_v2_const.Model.Stages}/getByIds`](this.group?.stagesIds ?? []).sort(({
					sort: a
				}, {
					sort: b
				}) => a - b);
				const stageItems = stages.map(stage => ({
					title: stage.title,
					svg: this.getStageSvg(new tasks_v2_lib_color.Color(stage.color).limit(250).toRgb()),
					isSelected: stage.id === this.stage?.id,
					// The item is labelled by the stage it leads to, not by its place in the list: the
					// order follows the sort of the project and is not stable. ui.system.menu renders
					// the key as data-testid on the action node (menu-item.js #applyDataset).
					dataset: {
						testid: `${STAGE_MENU_ITEM_TEST_ID}-${stage.id}`
					},
					// The refusal of a stage change is reported the same way the refusal of a place move
					// is: the control changed optimistically and silently came back, and nothing else
					// tells the user why (WCAG 4.1.3, 3.3.1).
					onClick: async () => {
						const error = await this.setStage(stage.id);
						if (error) {
							void this.announceMoveFailure(error);
						}
					}
				}));
				if (!this.isBacklogItemShown) {
					return stageItems;
				}
				return [...stageItems, {
					id: 'tasks-field-group-stage-backlog',
					title: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG'),
					sectionCode: BACKLOG_SECTION_CODE,
					// The icon and the coloured stage svg share one slot, and the icon wins it.
					icon: ui_iconSet_api_vue.Outline.UNDO,
					onClick: () => this.moveToBacklog()
				}];
			},
			backgroundColor() {
				return new tasks_v2_lib_color.Color(this.stage.color).setOpacity(0.1).limit(250).toRgb();
			},
			isDarkColor() {
				return new tasks_v2_lib_color.Color(this.stage.color).isDark();
			},
			readonly() {
				return !this.task?.rights?.sort;
			},
			isScrum() {
				return this.group?.type === tasks_v2_const.GroupType.Scrum;
			},
			// ALG-01 (NORMATIVE): the order of the checks is normative, keep it as written.
			state() {
				if (!this.task) {
					return StageState.RowHidden;
				}

				// A non-scrum project never requests scrum info, so any check above this one would
				// hang a regular field in the skeleton forever.
				if (!this.isScrum) {
					return StageState.StageChip;
				}

				// The stage and the stage list are already there from the main load, so a failed
				// request degrades to today's behavior instead of taking the row away.
				if (this.scrumInfoFailed) {
					return StageState.StageChip;
				}
				if (!this.hasScrumInfo) {
					return StageState.Skeleton;
				}
				if (this.task.placement === 'completedSprint') {
					return StageState.RowHidden;
				}
				if (this.task.placement === 'activeSprint') {
					return StageState.StageChip;
				}

				// Two ways to a row that goes away instead of offering a control that cannot act, and the
				// place is already known by this point: no active sprint means nowhere to move the task,
				// and 'none' is the answer for a task without a scrum item of its own - a domain value of
				// DTO-01 (the ADR keeps 'the place is unknown' out of the model), which the server refuses
				// to move with TASK_NOT_IN_SCRUM. Executed by the row condition in app.js.
				if (this.task.placement === 'none' || !this.task.hasActiveSprint) {
					return StageState.RowHidden;
				}
				return StageState.AddToSprint;
			},
			isStageChipShown() {
				return this.state === StageState.StageChip && Boolean(this.stage?.id);
			},
			isAddShown() {
				return this.state === StageState.AddToSprint;
			},
			isSkeletonShown() {
				return this.state === StageState.Skeleton || this.state === StageState.StageChip && this.isStageLoading;
			},
			// The empty name is what takes the button role and the tab stop off the pill content
			// (HoverPill derives the trigger from the name), and the pill root then takes a tab stop of
			// its own, hence the withTabStop of the template: without it a user who cannot sort tasks
			// gets a focusable control that does nothing.
			addAriaLabel() {
				return this.readonly ? '' : this.loc('TASKS_V2_GROUP_STAGE_ADD_TO_SPRINT');
			},
			// The system start stage (NEW), falling back to the first kanban stage by sort.
			defaultStageId() {
				const stages = this.$store.getters[`${tasks_v2_const.Model.Stages}/getByIds`](this.group?.stagesIds ?? []);
				const defaultStage = stages.find(stage => stage.systemType === 'NEW') ?? [...stages].sort(({
					sort: a
				}, {
					sort: b
				}) => a - b)[0];
				return defaultStage?.id ?? 0;
			}
		},
		watch: {
			taskId() {
				this.subscribeScrumInfoState(this.taskId);
			},
			projectContext() {
				this.stageMenuGen += 1;
				this.isMenuShown = false;
				void this.ensureStage();
				void this.fetchScrumInfo({
					force: true
				});
			}
		},
		created() {
			void this.ensureStage();
		},
		async mounted() {
			this.subscribeScrumInfoState(this.taskId);

			// A registered request is not an answered one, and "the service reports the info while the
			// place is still 'none'" is exactly the entry a group change left already resolved: a plain
			// refetch would short-circuit on it (group-service getScrumInfo) and confirm a flag that
			// stands for nothing. A recreated subfield mounts right there - the field list keys its rows
			// by index, so the appearance of the row builds a new instance whose data() snapshot is taken
			// after that reset - hence the force, which the service does not coalesce.
			const force = tasks_v2_provider_service_groupService.groupService.hasScrumInfo(this.taskId) && this.task?.placement === 'none';
			await this.fetchScrumInfo({
				force
			});
		},
		beforeUnmount() {
			this.isStageUnmounted = true;
			this.unsubscribeScrumInfoState?.();
			this.unsubscribeScrumInfoState = null;
			this.stageLoadGen += 1;
			this.stageMenuGen += 1;
			this.scrumInfoGen += 1;
			this.isStageLoading = false;
			this.isMenuShown = false;
			this.stageRequests.clear();
		},
		methods: {
			subscribeScrumInfoState(taskId) {
				this.unsubscribeScrumInfoState?.();
				this.unsubscribeScrumInfoState = tasks_v2_provider_service_groupService.groupService.subscribeScrumInfoState(taskId, state => {
					if (!this.isStageUnmounted && taskId === this.taskId) {
						this.syncScrumInfo(state);
					}
				});
				this.syncScrumInfo();
			},
			// The single way the subfield asks for the scrum info, and every write of the two flags goes
			// through its guard: the generation and the group are captured before the await and compared
			// after it, so a stale continuation cannot take the field out of the skeleton for an answer
			// that belongs to another project (the guard of the service protects the store, not these
			// flags: it drops the write and returns, and the continuation here would run all the same).
			async fetchScrumInfo(options = {}) {
				if (this.isStageUnmounted || !this.task) {
					return;
				}
				this.scrumInfoGen += 1;
				const gen = this.scrumInfoGen;
				const {
					projectContext
				} = this;

				// A group change resets the place synchronously and leaves hasScrumInfo() true, so the
				// literal ALG-01 would show the unavailable button to a task whose new place is not known
				// yet. The local flag goes back to "loading" until the answer for the new group lands.
				if (options.force === true) {
					this.hasScrumInfo = false;
					this.scrumInfoFailed = false;
				}
				await tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId, options);
				if (this.isStageUnmounted || gen !== this.scrumInfoGen || projectContext !== this.projectContext) {
					return;
				}
				this.syncScrumInfo();
			},
			syncScrumInfo(state = tasks_v2_provider_service_groupService.groupService.getScrumInfoState(this.taskId)) {
				const wasReady = this.hasScrumInfo || this.scrumInfoFailed;
				this.hasScrumInfo = state === 'loaded';
				this.scrumInfoFailed = state === 'error' || state === 'missing';
				if (!wasReady && (state === 'loaded' || state === 'error')) {
					this.applyDefaultStage();
				}
			},
			getStageSvg(color) {
				return new ui_iconSet_api_core.Icon({
					icon: ui_iconSet_api_vue.CRM.STAGE,
					color
				}).render();
			},
			async loadStages(groupId) {
				const group = this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](groupId);
				if (group?.stagesIds?.length) {
					return;
				}
				let request = this.stageRequests.get(groupId);
				if (!request) {
					request = tasks_v2_provider_service_groupService.groupService.getStages(groupId);
					this.stageRequests.set(groupId, request);
				}
				try {
					await request;
				} catch (error) {
					console.error('Stage: getStages error', error);
				} finally {
					if (this.stageRequests.get(groupId) === request) {
						this.stageRequests.delete(groupId);
					}
				}
			},
			async handleClick() {
				if (this.isStageUnmounted || !this.task || !this.groupId || !this.group || this.readonly) {
					return;
				}
				const gen = ++this.stageMenuGen;
				const {
					projectContext,
					groupId
				} = this;
				this.hadFieldFocus = this.hasFieldFocus();
				if (!this.group.stagesIds?.length) {
					await this.loadStages(groupId);
				}
				if (this.isStageUnmounted || gen !== this.stageMenuGen || projectContext !== this.projectContext || this.readonly || !this.group?.stagesIds?.length) {
					return;
				}
				this.isMenuShown = true;
			},
			handleMenuClose() {
				this.stageMenuGen += 1;
				this.isMenuShown = false;
			},
			async handleAddClick() {
				if (this.readonly) {
					return;
				}
				const hadFieldFocus = this.hasFieldFocus();
				const fieldContainer = this.getFieldContainer();
				const error = await tasks_v2_provider_service_taskService.taskService.moveToActiveSprint(this.taskId, this.defaultStageId);

				// The result of a move dropped as stale does not belong to what is on screen any more
				// (task-service #buildStaleMoveResult): nothing is announced and the focus stays where the
				// newer state of the card has put it.
				if (error?.isStale === true) {
					return;
				}
				if (error) {
					void this.announceMoveFailure(error);

					// A failure owes the focus just like a success does: the optimistic write unmounted the
					// button before the POST, and the rollback (task-service #movePlacement) mounts a NEW
					// node in its place, so the focus of the user is left on the body (WCAG 2.4.3). The
					// control that took the place of the unmounted one is here the very one they pressed.
					await this.passFocusTo(() => this.getAddTrigger(), {
						hadFieldFocus,
						fieldContainer
					});
					return;
				}

				// The add button is gone, its place is taken by the stage chip.
				await this.passFocusTo(() => this.$refs.stage, {
					hadFieldFocus,
					fieldContainer
				});
			},
			async moveToBacklog() {
				if (this.readonly) {
					return;
				}
				const isConfirmed = await this.confirmBacklogMove();
				if (!isConfirmed) {
					return;
				}
				const {
					hadFieldFocus
				} = this;
				const fieldContainer = this.getFieldContainer();
				const error = await tasks_v2_provider_service_taskService.taskService.moveToBacklog(this.taskId);

				// On the way back too: a stale result steers neither the voice nor the focus of the row.
				if (error?.isStale === true) {
					return;
				}
				if (error) {
					void this.announceMoveFailure(error);

					// The same on the way back: the rollback brings the chip back as a new node, and the
					// focus is owed to it.
					await this.passFocusTo(() => this.$refs.stage, {
						hadFieldFocus,
						fieldContainer
					});
					return;
				}

				// The chip is gone, its place is taken by the trigger of the add button.
				await this.passFocusTo(() => this.getAddTrigger(), {
					hadFieldFocus,
					fieldContainer
				});
			},
			// Both moves write the place and the stage to the store synchronously, before the POST
			// (task-service #movePlacement), so the state of the subfield is recomputed at once and the
			// node holding the focus of the user is unmounted; the focus then leaks to the body and the
			// row owes it to the control that took the place of the unmounted one (WCAG 2.4.3, 4.1.3).
			// The shape is the one of hover-pill.js handleClear(): after the render, and only when the
			// focus is actually lost: a user who moved on inside the card keeps theirs.
			async passFocusTo(getTarget, {
				hadFieldFocus,
				fieldContainer
			}) {
				if (!hadFieldFocus) {
					return;
				}
				await this.$nextTick();
				if (document.activeElement !== document.body) {
					return;
				}

				// The row can also disappear entirely: with a stale hasActiveSprint (the sprint was
				// completed by someone else) the card row condition hides it by task.placement, and
				// nothing of the subfield is left. The nearest anchor is then the project field of the
				// same field container: the row right above the vanished one, and a real tab stop.
				const target = getTarget() ?? fieldContainer?.querySelector(LOST_FOCUS_ANCHOR_SELECTOR);
				if (target?.isConnected) {
					target.focus();
				}
			},
			hasFieldFocus() {
				const active = document.activeElement;

				// No focus at all, or the element that had it is already gone: there is nothing to steal
				// and nowhere to go back to, so the row takes care of the focus.
				if (!active || active === document.body || !active.isConnected) {
					return true;
				}
				return [this.$refs.stage, this.$refs.add?.$el].some(element => element?.contains(active) === true);
			},
			getFieldContainer() {
				const element = this.$refs.stage ?? this.$refs.add?.$el;
				return element?.closest(FIELD_CONTAINER_SELECTOR) ?? null;
			},
			getAddTrigger() {
				return this.$refs.add?.$el?.querySelector(HOVER_PILL_TRIGGER_SELECTOR) ?? null;
			},
			// A failed move rolls the place and the stage back (task-service #movePlacement) and nothing
			// else reports it: for the user the control just changed optimistically and silently came
			// back to what it was (WCAG 4.1.3, 3.3.1). ui.a11y is loaded lazily, the same way
			// epic-dialog.js does it.
			async announceMoveFailure(error) {
				const message = this.getMoveFailureMessage(error);
				try {
					const {
						LiveAnnouncer
					} = await main_core.Runtime.loadExtension('ui.a11y');
					LiveAnnouncer.announce(message, 'assertive');
				} catch {
					// Announcement is best-effort; a failed extension load must not break the flow.
				}
			},
			// The code of the refusal decides whose words the user hears: the server localizes the codes
			// of the move and the refusal of the right, and only those are its own text for a human. A
			// failure of the transport brings no code and an internal message, and the phrase of the row
			// says the same thing as the common phrase of the server would.
			// A message equal to its own code is not a text for a human either: that is the last fallback
			// of the server (Scrum.php buildPlacementError), taken when the portal holds no phrase for the
			// language of the answer at all, and saying "COMPLETED_SPRINT_IS_CLOSED" out loud is worse than
			// the common phrase of the row.
			getMoveFailureMessage(error) {
				const isPhrase = LOCALIZED_MOVE_ERROR_CODES.has(error?.code) && error.message !== error.code;
				const message = isPhrase ? error.message : '';
				return message || this.loc('TASKS_V2_GROUP_STAGE_MOVE_ERROR');
			},
			confirmBacklogMove() {
				return new Promise(resolve => {
					// create() and not show(): show() builds the very same box and drops the instance
					// (messagebox.js), and the instance is the only place the anchors of the dialog can be
					// written from the outside. Everything below is the option set show() would have used.
					const confirmation = ui_dialogs_messagebox.MessageBox.create({
						useAirDesign: true,
						title: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG_CONFIRM_TITLE'),
						message: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG_CONFIRM'),
						buttons: ui_dialogs_messagebox.MessageBoxButtons.OK_CANCEL,
						okCaption: this.loc('TASKS_V2_GROUP_STAGE_BACKLOG_CONFIRM_BUTTON'),
						// The answer is resolved BEFORE the box is closed, and the order is the whole
						// point: close() fires onClose synchronously, so closing first would settle the
						// promise with the refusal below and the confirmed move would never run.
						onOk: box => {
							resolve(true);
							box.close();
						},
						onCancel: box => {
							resolve(false);
							box.close();
						},
						popupOptions: {
							closeByEsc: true,
							// Neither ui.dialogs.messagebox nor main.popup gives the trap by default: the
							// built-in one is gated behind the ui.a11y setting, on for dev environments
							// only. Without it the dialog gets no initial focus, no Tab kept inside and no
							// focus returned on close: ui.system.menu would hand it back to the chip under
							// the modal overlay (WCAG 2.1.2, 2.4.3).
							//
							// The trap is an object and not `true` because of the target of the return: the
							// box is created synchronously inside the onClick of the menu item, so
							// FocusTrap.captureActiveElement() (popup.ts) remembers the MENU ITEM, and by the
							// time the dialog closes that node is gone. The default restore then finds it
							// unfocusable, falls through to FocusMonitor, and every way out of the dialog
							// (Esc, "Cancel", the overlay) leaves the focus on the body (WCAG 2.4.3). An
							// explicit target covers all of them at once. The object does not turn the trap
							// off: only `focusTrap: false` does, a plain object is merged over the defaults
							// (popup.ts #initFocusTrap), and a function target is a documented shape of
							// restoreFocus (ui.a11y focus-trap.ts).
							focusTrap: {
								restoreFocus: () => this.$refs.stage
							},
							events: {
								// Closing without a button is a refusal; an already settled promise ignores this.
								onClose: () => resolve(false)
							}
						}
					});
					this.markConfirmAnchors(confirmation);
					confirmation.show();
				});
			},
			// PopupOptions carries a className and no data-*, and the buttons come from the OK_CANCEL
			// preset, so the anchors are written onto the nodes themselves: setDataSet() puts one into the
			// dataset of the button container (ui.buttons base-button.js), and the popup container is the
			// node the ui-message-box class sits on, the one the suite reads as the dialog. Nothing is
			// replaced by this: the preset keeps its own callbacks, and popupOptions - the focus trap of
			// the dialog included - is passed through untouched.
			markConfirmAnchors(box) {
				for (const button of box.getButtons()) {
					const testId = CONFIRM_BUTTON_TEST_IDS[button.getId()];
					if (testId) {
						button.setDataSet({
							testid: testId
						});
					}
				}

				// Reading the popup builds it, which is what show() is about to do a line later anyway.
				const container = box.getPopupWindow().getPopupContainer();
				if (container) {
					container.dataset.testid = CONFIRM_TEST_ID;
				}
			},
			async setStage(stageId) {
				const scrumManager = new tasks_v2_lib_scrumManager.ScrumManager({
					taskId: this.task.id,
					parentId: this.task.parentId,
					groupId: this.task.groupId
				});
				const isScrum = scrumManager.isScrum(this.group?.type);
				let isFinishStage = false;
				if (isScrum) {
					const stage = (await this.$store.getters[`${tasks_v2_const.Model.Stages}/getById`](stageId)) ?? null;
					isFinishStage = stage?.systemType === 'FINISH';
				}
				if (isFinishStage) {
					try {
						const {
							checkListCompletionService,
							isCompletionSuccessful
						} = await main_core.Runtime.loadExtension('tasks.v2.lib.check-list-completion');
						// V2 always delegates checklist completion to the server, even for an empty client snapshot
						const moveToFinishStage = () => tasks_v2_provider_service_taskService.taskService.setStage(this.taskId, stageId, {
							completeWithChecklist: true
						});
						const completionResult = await checkListCompletionService.run({
							taskId: this.taskId,
							complete: moveToFinishStage,
							completeWithChecklist: moveToFinishStage,
							completeAsIs: () => tasks_v2_provider_service_taskService.taskService.setStage(this.taskId, stageId),
							beforeComplete: () => scrumManager.handleDodDisplay()
						});
						if (!isCompletionSuccessful(completionResult)) {
							return completionResult.error;
						}
					} catch (error) {
						console.error('Stage: setStage error', error);
						return error;
					}
				} else {
					const error = await tasks_v2_provider_service_taskService.taskService.setStage(this.taskId, stageId);
					if (error) {
						return error;
					}
				}
				if (isScrum) {
					void scrumManager?.handleParentState();
				}
				return null;
			},
			async ensureStage() {
				const gen = ++this.stageLoadGen;
				const {
					projectContext,
					groupId
				} = this;
				this.isStageLoading = false;
				if (this.isStageUnmounted || !this.task || !groupId || this.stage?.id) {
					return;
				}
				if (!this.group?.stagesIds?.length) {
					this.isStageLoading = true;
					try {
						await this.loadStages(groupId);
					} finally {
						if (gen === this.stageLoadGen) {
							this.isStageLoading = false;
						}
					}
				}
				if (!this.isStageUnmounted && gen === this.stageLoadGen && projectContext === this.projectContext) {
					this.applyDefaultStage();
				}
			},
			applyDefaultStage() {
				// A freshly created project has no assigned stage yet, so the server returns
				// no stage on update.
				if (this.stage?.id) {
					return;
				}

				// The pick belongs to the state that draws a chip, and to that state alone: outside the
				// active sprint a scrum task has no stage at all, and while its place is unknown a guess is
				// just as wrong - a default would show a stage the task does not have. A failed request is
				// the state that needs it: ALG-01 degrades to the chip there, and a task of the backlog has
				// no stage of its own to draw (removeTasksFromKanban writes STAGE_ID = 0), so without the
				// pick the row keeps its title and an empty right side until the card is reopened. Criterion
				// 11 promises the chip here, and so does the contract of the field in the knowledge base: a
				// missing stage is a recoverable state, not a terminal loading one.
				if (this.state !== StageState.StageChip) {
					return;
				}
				if (this.defaultStageId) {
					tasks_v2_provider_service_taskService.taskService.updateStoreTask(this.taskId, {
						stageId: this.defaultStageId
					});
				}
			}
		},
		template: `
		<!-- aria-expanded stays false: the menu stamps the open state itself and writes this value back on close. -->
		<component
			:is="readonly ? 'div' : 'button'"
			v-if="isStageChipShown"
			:type="readonly ? null : 'button'"
			class="tasks-field-group-stage"
			:class="{ '--dark': isDarkColor, '--readonly': readonly }"
			:style="{
				'--stage-color': '#' + stage.color,
				'--stage-background': backgroundColor,
			}"
			:title="stage?.title"
			:aria-label="readonly ? null : loc('TASKS_V2_GROUP_STAGE_ARIA_LABEL')"
			:aria-haspopup="readonly ? null : 'menu'"
			:aria-expanded="readonly ? null : false"
			:data-task-id="taskId"
			:data-task-field-id="'stageId'"
			:data-task-field-value="stageId"
			:data-task-stage-title="stage?.title"
			:data-testid="'tasks-field-group-stage-chip-' + taskId"
			ref="stage"
			@click="handleClick"
		>
			<div class="tasks-field-group-stage-text-container print-background-white print-font-weight-normal print-no-padding-left print-font-size-lg">
				<div class="tasks-field-group-stage-text print-font-color-base-1">{{ stage.title }}</div>
			</div>
			<div class="tasks-field-group-stage-arrow print-ignore"/>
			<BIcon v-if="!readonly" :name="Outline.CHEVRON_DOWN_S" class="print-ignore" aria-hidden="true"/>
		</component>
		<FieldAdd
			v-else-if="isAddShown"
			:icon="Outline.STAGE_PLUS"
			:text="loc('TASKS_V2_GROUP_STAGE_ADD_TO_SPRINT')"
			:ariaLabel="addAriaLabel"
			:withTabStop="!readonly"
			:data-testid="'tasks-field-group-stage-add-btn-' + taskId"
			ref="add"
			@click="handleAddClick"
		/>
		<div
			v-else-if="isSkeletonShown"
			class="tasks-field-group-stage-loader"
			:data-testid="'tasks-field-group-stage-skeleton-' + taskId"
		>
			<BLine :width="80" :height="10"/>
		</div>
		<BMenu v-if="isMenuShown" :options="menuOptions()" @close="handleMenuClose"/>
	`
	};

	class EpicCreateFooter extends ui_entitySelector.BaseFooter {
		render() {
			return main_core.Tag.render`
			<div
				class="ui-selector-footer-default tasks-v2-group-epic-footer"
				data-testid="tasks-epic-selector-footer"
			>
				<button
					type="button"
					class="ui-selector-footer-link"
					data-testid="tasks-epic-selector-manage-btn"
					onclick="${this.getOption('onManageEpic')}"
				>
					${this.getOption('manageLabel')}
				</button>
				<span class="tasks-v2-group-epic-footer-hint">
					${this.getOption('hint')}
				</span>
			</div>
		`;
		}
	}

	const dialogs = {};

	// Per-group mutable state kept separate from dialog instances so that
	// concurrent show() calls for different tasks never corrupt each other.
	const dialogStates = {};

	// Monotonic across all groups and tasks, so an id is never reused: a create captured before its
	// window ended cannot match the id of a window opened for the same task afterwards.
	let lastOperationId = 0;
	function getState(groupId) {
		dialogStates[groupId] ??= {
			taskId: 0,
			operations: {},
			suppressBindForEpicId: null,
			onClose: null
		};
		return dialogStates[groupId];
	}
	function startOperationWindow(state, taskId) {
		lastOperationId += 1;
		const {
			operations
		} = state;
		operations[taskId] = lastOperationId;
		return lastOperationId;
	}
	function endOperationWindow(state, taskId) {
		const {
			operations
		} = state;
		delete operations[taskId];
	}
	function isCurrentOperationWindow(state, taskId, operationId) {
		// An ended window leaves no entry, so an undefined lookup must not read as "still current".
		return operationId > 0 && state.operations[taskId] === operationId;
	}

	// Bound the pending-retry registry. An auto-hidden retry toast never delivers a local 'close'
	// event (see the 'close' handler below), so entries would otherwise accumulate for the whole
	// singleton lifecycle. Evict the oldest on overflow instead of using a timer, which would fight
	// the toast's hover-to-pause auto-hide and could drop a still-visible Retry.
	const MAX_PENDING_RETRIES = 20;
	const epicDialog = new class {
		#pendingRetries = new Map();
		#openingEpicLists = new Map();
		constructor() {
			// Event/action names are stable constants of ui.notification-manager (not re-exported).
			ui_notificationManager.Notifier.subscribe('action', event => {
				const {
					id,
					action
				} = event.getData();
				if (action !== 'button_1' || !this.#pendingRetries.has(id)) {
					return;
				}
				const {
					taskId,
					groupId,
					name
				} = this.#pendingRetries.get(id);
				this.#pendingRetries.delete(id);
				if (!this.#isTaskStillInGroup(taskId, groupId)) {
					return;
				}
				if (!this.#canUpdateScrumFields(taskId)) {
					this.#closeDialog(groupId);
					return;
				}

				// A retry click is a fresh explicit intent, so it opens a new operation window for its
				// task rather than reusing the one the failed attempt was captured in.
				// #createEpic re-throws on failure; the error is already surfaced via #notifyServerError,
				// so swallow it here to avoid an unhandled rejection on a repeated retry click.
				const operationId = startOperationWindow(getState(groupId), taskId);
				void this.#createEpic(taskId, groupId, name, operationId).catch(() => {});
			});

			// Drop a pending retry when its toast is closed manually. Auto-hide does not reach here
			// (it only broadcasts 'close' to other tabs, never to us), so the size cap in
			// #notifyServerError is what ultimately keeps the registry bounded.
			ui_notificationManager.Notifier.subscribe('close', event => {
				this.#pendingRetries.delete(event.getData().id);
			});
		}
		show(params) {
			const taskId = params.taskId;
			const groupId = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId).groupId;
			const state = getState(groupId);
			// Every open starts a fresh operation window for its own task, so anything still in flight
			// from a previous open of that task must not write back. Only this task's window is touched:
			// opening for a different task merely re-targets the shared per-group dialog and must not
			// cancel a create already started for another task of the same group.
			startOperationWindow(state, taskId);
			state.taskId = taskId;
			// The focus-return callback lives in the per-group state, not in a singleton field: the dialog
			// is cached per group, so two card fields of different tasks must not overwrite each other's.
			state.onClose = params.onClose ?? null;
			// Clear any stale suppression so a fresh show() cannot inherit a previous create's guard.
			state.suppressBindForEpicId = null;

			// Proactively hide the "create epic" footer when the server would deny creation.
			// The right is stable per (group + user), so reading it at the first (lazy) dialog
			// creation is correct; the dialog is cached per group afterwards.
			const canCreateEpic = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId).canCreateEpic === true;
			dialogs[groupId] ??= this.#createDialog(groupId, canCreateEpic);
			this.#syncCreateAction(groupId, canCreateEpic);

			// The dialog is cached per group and #setFooterError() mutates the footer label in place,
			// so a previous empty-name error would persist into this open. Reset it to the normal label.
			this.#setFooterError(groupId, main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_FOOTER_CREATE'));
			const epicId = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId).epicId;
			const items = epicId ? [[tasks_v2_const.EntitySelectorEntity.Epic, epicId]] : [];

			// On the first open the dynamic-load dialog has no items yet, so selectItemsByIds()
			// (it iterates getItems()) cannot preselect the bound epic. setPreselectedItems()
			// makes the dialog select it while loading; selectItemsByIds() then keeps reuse opens
			// in sync once items already exist. Without this, opening/closing without changes
			// reads zero selected items and clears the existing binding (epicId: 0).
			dialogs[groupId].setPreselectedItems(items);
			dialogs[groupId].selectItemsByIds(items);
			dialogs[groupId].showTo(params.targetNode);
		}
		syncCreateAvailability(taskId) {
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!task) {
				return;
			}
			const groupId = task.groupId;
			const dialog = dialogs[groupId];
			if (!dialog || getState(groupId).taskId !== taskId) {
				return;
			}
			this.#syncCreateAction(groupId, task.canCreateEpic === true);
		}
		#createDialog(groupId, canCreateEpic) {
			// Preselection is set per-open in show() via setPreselectedItems() because the dialog
			// is created once and reused; computing it here from mutable state would be a stale read.
			const preselectedItems = [];
			return new tasks_v2_lib_entitySelectorDialog.EntitySelectorDialog({
				context: 'tasks-card',
				multiple: false,
				hideOnDeselect: true,
				enableSearch: true,
				entities: [{
					id: tasks_v2_const.EntitySelectorEntity.Epic,
					options: {
						groupId
					},
					dynamicLoad: true,
					dynamicSearch: true
				}],
				searchOptions: {
					allowCreateItem: canCreateEpic,
					footerOptions: {
						label: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_FOOTER_CREATE')
					}
				},
				footer: canCreateEpic ? EpicCreateFooter : null,
				footerOptions: this.#getFooterOptions(groupId),
				preselectedItems,
				events: {
					onLoad: () => this.#fillStore(groupId),
					'Search:onItemCreateAsync': event => this.#handleItemCreate(groupId, event)
				},
				popupOptions: {
					events: {
						onClose: () => this.#handleEpicSelect(groupId)
					}
				}
			});
		}
		#handleItemCreate = async (groupId, event) => {
			const name = (event.getData().searchQuery.getQuery() ?? '').trim();
			if (name === '') {
				const errorMessage = main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_EMPTY_NAME_ERROR');
				this.#setFooterError(groupId, errorMessage);

				// The footer label is a visual-only change; announce it so screen readers
				// learn why the create failed (WCAG 4.1.3 / 3.3.1). ui.a11y is loaded lazily
				// here so this rare error path does not pull ~60 KB into the card's initial load.
				try {
					const {
						LiveAnnouncer
					} = await main_core.Runtime.loadExtension('ui.a11y');
					LiveAnnouncer.announce(errorMessage, 'assertive');
				} catch {
					// Announcement is best-effort; a failed extension load must not break the flow.
				}

				// Reject keeps the dialog open and the entered query untouched.
				throw new Error('empty name');
			}

			// Capture taskId synchronously and open the operation window this create owns, so that
			// neither a concurrent show() nor a selection made while the request is in flight can
			// redirect or overwrite the binding. A create started now is current by definition; it
			// stops being current once the dialog is closed or reopened for this same task.
			const state = getState(groupId);
			const taskId = state.taskId;
			if (!this.#canUpdateScrumFields(taskId)) {
				this.#closeDialog(groupId);
				return;
			}
			const operationId = startOperationWindow(state, taskId);
			await this.#createEpic(taskId, groupId, name, operationId);
		};
		#getFooterOptions(groupId) {
			return {
				manageLabel: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_FOOTER_MANAGE'),
				hint: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_FOOTER_HINT'),
				onManageEpic: () => this.#showEpicList(groupId)
			};
		}
		#showEpicList = async groupId => {
			const state = getState(groupId);
			const taskId = state.taskId;
			const operationId = state.operations[taskId];
			if (this.#openingEpicLists.get(groupId) === operationId) {
				return;
			}
			this.#openingEpicLists.set(groupId, operationId);
			try {
				let epic = null;
				try {
					const {
						Epic
					} = await main_core.Runtime.loadExtension('tasks.scrum.epic');
					if (!main_core.Type.isFunction(Epic)) {
						throw new TypeError('The tasks.scrum.epic extension does not export Epic');
					}
					if (!isCurrentOperationWindow(state, taskId, operationId) || state.taskId !== taskId) {
						return;
					}
					epic = new Epic({
						view: 'list',
						groupId
					});
				} catch {
					this.#notifyEpicListError();
					return;
				}
				epic.show();
			} finally {
				if (this.#openingEpicLists.get(groupId) === operationId) {
					this.#openingEpicLists.delete(groupId);
				}
			}
		};
		#notifyEpicListError() {
			ui_notificationManager.Notifier.notifyViaBrowserProvider({
				id: `tasks-epic-list-error-${main_core.Text.getRandom()}`,
				text: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_LIST_LOAD_ERROR')
			});
		}
		#createEpic = async (taskId, groupId, name, operationId) => {
			try {
				const response = await main_core.ajax.runAction('tasks.scrum.epic.createEpic', {
					data: {
						groupId,
						name
					}
				});
				this.#applyCreatedEpic(taskId, groupId, operationId, response.data);
			} catch (response) {
				this.#notifyServerError(taskId, groupId, name, response);
				throw response;
			}
		};

		// The create action returns code TASKS_EC_02 (Group::ACTION_CREATE_TASKS denied) for
		// read-only roles; ajax.runAction rejects with a plain { errors: [{ code }] } payload.
		#isAccessDenied(response) {
			const errors = response?.errors;
			return Array.isArray(errors) && errors.some(error => error?.code === 'TASKS_EC_02');
		}
		#applyCreatedEpic(taskId, groupId, operationId, data) {
			const epic = {
				id: data.id,
				title: data.name,
				color: data.color
			};

			// The epic exists on the server regardless of what the user did meanwhile, so it is always
			// stored and listed. Only the write-back below is dropped for a stale operation window.
			void tasks_v2_core.Core.getStore().dispatch(`${tasks_v2_const.Model.Epics}/insert`, epic);
			const dialog = dialogs[groupId];
			const state = getState(groupId);
			const isCurrentOperation = isCurrentOperationWindow(state, taskId, operationId) && this.#isTaskStillInGroup(taskId, groupId);
			if (dialog) {
				dialog.addItem({
					entityId: tasks_v2_const.EntitySelectorEntity.Epic,
					id: epic.id,
					title: epic.title,
					avatarOptions: {
						bgColor: epic.color
					},
					// Provider returns its items in the 'recents' tab; place the created epic in the
					// same tab so it stays visible (and rendered) when the dialog is reopened.
					tabs: 'recents'
				});
				if (isCurrentOperation && state.taskId === taskId) {
					// The explicit update below already binds the epic; suppress the duplicate bind
					// that onClose would trigger — but only when it is still this same epic.
					// Programmatic selectItemsByIds does not emit onClose, so we key suppression
					// to the epic id rather than relying on "the next close" (which may be a
					// different epic chosen by the user in the same open dialog).
					state.suppressBindForEpicId = epic.id;
					dialog.selectItemsByIds([[tasks_v2_const.EntitySelectorEntity.Epic, epic.id]]);
				}
			}
			if (isCurrentOperation) {
				if (!this.#canUpdateScrumFields(taskId)) {
					this.#closeDialog(groupId);
					return;
				}
				void tasks_v2_provider_service_taskService.taskService.update(taskId, {
					epicId: epic.id
				});
			}
		}
		#isTaskStillInGroup(taskId, groupId) {
			return tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.groupId === groupId;
		}
		#syncCreateAction(groupId, canCreateEpic) {
			const dialog = dialogs[groupId];
			const searchTab = dialog.getSearchTab?.();
			if (searchTab && searchTab.canCreateItem?.() !== canCreateEpic) {
				searchTab.setAllowCreateItem(canCreateEpic, {
					label: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_FOOTER_CREATE')
				});
			}
			const hasCreateFooter = dialog.getFooter() instanceof EpicCreateFooter;
			if (hasCreateFooter !== canCreateEpic) {
				dialog.setFooter(canCreateEpic ? EpicCreateFooter : null, this.#getFooterOptions(groupId));
			}
		}
		#setFooterError(groupId, message) {
			const footer = dialogs[groupId]?.getSearchTab?.()?.getFooter?.();
			footer?.setLabel?.(message);
		}
		#notifyServerError(taskId, groupId, name, response) {
			// An access-denied failure is deterministic: retrying will fail the same way, so show a
			// plain message without a Retry button and without registering a pending retry.
			if (this.#isAccessDenied(response)) {
				ui_notificationManager.Notifier.notifyViaBrowserProvider({
					id: `tasks-epic-create-error-${main_core.Text.getRandom()}`,
					text: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_CREATE_ACCESS_DENIED')
				});
				return;
			}
			const id = `tasks-epic-create-error-${main_core.Text.getRandom()}`;
			if (this.#pendingRetries.size >= MAX_PENDING_RETRIES) {
				this.#pendingRetries.delete(this.#pendingRetries.keys().next().value);
			}
			this.#pendingRetries.set(id, {
				taskId,
				groupId,
				name
			});
			ui_notificationManager.Notifier.notifyViaBrowserProvider({
				id,
				text: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_CREATE_SERVER_ERROR'),
				button1Text: main_core.Loc.getMessage('TASKS_V2_GROUP_EPIC_CREATE_RETRY')
			});
		}
		#handleEpicSelect = async groupId => {
			const dialog = dialogs[groupId];
			const state = getState(groupId);

			// End the operation window of the task the dialog currently targets, synchronously before any
			// await: whatever the user chose on close wins over an inline create still in flight for THAT
			// task. Other tasks of the group keep their own windows, so their pending creates survive.
			endOperationWindow(state, state.taskId);

			// Consume the callback before any early return below: focus has to go back to the field
			// on every close, even when nothing gets bound. Consuming makes it fire exactly once.
			const onClose = state.onClose;
			state.onClose = null;
			onClose?.();
			if (!dialog?.isLoaded()) {
				// Nothing selectable yet; drop any pending suppression so it cannot leak.
				state.suppressBindForEpicId = null;
				return;
			}
			const suppressedEpicId = state.suppressBindForEpicId;
			state.suppressBindForEpicId = null; // consume once, regardless of outcome

			// Capture the id synchronously before the await so a concurrent show() cannot redirect the bind.
			const taskId = state.taskId;
			if (!this.#isTaskStillInGroup(taskId, groupId)) {
				return;
			}
			const epicId = await this.#fillStore(groupId);
			if (!this.#isTaskStillInGroup(taskId, groupId)) {
				return;
			}

			// The bound epic is preselected in show(), but the preselect reaches the server only on the
			// first open: the dialog is cached per group and Dialog.load() is a no-op once it has loaded.
			// So a later task of the same group gets its epic as an item only if the first page of the
			// provider happens to carry it; an epic of another group never becomes an item at all. In
			// both cases nothing is selected, and such a close means "nothing was chosen" — it must not
			// be written back as "the epic was removed".
			if (epicId === 0 && !this.#isBoundEpicSelectable(taskId, dialog)) {
				return;
			}

			// The inline-created epic was already bound in #applyCreatedEpic; skip the
			// redundant re-bind only when the closing selection is still that same epic.
			// Programmatic selectItemsByIds does not emit onClose, so suppression must be
			// keyed to the epic id and must never rely on "the next close".
			if (suppressedEpicId !== null && suppressedEpicId === epicId) {
				return;
			}
			if (!this.#canUpdateScrumFields(taskId)) {
				this.#closeDialog(groupId);
				return;
			}
			await tasks_v2_provider_service_taskService.taskService.update(taskId, {
				epicId
			});
		};
		#isBoundEpicSelectable(taskId, dialog) {
			const boundEpicId = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.epicId ?? 0;
			if (boundEpicId <= 0) {
				return true;
			}
			return dialog.getItems().some(item => item.getEntityId() === tasks_v2_const.EntitySelectorEntity.Epic && String(item.getId()) === String(boundEpicId));
		}
		#canUpdateScrumFields(taskId) {
			return typeof taskId !== 'number' || tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.canUpdateScrumFields !== false;
		}
		#closeDialog(groupId) {
			const dialog = dialogs[groupId];
			if (typeof dialog?.isShown !== 'function' || dialog.isShown()) {
				dialog.hide();
			}
		}
		#fillStore = async groupId => {
			const item = dialogs[groupId]?.getSelectedItems()[0];
			if (!item) {
				return 0;
			}
			const epic = {
				id: item.getId(),
				title: item.getTitle(),
				color: item.getAvatarOption('bgColor')
			};
			await tasks_v2_core.Core.getStore().dispatch(`${tasks_v2_const.Model.Epics}/insert`, epic);
			return epic.id;
		};
	}();

	// @vue/component
	const Epic = {
		components: {
			TextXs: ui_system_typography_vue.TextXs,
			BIcon: ui_iconSet_api_vue.BIcon,
			BLine: ui_system_skeleton_vue.BLine
		},
		inject: {
			task: {},
			taskId: {}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				scrumInfoState: typeof tasks_v2_provider_service_groupService.groupService.getScrumInfoState === 'function' ? tasks_v2_provider_service_groupService.groupService.getScrumInfoState(this.taskId) : 'loaded',
				unsubscribeScrumInfoState: null,
				isDialogShown: false,
				returnFocusElement: null
			};
		},
		computed: {
			epic() {
				return this.$store.getters[`${tasks_v2_const.Model.Epics}/getById`](this.task.epicId);
			},
			// The name and the color of a restricted epic belong to a group the user may not read, so the
			// field shows the same thing it shows for a task without an epic. The binding itself stays.
			visibleEpic() {
				return this.epic?.isRestricted === true ? null : this.epic;
			},
			epicColor() {
				if (!this.visibleEpic) {
					return '';
				}
				return new tasks_v2_lib_color.Color(this.visibleEpic.color).toRgb();
			},
			backgroundColor() {
				if (!this.visibleEpic) {
					return '';
				}
				return new tasks_v2_lib_color.Color(this.visibleEpic.color).setOpacity(0.3).limit(250).toRgb();
			},
			isDarkColor() {
				if (!this.visibleEpic) {
					return false;
				}
				return new tasks_v2_lib_color.Color(this.visibleEpic.color).isDark();
			},
			canUpdateScrumFields() {
				return typeof this.taskId !== 'number' || this.task.canUpdateScrumFields !== false && this.task.rights?.edit !== false;
			},
			hasScrumInfo() {
				return this.scrumInfoState === 'loaded';
			}
		},
		watch: {
			taskId: async function onTaskIdChange() {
				this.subscribeScrumInfoState?.(this.taskId);
				await this.loadScrumInfo();
			},
			'task.groupId': function onGroupChange() {
				void this.updateScrumInfoState();
			},
			'task.canCreateEpic': function onCanCreateEpicChange() {
				epicDialog.syncCreateAvailability(this.taskId);
			}
		},
		async mounted() {
			this.subscribeScrumInfoState(this.taskId);
			await this.updateScrumInfoState();

			// A create-mode draft has a string taskId, so getScrumInfo above no-ops and never confirms the
			// create-epic right; resolve it by groupId and update an already-open non-reactive selector.
			await tasks_v2_provider_service_groupService.groupService.getEpicCreationRight(this.taskId);
			epicDialog.syncCreateAvailability(this.taskId);
		},
		beforeUnmount() {
			this.unsubscribeScrumInfoState?.();
		},
		methods: {
			subscribeScrumInfoState(taskId) {
				this.unsubscribeScrumInfoState?.();
				this.unsubscribeScrumInfoState = tasks_v2_provider_service_groupService.groupService.subscribeScrumInfoState?.(taskId, state => {
					this.scrumInfoState = state;
				});
			},
			async updateScrumInfoState() {
				let request = tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId);
				this.scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) ?? 'loaded';
				await request;

				// A group change can finish the old request before the update flow starts its force refetch.
				// Start or join the current generation instead of accepting the stale loading state.
				if (tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) === 'loading') {
					request = tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId);
					this.scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) ?? 'loaded';
					await request;
				}
				this.scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) ?? 'loaded';
			},
			async loadScrumInfo() {
				if (typeof this.updateScrumInfoState !== 'function') {
					await tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId);
					this.hasScrumInfo = tasks_v2_provider_service_groupService.groupService.hasScrumInfo(this.taskId);
					return;
				}
				await this.updateScrumInfoState();
			},
			showDialog() {
				if (!this.canUpdateScrumFields) {
					return;
				}
				this.returnFocusElement = document.activeElement;
				this.isDialogShown = true;
				epicDialog.show({
					targetNode: this.$el,
					taskId: this.taskId,
					onClose: this.handleDialogClose
				});
			},
			handleDialogClose() {
				this.isDialogShown = false;
				const element = this.returnFocusElement;
				this.returnFocusElement = null;
				if (element?.isConnected) {
					element.focus?.();
				}
			}
		},
		template: `
		<button
			v-if="hasScrumInfo && canUpdateScrumFields"
			type="button"
			class="tasks-field-epic print-background-white"
			:class="{ '--dark': isDarkColor, '--filled': visibleEpic }"
			:style="{
				'--epic-color': epicColor,
				'--epic-background': backgroundColor,
			}"
			:title="visibleEpic?.title"
			:aria-label="loc('TASKS_V2_GROUP_EPIC_ARIA_LABEL')"
			aria-haspopup="dialog"
			:aria-expanded="isDialogShown"
			@click="showDialog"
		>
			<TextXs className="tasks-field-epic-title">
				{{ visibleEpic?.title || loc('TASKS_V2_GROUP_CHOOSE_EPIC') }}
			</TextXs>
			<BIcon :name="Outline.CHEVRON_DOWN_S" class="print-ignore" aria-hidden="true"/>
		</button>
		<div v-else-if="hasScrumInfo" class="tasks-field-epic --readonly print-background-white" :class="{ '--dark': isDarkColor, '--filled': visibleEpic }">
			<TextXs className="tasks-field-epic-title">{{ visibleEpic?.title || '-' }}</TextXs>
		</div>
		<div v-else-if="scrumInfoState === 'loading'" class="tasks-field-epic-loader">
			<BLine :width="80" :height="10"/>
		</div>
	`
	};

	// @vue/component
	const StoryPoints = {
		components: {
			TextXs: ui_system_typography_vue.TextXs,
			BLine: ui_system_skeleton_vue.BLine
		},
		inject: {
			task: {},
			taskId: {}
		},
		setup() {},
		data() {
			return {
				isFocused: false,
				scrumInfoState: typeof tasks_v2_provider_service_groupService.groupService.getScrumInfoState === 'function' ? tasks_v2_provider_service_groupService.groupService.getScrumInfoState(this.taskId) : 'loaded',
				unsubscribeScrumInfoState: null
			};
		},
		computed: {
			epic() {
				return tasks_v2_core.Core.getStore()?.getters?.[`${tasks_v2_const.Model.Epics}/getById`]?.(this.task.epicId);
			},
			storyPoints() {
				return this.task.storyPoints?.trim();
			},
			canUpdateScrumFields() {
				return typeof this.taskId !== 'number' || this.task.canUpdateScrumFields !== false;
			}
		},
		watch: {
			taskId: async function onTaskIdChange() {
				this.subscribeScrumInfoState?.(this.taskId);
				await this.loadScrumInfo();
			},
			'task.groupId': function onGroupChange() {
				void this.updateScrumInfoState();
			}
		},
		async mounted() {
			this.subscribeScrumInfoState(this.taskId);
			await this.updateScrumInfoState();
		},
		beforeUnmount() {
			this.unsubscribeScrumInfoState?.();
		},
		methods: {
			subscribeScrumInfoState(taskId) {
				this.unsubscribeScrumInfoState?.();
				this.unsubscribeScrumInfoState = tasks_v2_provider_service_groupService.groupService.subscribeScrumInfoState?.(taskId, state => {
					this.scrumInfoState = state;
				});
			},
			async updateScrumInfoState() {
				let request = tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId);
				this.scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) ?? 'loaded';
				await request;

				// A group change can finish the old request before the update flow starts its force refetch.
				// Start or join the current generation instead of accepting the stale loading state.
				if (tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) === 'loading') {
					request = tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId);
					this.scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) ?? 'loaded';
					await request;
				}
				this.scrumInfoState = tasks_v2_provider_service_groupService.groupService.getScrumInfoState?.(this.taskId) ?? 'loaded';
			},
			async loadScrumInfo() {
				if (typeof this.updateScrumInfoState !== 'function') {
					await tasks_v2_provider_service_groupService.groupService.getScrumInfo(this.taskId);
					this.hasScrumInfo = tasks_v2_provider_service_groupService.groupService.hasScrumInfo(this.taskId);
					return;
				}
				await this.updateScrumInfoState();
			},
			async handleClick() {
				if (!this.canUpdateScrumFields) {
					return;
				}
				this.isFocused = true;
				await this.$nextTick();
				this.$refs.input.focus();
			},
			handleBlur() {
				this.isFocused = false;
				if (!this.canUpdateScrumFields) {
					return;
				}
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					storyPoints: this.$refs.input.value.trim()
				});
			}
		},
		template: `
		<div
			v-if="scrumInfoState === 'loaded' && epic?.isRestricted"
			class="tasks-field-story-points --restricted print-background-white"
			:class="{ '--filled': storyPoints }"
		>
			<TextXs className="tasks-field-story-points-text print-background-white print-font-color-base-1">
				{{ storyPoints || '-' }}
			</TextXs>
		</div>
		<div v-else-if="scrumInfoState === 'loaded' && canUpdateScrumFields" class="tasks-field-story-points" :class="{ '--filled': storyPoints }">
			<input
				v-if="isFocused"
				class="tasks-field-story-points-input"
				:value="storyPoints"
				:aria-label="loc('TASKS_V2_GROUP_STORY_POINTS_ARIA_LABEL')"
				ref="input"
				@blur="handleBlur"
			/>
			<TextXs
				v-else
				tag="button"
				type="button"
				className="tasks-field-story-points-text print-background-white print-font-color-base-1"
				:aria-label="loc('TASKS_V2_GROUP_STORY_POINTS_ARIA_LABEL')"
				@click="handleClick"
			>
				{{ storyPoints || '-' }}
			</TextXs>
		</div>
		<div v-else-if="scrumInfoState === 'loaded'" class="tasks-field-story-points" :class="{ '--filled': storyPoints }">
			<TextXs className="tasks-field-story-points-text print-font-color-base-1">{{ storyPoints || '-' }}</TextXs>
		</div>
		<div v-else-if="scrumInfoState === 'loading'" class="tasks-field-story-points-loader">
			<BLine :width="30" :height="10"/>
		</div>
	`
	};

	// @vue/component
	const GroupChip = {
		components: {
			Chip: ui_system_chip_vue.Chip,
			Hint: tasks_v2_component_elements_hint.Hint,
			GroupPopup
		},
		inject: {
			settings: {},
			analytics: {},
			cardType: {},
			task: {},
			taskId: {},
			embedded: {
				default: false
			}
		},
		props: {
			isAutonomous: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				groupMeta
			};
		},
		data() {
			return {
				doShowHint: false,
				isDialogShown: false
			};
		},
		computed: {
			group() {
				return this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.task.groupId);
			},
			design() {
				return {
					[!this.isAutonomous && !this.isSelected]: ui_system_chip_vue.ChipDesign.ShadowNoAccent,
					[!this.isAutonomous && this.isSelected]: ui_system_chip_vue.ChipDesign.ShadowAccent,
					[this.isAutonomous && !this.isSelected]: ui_system_chip_vue.ChipDesign.OutlineNoAccent,
					[this.isAutonomous && this.isSelected]: ui_system_chip_vue.ChipDesign.OutlineAccent
				}.true;
			},
			isSelected() {
				if (this.isAutonomous) {
					return this.task.groupId > 0;
				}
				return this.task.filledFields[groupMeta.id];
			},
			isFilled() {
				return Boolean(this.isAutonomous && this.group);
			},
			isFlowFilled() {
				return this.task.flowId > 0;
			},
			text() {
				if (this.isFilled) {
					return this.group?.name ?? this.loc('TASKS_V2_GROUP_HIDDEN');
				}
				return this.loc('TASKS_V2_GROUP_TITLE_CHIP');
			},
			icon() {
				if (this.isFilled) {
					return null;
				}
				return ui_iconSet_api_vue.Outline.FOLDER;
			},
			image() {
				if (!this.isFilled) {
					return null;
				}
				if (!this.group?.image) {
					return null;
				}
				return {
					src: encodeURI(this.group.image),
					alt: this.group?.name
				};
			},
			canChange() {
				return (this.task.flowId ?? 0) <= 0;
			},
			isLocked() {
				return !this.settings.restrictions.project.available;
			},
			opensDialog() {
				return (this.isAutonomous || !this.isSelected) && !this.isLocked && !this.isFlowFilled;
			},
			ariaLabel() {
				if (!this.isFilled) {
					return this.text;
				}
				return this.loc('TASKS_V2_GROUP_VALUE_ARIA_LABEL', {
					'#TITLE#': groupMeta.getTitle(this.task.groupId),
					'#VALUE#': this.text
				});
			}
		},
		watch: {
			isDialogShown() {
				this.syncAria();
			},
			opensDialog() {
				this.syncAria();
			},
			text() {
				this.syncAria();
			}
		},
		async created() {
			if (this.task.groupId && !this.group && !this.task.flowId) {
				const group = await tasks_v2_provider_service_groupService.groupService.getGroup(this.task.groupId);
				if (!group) {
					tasks_v2_provider_service_taskService.taskService.updateStoreTask(this.taskId, {
						groupId: 0,
						stageId: 0
					});
				}
			}
		},
		mounted() {
			this.syncAria();
		},
		methods: {
			handleClick() {
				if (!this.isAutonomous && this.isSelected) {
					this.highlightField();
					return;
				}
				if (this.isLocked) {
					void tasks_v2_lib_showLimit.showLimit({
						featureId: this.settings.restrictions.project.featureId
					});
					return;
				}
				if (this.isFlowFilled) {
					this.doShowHint = true;
					return;
				}
				this.isDialogShown = true;
				const targetNode = this.getChipElement();
				if (!targetNode) {
					return;
				}
				groupDialog.show({
					targetNode,
					taskId: this.taskId,
					onClose: this.handleDialogClose
				});
			},
			handleDialogClose(groupId) {
				this.isDialogShown = false;
				this.$refs.chip?.$el?.focus();
				if (groupId === undefined) {
					return;
				}
				if (!this.isAutonomous && this.isSelected) {
					this.highlightField();
				}
				if (groupId) {
					tasks_v2_lib_analytics.analytics.sendAddProject(this.analytics, {
						cardType: this.cardType,
						taskId: main_core.Type.isNumber(this.taskId) ? this.taskId : 0,
						viewersCount: this.task.auditorsIds.length,
						coexecutorsCount: this.task.accomplicesIds.length
					});
				}
			},
			async openGroup() {
				if (this.embedded) {
					void groupDialog.openProject(this.group);
				} else {
					void groupDialog.openGroup(this.isAutonomous, this.group, this.taskId);
				}
			},
			highlightField() {
				void tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(this.$root.$el).highlight(groupMeta.id);
			},
			handleClear() {
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					groupId: 0,
					stageId: 0
				});
			},
			handleKeydown(event) {
				if (event.key !== ' ') {
					return;
				}
				event.preventDefault();
				this.handleClick();
			},
			syncAria() {
				const el = this.getChipElement();
				if (!el) {
					return;
				}
				main_core.Dom.attr(el, 'role', 'button');
				main_core.Dom.attr(el, 'aria-haspopup', this.opensDialog ? 'dialog' : null);
				main_core.Dom.attr(el, 'aria-expanded', this.opensDialog ? String(this.isDialogShown) : null);
				main_core.Dom.attr(el, 'aria-label', this.ariaLabel);
			},
			getChipElement() {
				return this.$refs.chip?.$el ?? null;
			}
		},
		template: `
		<Chip
			:design
			:icon
			:image
			:text
			:withClear="isFilled && !isFlowFilled"
			:lock="isLocked"
			:trimmable="isFilled"
			:data-task-id="taskId"
			:data-task-chip-id="groupMeta.id"
			:data-task-chip-value="task.groupId"
			ref="chip"
			@click="handleClick"
			@clear="handleClear"
			@keydown="handleKeydown"
		/>
		<Hint
			v-if="doShowHint && getChipElement()"
			:bindElement="getChipElement()"
			@close="doShowHint = false"
		>
			{{ loc('TASKS_V2_GROUP_CANT_CHANGE_FLOW') }}
		</Hint>
		<GroupPopup
			v-if="isAutonomous"
			:getBindElement="getChipElement"
			@openGroup="openGroup"
		/>
	`
	};

	exports.Epic = Epic;
	exports.Group = Group;
	exports.GroupChip = GroupChip;
	exports.Stage = Stage;
	exports.StoryPoints = StoryPoints;
	exports.groupMeta = groupMeta;

})(this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {}, BX.UI.IconSet, window, BX.Tasks.V2.Const, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX, BX.Tasks.V2, BX.UI.Accessibility, BX.Vue3.Components, BX.UI.Vue3.Components, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Event, BX.UI.NotificationManager, BX.Messenger.v2.Lib, BX.Tasks.V2.Lib, BX.UI.Dialogs, BX.UI.System.Menu, BX.UI.System.Skeleton.Vue, BX.UI.IconSet, window, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.UI.System.Typography.Vue, BX.UI.EntitySelector, BX.UI.System.Chip.Vue, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=group.bundle.js.map
