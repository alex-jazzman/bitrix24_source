/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, ui_vue3_vuex, tasks_v2_const, tasks_v2_lib_calendar, tasks_v2_lib_timezone) {
	'use strict';

	/* eslint-disable no-param-reassign */
	class Interface extends ui_vue3_vuex.BuilderModel {
		static createWithVariables(params) {
			updateSkeleton(params.userOptions.fullCard?.cardWidth);
			return Interface.create().setVariables({
				currentUserId: params.currentUser.id,
				stateFlags: params.stateFlags,
				templateStateFlags: params.templateStateFlags,
				deadlineUserOption: params.deadlineUserOption,
				taskUserFieldScheme: params.taskUserFieldScheme,
				templateUserFieldScheme: params.templateUserFieldScheme,
				fullCardWidth: params.userOptions.fullCard?.cardWidth,
				taskListOptions: params.userOptions.fullCard?.taskListOptions ? JSON.parse(params.userOptions.fullCard.taskListOptions) : undefined,
				filesViewMode: params.userOptions.filesViewMode || 'tile',
				hideCompleted: {
					task: params.userOptions.hideCompleted?.task ?? false,
					template: params.userOptions.hideCompleted?.template ?? false
				}
			});
		}
		getName() {
			return tasks_v2_const.Model.Interface;
		}
		getState() {
			return {
				currentUserId: this.getVariable('currentUserId', 0),
				titleFieldOffsetHeight: null,
				stateFlags: this.getVariable('stateFlags', {
					needsControl: false,
					matchesWorkTime: false,
					defaultRequireResult: false,
					allowsTimeTracking: false
				}),
				templateStateFlags: this.getVariable('templateStateFlags', {
					needsControl: false,
					matchesWorkTime: false,
					defaultRequireResult: false,
					allowsTimeTracking: false
				}),
				deadlineUserOption: this.getVariable('deadlineUserOption', {
					defaultDeadlineInSeconds: 0,
					defaultDeadlineDate: ''
				}),
				fullCardWidth: this.getVariable('fullCardWidth', null),
				deletingCheckListIds: {},
				disableCheckListAnimations: false,
				checkListCompletionCallbacks: [],
				draggedCheckListId: null,
				checkListCopyDrafts: {},
				taskUserFieldScheme: this.getVariable('taskUserFieldScheme', []),
				templateUserFieldScheme: this.getVariable('templateUserFieldScheme', []),
				taskWithActiveTimer: null,
				taskListOptions: this.getVariable('taskListOptions', {
					showCompletedSubTasks: true,
					showCompletedRelatedTasks: true,
					showCompletedGantt: true,
					showSubTasks: true,
					showSubTemplates: true
				}),
				filesViewMode: this.getVariable('filesViewMode', 'tile'),
				hideCompleted: this.getVariable('hideCompleted', {
					task: false,
					template: false
				})
			};
		}
		getGetters() {
			return {
				/** @function interface/currentUserId */
				currentUserId: state => state.currentUserId,
				/** @function interface/fullCardWidth */
				fullCardWidth: state => state.fullCardWidth,
				/** @function interface/titleFieldOffsetHeight */
				titleFieldOffsetHeight: state => state.titleFieldOffsetHeight,
				/** @function interface/stateFlags */
				stateFlags: state => state.stateFlags,
				/** @function interface/templateStateFlags */
				templateStateFlags: state => state.templateStateFlags,
				/** @function interface/deadlineUserOption */
				deadlineUserOption: state => state.deadlineUserOption,
				/** @function interface/defaultDeadlineTs */
				defaultDeadlineTs: state => {
					if (state.deadlineUserOption?.defaultDeadlineInSeconds === 0) {
						return null;
					}
					if (state.deadlineUserOption && state.deadlineUserOption.isExactDeadlineTime) {
						const currentTs = Date.now();
						const durationTs = state.deadlineUserOption.defaultDeadlineInSeconds * 1000;
						const deadlineTs = state.stateFlags.matchesWorkTime ? tasks_v2_lib_calendar.calendar.calculateEndTs(tasks_v2_lib_calendar.calendar.clampWorkDateTime(currentTs), null, durationTs) : currentTs + durationTs;
						const fiveMinutes = 5 * 60 * 1000;
						return Math.ceil(deadlineTs / fiveMinutes) * fiveMinutes;
					}
					if (state.deadlineUserOption && state.deadlineUserOption.defaultDeadlineDate) {
						const deadlineTs = new Date(state.deadlineUserOption.defaultDeadlineDate).getTime();
						return deadlineTs - tasks_v2_lib_timezone.timezone.getOffset(deadlineTs);
					}
					return null;
				},
				/** @function interface/deletingCheckListIds */
				deletingCheckListIds: state => state.deletingCheckListIds,
				/** @function interface/disableCheckListAnimations */
				disableCheckListAnimations: state => state.disableCheckListAnimations,
				/** @function interface/draggedCheckListId */
				draggedCheckListId: state => state.draggedCheckListId,
				checkListCopyDrafts: state => state.checkListCopyDrafts,
				/** @function interface/taskUserFieldScheme */
				taskUserFieldScheme: state => state.taskUserFieldScheme,
				/** @function interface/templateUserFieldScheme */
				templateUserFieldScheme: state => state.templateUserFieldScheme,
				/** @function interface/taskWithActiveTimer */
				taskWithActiveTimer: state => state.taskWithActiveTimer,
				/** @function interface/taskListOptions */
				taskListOptions: state => state.taskListOptions,
				/** @function interface/filesViewMode */
				filesViewMode: state => state.filesViewMode,
				/** @function interface/hideCompleted */
				hideCompleted: state => state.hideCompleted
			};
		}
		getActions() {
			return {
				/** @function interface/updateFullCardWidth */
				updateFullCardWidth: (store, fullCardWidth) => {
					store.commit('setFullCardWidth', fullCardWidth);
					updateSkeleton(fullCardWidth);
				},
				/** @function interface/updateTitleFieldOffsetHeight */
				updateTitleFieldOffsetHeight: (store, titleFieldOffsetHeight) => {
					store.commit('setTitleFieldOffsetHeight', titleFieldOffsetHeight);
				},
				/** @function interface/updateStateFlags */
				updateStateFlags: (store, stateFlags) => {
					store.commit('setStateFlags', stateFlags);
				},
				/** @function interface/updateTemplateStateFlags */
				updateTemplateStateFlags: (store, stateFlags) => {
					store.commit('setTemplateStateFlags', stateFlags);
				},
				/** @function interface/updateDeadlineUserOption */
				updateDeadlineUserOption: (store, deadlineUserOption) => {
					store.commit('setDeadlineUserOption', deadlineUserOption);
				},
				/** @function interface/addCheckListItemToDeleting */
				addCheckListItemToDeleting: (store, itemId) => {
					store.commit('addCheckListItemToDeleting', itemId);
				},
				/** @function interface/removeCheckListItemFromDeleting */
				removeCheckListItemFromDeleting: (store, itemId) => {
					store.commit('removeCheckListItemFromDeleting', itemId);
				},
				/** @function interface/addCheckListCompletionCallback */
				addCheckListCompletionCallback: (store, {
					id,
					callback
				}) => {
					store.commit('addCheckListCompletionCallback', {
						id,
						callback
					});
				},
				/** @function interface/executeCheckListCompletionCallbacks */
				executeCheckListCompletionCallbacks: store => {
					store.commit('executeCheckListCompletionCallbacks');
				},
				/** @function interface/setDisableCheckListAnimations */
				setDisableCheckListAnimations: (store, disableCheckListAnimations) => {
					store.commit('setDisableCheckListAnimations', disableCheckListAnimations);
				},
				/** @function interface/setDraggedCheckListId */
				setDraggedCheckListId: (store, id) => {
					store.commit('setDraggedCheckListId', id);
				},
				setCheckListCopyDraft: (store, {
					taskId,
					draft
				}) => {
					store.commit('setCheckListCopyDraft', {
						taskId,
						draft
					});
				},
				removeCheckListCopyDraft: (store, taskId) => {
					store.commit('removeCheckListCopyDraft', taskId);
				},
				moveCheckListCopyDraft: (store, {
					fromTaskId,
					toTaskId
				}) => {
					store.commit('moveCheckListCopyDraft', {
						fromTaskId,
						toTaskId
					});
				},
				/** @function interface/updateTaskUserFieldScheme */
				updateTaskUserFieldScheme: (store, taskUserFieldScheme) => {
					store.commit('setTaskUserFieldScheme', taskUserFieldScheme);
				},
				/** @function interface/updateTemplateUserFieldScheme */
				updateTemplateUserFieldScheme: (store, templateUserFieldScheme) => {
					store.commit('setTemplateUserFieldScheme', templateUserFieldScheme);
				},
				/** @function interface/setTaskWithActiveTimer */
				setTaskWithActiveTimer: (store, task) => {
					store.commit('setTaskWithActiveTimer', task);
				},
				/** @function interface/updateTaskListOptions */
				updateTaskListOptions: (store, taskListOptions) => {
					store.commit('setTaskListOptions', taskListOptions);
				},
				/** @function interface/updateFilesViewMode */
				updateFilesViewMode: (store, filesViewMode) => {
					store.commit('setFilesViewMode', filesViewMode);
				},
				/** @function interface/setHideCompleted */
				setHideCompleted: (store, {
					entityType,
					hide
				}) => {
					store.commit('setHideCompleted', {
						entityType,
						hide
					});
				}
			};
		}
		getMutations() {
			return {
				setFullCardWidth: (state, fullCardWidth) => {
					state.fullCardWidth = fullCardWidth;
				},
				setTitleFieldOffsetHeight: (state, titleFieldOffsetHeight) => {
					state.titleFieldOffsetHeight = titleFieldOffsetHeight;
				},
				setStateFlags: (state, stateFlags) => {
					state.stateFlags = {
						...state.stateFlags,
						...stateFlags
					};
				},
				setTemplateStateFlags: (state, stateFlags) => {
					state.templateStateFlags = {
						...state.templateStateFlags,
						...stateFlags
					};
				},
				setDeadlineUserOption: (state, deadlineUserOption) => {
					const normalizedDeadlineUserOption = deadlineUserOption.defaultDeadlineInSeconds === 0 ? {
						...deadlineUserOption,
						defaultDeadlineDate: ''
					} : deadlineUserOption;
					state.deadlineUserOption = {
						...state.deadlineUserOption,
						...normalizedDeadlineUserOption
					};
				},
				addCheckListItemToDeleting: (state, itemId) => {
					state.deletingCheckListIds[itemId] = itemId;
				},
				removeCheckListItemFromDeleting: (state, itemId) => {
					delete state.deletingCheckListIds[itemId];
				},
				addCheckListCompletionCallback: (state, {
					id,
					callback
				}) => {
					state.checkListCompletionCallbacks = [...state.checkListCompletionCallbacks.filter(entry => String(entry.id) !== String(id)), {
						id,
						callback
					}];
				},
				executeCheckListCompletionCallbacks: state => {
					state.checkListCompletionCallbacks.forEach(({
						callback
					}) => callback());
					state.checkListCompletionCallbacks = [];
				},
				setDisableCheckListAnimations: (state, disableCheckListAnimations) => {
					state.disableCheckListAnimations = disableCheckListAnimations === true;
				},
				setDraggedCheckListId: (state, id) => {
					state.draggedCheckListId = id;
				},
				setCheckListCopyDraft: (state, {
					taskId,
					draft
				}) => {
					state.checkListCopyDrafts[taskId] = draft;
				},
				removeCheckListCopyDraft: (state, taskId) => {
					delete state.checkListCopyDrafts[taskId];
				},
				moveCheckListCopyDraft: (state, {
					fromTaskId,
					toTaskId
				}) => {
					const draft = state.checkListCopyDrafts[fromTaskId];
					if (!draft) {
						return;
					}
					delete state.checkListCopyDrafts[fromTaskId];
					state.checkListCopyDrafts[toTaskId] = draft;
				},
				setTaskUserFieldScheme: (state, taskUserFieldScheme) => {
					state.taskUserFieldScheme = taskUserFieldScheme;
				},
				setTemplateUserFieldScheme: (state, templateUserFieldScheme) => {
					state.templateUserFieldScheme = templateUserFieldScheme;
				},
				setTaskWithActiveTimer: (state, task) => {
					state.taskWithActiveTimer = task;
				},
				setTaskListOptions: (state, taskListOptions) => {
					state.taskListOptions = taskListOptions;
				},
				setFilesViewMode: (state, filesViewMode) => {
					state.filesViewMode = filesViewMode;
				},
				setHideCompleted: (state, {
					entityType,
					hide
				}) => {
					state.hideCompleted = {
						...state.hideCompleted,
						[entityType]: hide
					};
				}
			};
		}
	}
	const updateSkeleton = width => {
		const widthStyle = width ? `width: ${width}px; ` : '';
		const style = `style="${widthStyle}min-width: 0; max-width: 100%;"`;
		main_core.localStorage.set('tasks-skeleton-width', style, 315_360_000);
	};

	exports.Interface = Interface;

})(this.BX.Tasks.V2.Model = this.BX.Tasks.V2.Model || {}, BX, BX.Vue3.Vuex, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=interface.bundle.js.map
