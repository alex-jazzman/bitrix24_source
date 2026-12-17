/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, ui_vue3_vuex, tasks_v2_const) {
	'use strict';

	/* eslint-disable no-param-reassign */
	const aliasFields = {
		[tasks_v2_const.TaskField.DatePlan]: new Set(['startPlanTs', 'endPlanTs', 'matchesSubTasksTime', 'startDatePlanAfter', 'endDatePlanAfter']),
		[tasks_v2_const.TaskField.SubTasks]: new Set(['containsSubTasks']),
		[tasks_v2_const.TaskField.RelatedTasks]: new Set(['containsRelatedTasks']),
		[tasks_v2_const.TaskField.Gantt]: new Set(['containsGanttLinks']),
		[tasks_v2_const.TaskField.Placements]: new Set(['containsPlacements']),
		[tasks_v2_const.TaskField.Results]: new Set(['containsResults']),
		[tasks_v2_const.TaskField.Reminders]: new Set(['numberOfReminders']),
		[tasks_v2_const.TaskField.Replication]: new Set(['replicateParams'])
	};
	function getAliasField(fieldName) {
		return Object.entries(aliasFields).find(([, alias]) => alias.has(fieldName))?.[0];
	}
	function setFieldsFilled(state, id) {
		const task = state.collection[id];
		const canEdit = task?.rights?.edit;
		task.filledFields ??= {};
		Object.entries(task).forEach(([fieldName, value]) => {
			const isFilled = Boolean(value) && (!Array.isArray(value) || value.length > 0);
			if (isFilled) {
				task.filledFields[getAliasField(fieldName) ?? fieldName] = true;
			}
			if (!isFilled && !canEdit) {
				task.filledFields[fieldName] = false;
			}
		});
	}
	class Tasks extends ui_vue3_vuex.BuilderEntityModel {
		static createWithVariables(params) {
			return Tasks.create().setVariables({
				currentUserId: params.currentUser.id,
				stateFlags: params.stateFlags,
				deadlineUserOption: params.deadlineUserOption
			});
		}
		getName() {
			return tasks_v2_const.Model.Tasks;
		}
		getState() {
			return {
				titles: {},
				partiallyLoadedIds: new Set()
			};
		}
		getElementState() {
			const stateFlags = this.getVariable('stateFlags', {
				needsControl: false,
				matchesWorkTime: false,
				allowsTimeTracking: false,
				defaultRequireResult: false
			});
			const deadlineUserOption = this.getVariable('deadlineUserOption', {
				canChangeDeadline: false,
				maxDeadlineChangeDate: null,
				maxDeadlineChanges: null,
				requireDeadlineChangeReason: false
			});
			return {
				id: 0,
				groupId: 0,
				title: '',
				isImportant: false,
				description: '',
				descriptionChecksum: '',
				forceUpdateDescription: false,
				creator: {
					id: this.getVariable('currentUserId', 0),
					isDeleted: false
				},
				createdTs: Date.now(),
				changedTs: Date.now(),
				activityTs: Date.now(),
				responsibleIds: [],
				isForNewUser: false,
				deadlineTs: 0,
				deadlineAfter: null,
				deadlineManuallySet: false,
				startPlanTs: null,
				endPlanTs: null,
				fileIds: [],
				checklist: [],
				containsChecklist: false,
				checkListItemId: 0,
				storyPoints: '',
				epicId: 0,
				canCreateEpic: false,
				placement: 'none',
				hasActiveSprint: false,
				canUpdateScrumFields: false,
				accomplicesIds: [],
				auditorsIds: [],
				tags: [],
				status: 'pending',
				statusChangedTs: Date.now(),
				needsControl: stateFlags.needsControl,
				matchesWorkTime: stateFlags.matchesWorkTime,
				allowsTimeTracking: stateFlags.allowsTimeTracking,
				filledFields: {},
				parentId: 0,
				subTaskIds: [],
				subTaskStatuses: {},
				containsSubTasks: false,
				relatedTaskIds: [],
				relatedTaskStatuses: {},
				containsRelatedTasks: false,
				ganttTaskIds: [],
				ganttTaskStatuses: {},
				containsGanttLinks: false,
				placementIds: null,
				containsPlacements: false,
				results: [],
				resultsMessageMap: {},
				containsResults: false,
				allowsChangeDeadline: deadlineUserOption.canChangeDeadline,
				requireDeadlineChangeReason: deadlineUserOption.requireDeadlineChangeReason,
				maxDeadlineChangeDate: deadlineUserOption.maxDeadlineChangeDate,
				maxDeadlineChanges: deadlineUserOption.maxDeadlineChanges,
				deadlineChangeCount: null,
				deadlineChangeReason: '',
				allowsChangeDatePlan: false,
				numberOfReminders: 0,
				rights: {
					edit: true,
					deadline: true,
					datePlan: true,
					delegate: true,
					addAuditors: true,
					changeAccomplices: true,
					checklistAdd: true,
					createGanttDependence: true,
					resultRead: true,
					reminder: true,
					elapsedTime: true
				},
				isFavorite: false,
				isMuted: false,
				requireResult: stateFlags.defaultRequireResult,
				checklistAutonumbering: false,
				userFields: [],
				permissions: null,
				replicateTemplateDeleted: false
			};
		}
		getGetters() {
			return {
				/** @function tasks/getTitle */
				getTitle: state => id => state.titles[id],
				/** @function tasks/isPartiallyLoaded */
				isPartiallyLoaded: state => id => {
					return state.partiallyLoadedIds.has(id);
				}
			};
		}
		getActions() {
			return {
				/** @function tasks/setTitles */
				setTitles: (store, titles) => {
					titles.forEach(({
						id,
						title
					}) => store.commit('setTitle', {
						id,
						title
					}));
				},
				/** @function tasks/setFieldFilled */
				setFieldFilled: (store, fieldFilledPayload) => {
					store.commit('setFieldFilled', fieldFilledPayload);
				},
				/** @function tasks/clearFieldsFilled */
				clearFieldsFilled: (store, id) => {
					store.commit('clearFieldsFilled', id);
				},
				/** @function tasks/addPartiallyLoaded */
				addPartiallyLoaded: (store, id) => {
					store.commit('addPartiallyLoaded', id);
				},
				/** @function tasks/removePartiallyLoaded */
				removePartiallyLoaded: (store, id) => {
					store.commit('removePartiallyLoaded', id);
				}
			};
		}
		getMutations() {
			return {
				upsert: (state, task) => {
					ui_vue3_vuex.BuilderEntityModel.defaultModel.getMutations(this).upsert(state, task);
					setFieldsFilled(state, task.id);
				},
				update: (state, {
					id,
					fields
				}) => {
					ui_vue3_vuex.BuilderEntityModel.defaultModel.getMutations(this).update(state, {
						id,
						fields
					});
					setFieldsFilled(state, fields.id ?? id);
				},
				setTitle: (state, {
					id,
					title
				}) => {
					state.titles[id] = title;
				},
				setFieldFilled: (state, {
					id,
					fieldName,
					isFilled
				}) => {
					(state.collection[id].filledFields ??= {})[fieldName] = isFilled ?? true;
				},
				clearFieldsFilled: (state, id) => {
					if (!state.collection[id]) {
						return;
					}
					state.collection[id].filledFields = {};
					setFieldsFilled(state, id);
				},
				addPartiallyLoaded: (state, id) => {
					state.partiallyLoadedIds.add(id);
				},
				removePartiallyLoaded: (state, id) => {
					state.partiallyLoadedIds.delete(id);
				}
			};
		}
	}

	exports.Tasks = Tasks;

})(this.BX.Tasks.V2.Model = this.BX.Tasks.V2.Model || {}, BX.Vue3.Vuex, BX.Tasks.V2.Const);
//# sourceMappingURL=tasks.bundle.js.map
