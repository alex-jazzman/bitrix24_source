/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, main_core, tasks_v2_const, tasks_v2_lib_apiClient, tasks_v2_lib_idUtils, tasks_v2_provider_service_taskService, tasks_v2_provider_service_templateService, tasks_v2_core) {
	'use strict';

	const limit$2 = tasks_v2_const.Limit.RelationList;
	const UserOptions = main_core.Reflection.namespace('BX.userOptions');
	class RelationService {
		#meta;
		#updatePromises = [];
		static #readRevision = 0;
		static #listReadRevisions = new Map();
		static #observedSubTaskIds = new Map();
		constructor(meta) {
			this.#meta = meta;
		}
		beginListRead(taskId, family = this.#meta.idsField) {
			const readId = ++RelationService.#readRevision;
			RelationService.#listReadRevisions.set(`${taskId}:${family}`, readId);
			this.#observeSubTaskIds(taskId, readId, {
				family
			});
			return {
				ownerId: taskId,
				family,
				readId,
				startedAt: tasks_v2_provider_service_taskService.taskService.getAccessRevision(),
				applied: false,
				invalidated: false
			};
		}
		invalidateList(taskId) {
			const readId = ++RelationService.#readRevision;
			RelationService.#listReadRevisions.set(`${taskId}:${this.#meta.idsField}`, readId);
			this.#observeSubTaskIds(taskId, readId, {
				family: this.#meta.idsField
			});
		}
		isListReadCurrent(read, tasks = [], ids = []) {
			const taskIds = [read.ownerId, ...ids];
			for (const task of tasks) {
				taskIds.push(task.id, ...(task.subTaskIds ?? []), ...(task.relatedTaskIds ?? []), ...Object.keys(task.ganttLinks ?? {}).map(Number));
			}
			const isCurrent = !read.invalidated && RelationService.#listReadRevisions.get(`${read.ownerId}:${read.family}`) === read.readId && tasks_v2_provider_service_taskService.taskService.hasStoreTask(read.ownerId, true) && taskIds.every(id => tasks_v2_provider_service_taskService.taskService.canApplyTaskRead(id, read.startedAt));
			if (!isCurrent) {
				Object.assign(read, {
					invalidated: true,
					applied: false
				});
			}
			return isCurrent;
		}
		endListRead(read) {
			Object.assign(read, {
				applied: this.isListReadCurrent(read)
			});
		}
		async refresh(taskId) {
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId) || tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return false;
			}
			const read = this.beginListRead(taskId);
			try {
				await this.list(taskId, true, {
					source: 'task',
					read
				});
				return this.isListReadCurrent(read) && read.applied;
			} catch {
				return false;
			}
		}
		async list(taskId, withIds = false, options = {}) {
			const read = options.read ?? this.beginListRead(taskId);
			if (read.ownerId !== taskId || read.family !== this.#meta.idsField) {
				return [];
			}
			const hasUpdatePromises = this.#updatePromises.length > 0;
			await Promise.all(this.#updatePromises);
			if (!this.isListReadCurrent(read)) {
				return [];
			}
			const {
				tasks,
				ids,
				statuses
			} = await this.requestTasks(taskId, withIds, options);
			const responseIds = [...(ids ?? []), ...Object.keys(statuses ?? {}).map(Number)];
			if (!this.isListReadCurrent(read, tasks, responseIds)) {
				return [];
			}
			if (withIds) {
				const {
					ids: relationIds,
					statuses: relationStatuses
				} = this.#getRelationListData(taskId, ids, statuses, read);
				if ((options.source === 'task' || !hasUpdatePromises) && relationIds.length === 0) {
					void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/setFieldFilled`, {
						id: taskId,
						fieldName: this.#meta.id,
						isFilled: false
					});
				}
				if (!this.isListReadCurrent(read, tasks, responseIds)) {
					return [];
				}
				this.#updateStoreRelationTasks(taskId, relationIds, false, relationStatuses);
				this.#observeSubTaskIds(taskId, read.readId, {
					family: this.#meta.idsField,
					ids: relationIds
				});
			}
			if (!this.#extractTasks(taskId, tasks, read, options.source === 'task')) {
				return [];
			}
			this.endListRead(read);
			return tasks;
		}
		#getRelationListData(taskId, ids, statuses, read) {
			const observed = RelationService.#observedSubTaskIds.get(taskId);
			if (this.#meta.idsField !== 'subTaskIds' || !observed || observed.readId <= read.readId) {
				return {
					ids,
					statuses
				};
			}
			const owner = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const relationIds = observed.ids;
			const relationStatuses = statuses ? Object.fromEntries(relationIds.map(id => [id, statuses[id] ?? owner.subTaskStatuses?.[id]]).filter(([, status]) => !main_core.Type.isUndefined(status))) : statuses;
			return {
				ids: relationIds,
				statuses: relationStatuses
			};
		}
		async listByIds(taskId, taskIds) {
			const read = this.beginListRead(taskId);
			const tasks = await this.requestTasksByIds(taskId, taskIds);
			if (!this.isListReadCurrent(read, tasks, taskIds)) {
				return [];
			}
			const newTaskIds = tasks.map(({
				id
			}) => id);
			this.#updateStoreRelationTasks(taskId, newTaskIds, true);
			if (!this.#extractTasks(taskId, tasks, read)) {
				return [];
			}
			this.endListRead(read);
			return tasks;
		}
		#extractTasks(taskId, tasks, read, skipLoadedTasks = false) {
			for (const taskDto of tasks) {
				if (!this.isListReadCurrent(read, [taskDto])) {
					return false;
				}

				// A restoration read restores relations only: a loaded task may already hold newer confirmed fields.
				if (skipLoadedTasks && tasks_v2_provider_service_taskService.taskService.hasStoreTask(taskDto.id, false)) {
					this.#restoreRelationRight(taskDto);
					continue;
				}
				if (!tasks_v2_provider_service_taskService.taskService.hasStoreTask(taskDto.id, false)) {
					void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/addPartiallyLoaded`, taskDto.id);
				}
				if (!this.isListReadCurrent(read, [taskDto])) {
					return false;
				}
				if (Array.isArray(taskDto.subTaskIds)) {
					this.#observeSubTaskIds(taskDto.id, read.readId, {
						ids: taskDto.subTaskIds
					});
				}
				tasks_v2_provider_service_taskService.taskService.extractTask({
					...taskDto,
					[this.#meta.relationToField]: taskId
				});
			}
			return true;
		}
		#restoreRelationRight(taskDto) {
			const uniqueRight = this.#meta.uniqueRight;
			if (!taskDto.rights || !(uniqueRight in taskDto.rights)) {
				return;
			}
			const rights = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskDto.id)?.rights ?? {};
			tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskDto.id, {
				rights: {
					...rights,
					[uniqueRight]: taskDto.rights[uniqueRight]
				}
			});
		}
		#observeSubTaskIds(taskId, readId, options = {}) {
			if ((options.family ?? 'subTaskIds') !== 'subTaskIds') {
				return;
			}
			const key = `${taskId}:subTaskIds:ids`;
			const currentReadId = RelationService.#listReadRevisions.get(key) ?? 0;
			RelationService.#listReadRevisions.set(key, Math.max(currentReadId, readId));
			if (options.ids) {
				const observed = RelationService.#observedSubTaskIds.get(taskId);
				if (!observed || observed.readId <= readId) {
					RelationService.#observedSubTaskIds.set(taskId, {
						readId,
						ids: [...options.ids]
					});
				}
			}
		}
		async getSubTaskIds(taskId, taskIds) {
			const read = this.beginListRead(taskId, 'subTaskIds:prefetch');
			const childReads = new Map(taskIds.map(id => [id, this.beginListRead(id, 'subTaskIds:ids')]));
			const tasks = await this.requestSubTaskIds(taskId, taskIds);
			if (!this.isListReadCurrent(read, tasks, taskIds)) {
				return;
			}
			for (const {
				id,
				subTaskIds
			} of tasks) {
				const childRead = childReads.get(id);
				if (!this.isListReadCurrent(read, tasks, taskIds)) {
					return;
				}
				if (!childRead || !this.isListReadCurrent(childRead, [], subTaskIds)) {
					continue;
				}
				this.#observeSubTaskIds(id, childRead.readId, {
					ids: subTaskIds
				});
				tasks_v2_provider_service_taskService.taskService.updateStoreTask(id, {
					subTaskIds
				});
				this.endListRead(childRead);
			}
			this.endListRead(read);
		}
		async setParent(taskId, parentId) {
			return {
				error: await this.add(parentId, [taskId], false, tasks_v2_const.RelationKind.Parent)
			};
		}
		async add(taskId, taskIds, noOverride = false, relationKind = tasks_v2_const.RelationKind.Subtask) {
			const parentIds = Object.fromEntries(taskIds.map(id => {
				return [id, tasks_v2_provider_service_taskService.taskService.getStoreTask(id)?.[this.#meta.relationToField] ?? 0];
			}));
			this.addStore(taskId, taskIds);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId) || taskIds.length === 0) {
				return null;
			}
			const error = await this.requestAdd(taskId, taskIds, noOverride, relationKind);
			if (error) {
				const result = error.data ?? Object.fromEntries(taskIds.map(id => [id, false]));
				const failedIds = Object.entries(result).filter(([, success]) => !success).map(([id]) => Number(id));
				this.deleteStore(taskId, failedIds);
				failedIds.forEach(id => this.addStore(parentIds[id], [id]));
				console.error(`${this.#meta.controller}.add error`, error);
				const errors = error.errors ?? [];
				const accessErrors = errors.filter(({
					code
				}) => code === 'Access denied');
				if (accessErrors.length === 1) {
					return this.#meta.addError;
				}
				if (accessErrors.length > 1) {
					return this.#meta.addErrorMany;
				}
				const overrideErrors = errors.filter(({
					code
				}) => code === 'No override parentId');
				if (overrideErrors.length === 1) {
					return this.#meta.overrideError;
				}
				if (overrideErrors.length > 1) {
					return this.#meta.overrideErrorMany;
				}
				return errors[0]?.message;
			}
			return null;
		}
		addStore(taskId, taskIds) {
			const meta = this.#meta;
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			this.#updateStoreRelationTasks(taskId, [...(task?.[meta.idsField] || []), ...taskIds]);
			taskIds.forEach(it => tasks_v2_provider_service_taskService.taskService.updateStoreTask(it, {
				[meta.relationToField]: taskId
			}));
			this.#addStatusesToStore(taskId, taskIds);
		}
		#addStatusesToStore(taskId, taskIds) {
			const meta = this.#meta;
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (meta.statusesField && task?.[meta.statusesField]) {
				const statuses = {
					...task[meta.statusesField]
				};
				taskIds.forEach(id => {
					const addedTask = tasks_v2_provider_service_taskService.taskService.getStoreTask(id);
					if (addedTask?.status) {
						statuses[id] = addedTask.status;
					}
				});
				tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
					[meta.statusesField]: statuses
				});
			}
		}
		async delete(taskId, taskIds) {
			this.deleteStore(taskId, taskIds);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId) || taskIds.length === 0) {
				return;
			}
			const error = await this.requestDelete(taskId, taskIds);
			if (error) {
				this.addStore(taskId, taskIds);
				console.error(`${this.#meta.controller}.delete error`, error);
			}
		}
		unlinkStore(taskId) {
			const relationIds = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getAll`].filter(task => task[this.#meta.relationToField] === taskId).map(({
				id
			}) => id);
			const relationToIds = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getAll`].filter(task => task[this.#meta.idsField]?.includes(taskId)).map(({
				id
			}) => id);
			this.deleteStore(taskId, relationIds);
			relationToIds.forEach(id => this.deleteStore(id, [taskId]));
		}
		deleteStore(taskId, taskIds) {
			const meta = this.#meta;
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			this.#updateStoreRelationTasks(taskId, task?.[meta.idsField].filter(it => !taskIds.includes(it)));
			taskIds.forEach(it => tasks_v2_provider_service_taskService.taskService.updateStoreTask(it, {
				[meta.relationToField]: 0
			}));
			this.#deleteStatusesFromStore(taskId, taskIds);
		}
		#deleteStatusesFromStore(taskId, taskIds) {
			const meta = this.#meta;
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (meta.statusesField && task?.[meta.statusesField]) {
				const statuses = {
					...task[meta.statusesField]
				};
				taskIds.forEach(id => delete statuses[id]);
				tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
					[meta.statusesField]: statuses
				});
			}
		}
		areIdsLoaded(taskId) {
			const meta = this.#meta;
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!task) {
				return false;
			}
			return !task[meta.containsField] || task[meta.idsField].length > 0;
		}
		hasUnloadedIds(taskId, isTemplateEntities = false) {
			const ids = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)[this.#meta.idsField];
			return this.getVisibleIds(taskId, ids, isTemplateEntities).some(id => !this.hasStoreTask(id));
		}
		hasStoreTask(id) {
			const rights = tasks_v2_provider_service_taskService.taskService.getStoreTask(id)?.rights ?? {};
			return this.#meta.uniqueRight in rights;
		}

		/** @protected */
		async requestTasks(taskId, withIds = false, options = {}) {
			if (options.source !== 'task' && !tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				const ids = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)[this.#meta.idsField];
				const taskIds = this.getVisibleIds(taskId, ids);
				const tasks = await this.requestTasksByIds(taskId, taskIds);
				return {
					tasks,
					ids
				};
			}
			const {
				tasks,
				ids,
				statuses
			} = await tasks_v2_lib_apiClient.apiClient.post(`${this.#meta.controller}.list`, {
				taskId,
				withIds,
				withCompleted: this.showCompletedTasks,
				withSubTasks: this.showSubTasks,
				navigation: {
					size: limit$2
				}
			});
			return {
				tasks,
				ids,
				statuses: options.source === 'task' ? statuses ?? {} : statuses
			};
		}
		async requestTasksByIds(taskId, taskIds) {
			const {
				tasks
			} = await tasks_v2_lib_apiClient.apiClient.post(`${this.#meta.controller}.listByIds`, {
				taskIds,
				withCompleted: this.showCompletedTasks,
				withSubTasks: this.showSubTasks
			});
			return tasks;
		}

		/** @protected */
		async requestSubTaskIds(taskId, taskIds) {
			const {
				tasks
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskRelationChildGetSubTaskIds, {
				taskIds
			});
			return tasks.map(it => ({
				id: it.id,
				subTaskIds: it?.subTaskIds ?? []
			}));
		}

		/** @protected */
		requestAdd(taskId, taskIds, noOverride = false, relationKind = tasks_v2_const.RelationKind.Subtask) {
			const tasks = taskIds.map(id => ({
				id
			}));
			const data = {
				taskId,
				tasks,
				noOverride
			};
			if (relationKind !== tasks_v2_const.RelationKind.Subtask) {
				data.relationKind = relationKind;
			}
			return this.requestUpdate(`${this.#meta.controller}.add`, data);
		}

		/** @protected */
		requestDelete(taskId, taskIds) {
			const tasks = taskIds.map(id => ({
				id
			}));
			return this.requestUpdate(`${this.#meta.controller}.delete`, {
				taskId,
				tasks
			});
		}

		/** @protected */
		async requestUpdate(endpoint, data) {
			const promise = this.#safePromise(tasks_v2_lib_apiClient.apiClient.post(endpoint, data));
			this.#updatePromises.push(promise);
			const error = await promise;
			this.#updatePromises = this.#updatePromises.filter(it => it !== promise);
			return error;
		}
		async #safePromise(promise) {
			try {
				await promise;
			} catch (error) {
				return error;
			}
			return null;
		}

		/** @protected */
		getVisibleIds(taskId, ids, isTemplateEntities = false) {
			return this.getSortedIds(taskId, ids, this.showCompletedTasks, isTemplateEntities).slice(0, limit$2);
		}
		getSortedIds(taskId, ids, showCompleted = true, isTemplateEntities = false) {
			if (isTemplateEntities) {
				return this.getSortedTemplateIds(ids);
			}
			if (showCompleted) {
				return this.getSortedTaskIds(ids);
			}
			return this.getSortedTaskIds(this.#filterCompleted(ids, taskId));
		}
		getSortedTemplateIds(ids) {
			return ids.sort((id1, id2) => this.#getTitle(id1).localeCompare(this.#getTitle(id2)));
		}
		getSortedTaskIds(ids) {
			const exists = task => task ? 1 : 0;
			const activityTs = task => task?.changedTs > 0 && task?.activityTs > 0 && task.changedTs > task.activityTs ? task.changedTs : task?.activityTs ?? 0;
			return ids.sort((id1, id2) => {
				const task1 = tasks_v2_provider_service_taskService.taskService.getStoreTask(id1);
				const task2 = tasks_v2_provider_service_taskService.taskService.getStoreTask(id2);

				// existing first
				if (exists(task1) !== exists(task2)) {
					return exists(task2) - exists(task1);
				}

				// by activity
				if (activityTs(task1) !== activityTs(task2)) {
					return activityTs(task2) > activityTs(task1) ? 1 : -1;
				}

				// by id
				return id2 > id1 ? 1 : -1;
			});
		}
		#filterCompleted(ids, taskId) {
			const meta = this.#meta;
			const parentTask = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			return ids.filter(id => {
				const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(id);
				if (task) {
					return task.status !== tasks_v2_const.TaskStatus.Completed;
				}
				const statusFromMap = parentTask?.[meta.statusesField]?.[id];
				if (statusFromMap) {
					return statusFromMap !== tasks_v2_const.TaskStatus.Completed;
				}
				return true;
			});
		}
		#getTitle(id) {
			return tasks_v2_provider_service_taskService.taskService.getStoreTask(id)?.title ?? this.$store.getters[`${tasks_v2_const.Model.Tasks}/getTitle`](id) ?? '\uFFFF';
		}
		#updateStoreRelationTasks(taskId, taskIds, withPartiallyLoaded = false, statuses = null) {
			const meta = this.#meta;
			const relationIds = [...new Set(taskIds)];
			const contains = relationIds.length > 0;
			if (tasks_v2_provider_service_taskService.taskService.hasStoreTask(taskId, withPartiallyLoaded)) {
				const fields = {
					[meta.idsField]: relationIds,
					[meta.containsField]: contains
				};
				if (!main_core.Type.isNil(statuses) && meta.statusesField) {
					fields[meta.statusesField] = statuses;
				}
				void tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, fields);
			}
		}
		saveTaskListOptions(taskListOptions) {
			void this.$store.dispatch(`${tasks_v2_const.Model.Interface}/updateTaskListOptions`, taskListOptions);
			UserOptions.save('tasks', 'fullCard', 'taskListOptions', JSON.stringify(taskListOptions));
		}
		getTaskListOptions() {
			return this.$store.getters[`${tasks_v2_const.Model.Interface}/taskListOptions`];
		}
		get showCompletedTasks() {
			return this.getTaskListOptions()[this.#meta.showCompletedField];
		}
		get showSubTasks() {
			return this.getTaskListOptions().showSubTasks;
		}
		get showSubTemplates() {
			return this.getTaskListOptions().showSubTemplates;
		}
		get $store() {
			return tasks_v2_core.Core.getStore();
		}
	}

	const limit$1 = tasks_v2_const.Limit.RelationList;
	class SubTasksService extends RelationService {
		async getParent(taskId, parentId) {
			if (tasks_v2_provider_service_taskService.taskService.hasStoreTask(parentId)) {
				return;
			}
			const parent = await this.#requestParent(parentId);
			if (!parent) {
				void tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
					parentId: 0
				});
				void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/setFieldFilled`, {
					id: taskId,
					fieldName: tasks_v2_const.TaskField.Parent,
					isFilled: false
				});
				return;
			}
			tasks_v2_provider_service_taskService.taskService.extractTask(parent);
			void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/addPartiallyLoaded`, parentId);
		}
		async setParent(taskId, parentId) {
			const currentParentId = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId).parentId;
			if (currentParentId === parentId) {
				return {};
			}
			if (parentId === 0 && tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				if (tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) && !tasks_v2_lib_idUtils.idUtils.isTemplate(currentParentId)) {
					return {
						result: await tasks_v2_provider_service_templateService.templateService.update(taskId, {
							parentId
						})
					};
				}
				await this.delete(currentParentId, [taskId]);
				return {};
			}
			if (parentId === taskId) {
				return {
					error: main_core.Loc.getMessage('TASKS_V2_RELATION_PARENT_CANNOT_BE_PARENT')
				};
			}
			if (tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.subTaskIds.includes(parentId)) {
				return {
					error: main_core.Loc.getMessage('TASKS_V2_RELATION_SUB_TASK_CANNOT_BE_PARENT')
				};
			}
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				this.addStore(parentId, [taskId]);
				return {};
			}
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) && !tasks_v2_lib_idUtils.idUtils.isTemplate(parentId)) {
				return {
					result: await tasks_v2_provider_service_templateService.templateService.update(taskId, {
						parentId
					})
				};
			}
			const error = await this.add(parentId, [taskId], false, tasks_v2_const.RelationKind.Parent);
			if (error) {
				this.addStore(currentParentId, [taskId]);
			}
			return {
				error
			};
		}
		async add(taskId, taskIds, noOverride = true, relationKind = tasks_v2_const.RelationKind.Subtask) {
			let error = null;
			if (taskIds.includes(taskId)) {
				error ??= main_core.Loc.getMessage('TASKS_V2_RELATION_SELF_CANNOT_BE_SUB_TASK');
			}
			const parentId = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.parentId;
			if (taskIds.includes(parentId)) {
				error ??= main_core.Loc.getMessage('TASKS_V2_RELATION_PARENT_CANNOT_BE_SUB_TASK');
			}
			const ids = taskIds.filter(id => id !== taskId && id !== parentId);
			const parentError = await super.add(taskId, ids, noOverride, relationKind);
			error ??= parentError;
			if (tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.matchesSubTasksTime) {
				void tasks_v2_provider_service_taskService.taskService.get(taskId, {}, true);
			}
			return error;
		}
		async delete(taskId, taskIds) {
			await super.delete(taskId, taskIds);
			if (tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.matchesSubTasksTime) {
				void tasks_v2_provider_service_taskService.taskService.get(taskId, {}, true);
			}
		}
		addStore(id, ids) {
			ids.forEach(it => this.deleteStore(tasks_v2_provider_service_taskService.taskService.getStoreTask(it)?.parentId, [it]));
			super.addStore(id, ids);
		}

		/** @protected */
		async requestTasks(taskId, withIds = false, options = {}) {
			if (options.source === 'task') {
				return super.requestTasks(taskId, withIds, options);
			}
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (withIds && !task.subTaskIds?.length && task.templateId) {
				const {
					templates,
					ids
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationChildList, {
					templateId: task.templateId,
					withIds,
					withSubTemplates: this.showSubTemplates,
					navigation: {
						size: limit$1
					}
				});
				const idsMap = ids.reduce((map, id) => map.set(id, `tmp.${id}`), new Map());
				const tasks = templates.map(template => ({
					...tasks_v2_provider_service_templateService.TemplateMappers.mapDtoToTaskDto(template),
					id: idsMap.get(template.id),
					rights: {
						read: true,
						delegate: false,
						changeResponsible: false,
						detachParent: false
					}
				}));
				return {
					tasks,
					ids: [...idsMap.values()]
				};
			}
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestTasks(taskId, withIds, options);
			}
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				const ids = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId).subTaskIds;
				const templateIds = this.getVisibleIds(taskId, ids, true);
				const tasks = await this.requestTasksByIds(taskId, templateIds);
				return {
					tasks,
					ids
				};
			}
			const {
				templates,
				ids
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationChildList, {
				templateId: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
				withIds,
				withSubTemplates: this.showSubTemplates,
				navigation: {
					size: limit$1
				}
			});
			const tasks = templates.map(it => ({
				...it,
				id: tasks_v2_lib_idUtils.idUtils.boxTemplate(it.id),
				subTaskIds: tasks_v2_lib_idUtils.idUtils.boxTemplates(it?.subTemplateIds ?? []),
				rights: {
					...tasks_v2_provider_service_templateService.TemplateMappers.mapRights(it?.rights),
					...it?.rights
				}
			}));
			return {
				tasks,
				ids: ids?.map(id => tasks_v2_lib_idUtils.idUtils.boxTemplate(id))
			};
		}

		/** @protected */
		async requestTasksByIds(taskId, taskIds) {
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestTasksByIds(taskId, taskIds);
			}
			const {
				templates
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationChildListByIds, {
				templateIds: taskIds.map(id => tasks_v2_lib_idUtils.idUtils.unbox(id)),
				withSubTemplates: this.showSubTemplates
			});
			return templates.map(it => ({
				...it,
				id: tasks_v2_lib_idUtils.idUtils.boxTemplate(it.id),
				subTaskIds: tasks_v2_lib_idUtils.idUtils.boxTemplates(it?.subTemplateIds ?? []),
				rights: {
					...tasks_v2_provider_service_templateService.TemplateMappers.mapRights(it?.rights),
					...it?.rights
				}
			}));
		}

		/** @protected */
		async requestSubTaskIds(taskId, taskIds) {
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestSubTaskIds(taskId, taskIds);
			}
			const {
				templates
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationChildGetSubTemplateIds, {
				templateIds: taskIds.map(id => tasks_v2_lib_idUtils.idUtils.unbox(id))
			});
			return templates.map(it => ({
				id: tasks_v2_lib_idUtils.idUtils.boxTemplate(it.id),
				subTaskIds: tasks_v2_lib_idUtils.idUtils.boxTemplates(it?.subTemplateIds ?? [])
			}));
		}

		/** @protected */
		requestAdd(taskId, taskIds, noOverride = false, relationKind = tasks_v2_const.RelationKind.Subtask) {
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestAdd(taskId, taskIds, noOverride, relationKind);
			}
			return this.requestUpdate(tasks_v2_const.Endpoint.TemplateRelationChildAdd, {
				templateId: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
				templateIds: taskIds.map(id => tasks_v2_lib_idUtils.idUtils.unbox(id)),
				noOverride
			});
		}

		/** @protected */
		requestDelete(taskId, taskIds) {
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestDelete(taskId, taskIds);
			}
			return this.requestUpdate(tasks_v2_const.Endpoint.TemplateRelationChildDelete, {
				templateId: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
				templateIds: taskIds.map(id => tasks_v2_lib_idUtils.idUtils.unbox(id))
			});
		}
		async #requestParent(taskId) {
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				const {
					templates
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationChildListByIds, {
					templateIds: [tasks_v2_lib_idUtils.idUtils.unbox(taskId)]
				});
				const parent = templates[0];
				return {
					...parent,
					id: tasks_v2_lib_idUtils.idUtils.boxTemplate(parent.id),
					subTaskIds: tasks_v2_lib_idUtils.idUtils.boxTemplates(parent?.subTemplateIds ?? []),
					rights: {
						...tasks_v2_provider_service_templateService.TemplateMappers.mapRights(parent?.rights),
						...parent?.rights
					}
				};
			}
			const {
				tasks
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskRelationChildListByIds, {
				taskIds: [taskId]
			});
			return tasks[0];
		}
	}

	const limit = tasks_v2_const.Limit.RelationList;
	class RelatedTasksService extends RelationService {
		async add(taskId, taskIds, noOverride = false) {
			let error = null;
			if (taskIds.includes(taskId)) {
				error ??= main_core.Loc.getMessage('TASKS_V2_RELATION_SELF_CANNOT_BE_RELATED_TASK');
			}
			const ids = taskIds.filter(id => id !== taskId);
			const parentError = await super.add(taskId, ids, noOverride);
			error ??= parentError;
			return error;
		}

		/** @protected */
		async requestTasks(taskId, withIds = false, options = {}) {
			if (options.source === 'task') {
				return super.requestTasks(taskId, withIds, options);
			}
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (withIds && !task.relatedTaskIds?.length && task.templateId) {
				const {
					tasks,
					ids,
					statuses
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationRelatedList, {
					templateId: task.templateId,
					withIds,
					withCompleted: this.showCompletedTasks,
					navigation: {
						size: limit
					}
				});
				return {
					tasks,
					ids,
					statuses
				};
			}
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId) || !tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				return super.requestTasks(taskId, withIds, options);
			}
			const {
				tasks,
				ids,
				statuses
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateRelationRelatedList, {
				templateId: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
				withIds,
				withCompleted: this.showCompletedTasks,
				navigation: {
					size: limit
				}
			});
			return {
				tasks,
				ids,
				statuses
			};
		}

		/** @protected */
		requestAdd(taskId, taskIds, noOverride = false) {
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestAdd(taskId, taskIds, noOverride);
			}
			return this.requestUpdate(tasks_v2_const.Endpoint.TemplateRelationRelatedAdd, {
				templateId: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
				taskIds,
				noOverride
			});
		}

		/** @protected */
		requestDelete(taskId, taskIds) {
			if (!tasks_v2_lib_idUtils.idUtils.isTemplate(taskId)) {
				return super.requestDelete(taskId, taskIds);
			}
			return this.requestUpdate(tasks_v2_const.Endpoint.TemplateRelationRelatedDelete, {
				templateId: tasks_v2_lib_idUtils.idUtils.unbox(taskId),
				taskIds
			});
		}
	}

	function mapGanttLinksToModels(dependentId, ganttLinks) {
		if (!ganttLinks) {
			return [];
		}
		return Object.entries(ganttLinks).map(([taskId, type]) => ({
			taskId,
			dependentId,
			type
		}));
	}

	class GanttService extends RelationService {
		async list(taskId, withIds = false, options = {}) {
			const read = options.read ?? this.beginListRead(taskId);
			const tasks = await super.list(taskId, withIds, {
				...options,
				read
			});
			if (!read.applied || !this.isListReadCurrent(read, tasks)) {
				return [];
			}
			read.applied = false;
			const ids = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.ganttTaskIds ?? [];
			if (withIds) {
				const currentIds = new Set(ids.map(String));
				const links = Object.values(this.$store.state[tasks_v2_const.Model.GanttLinks].collection);
				const deletions = [];
				for (const link of links) {
					if (String(link.taskId) !== String(taskId) || currentIds.has(String(link.dependentId))) {
						continue;
					}
					if (!this.isListReadCurrent(read, tasks, ids)) {
						return [];
					}
					deletions.push(this.$store.dispatch(`${tasks_v2_const.Model.GanttLinks}/delete`, `${link.taskId}.${link.dependentId}`));
				}
				await Promise.all(deletions);
			}
			if (!this.isListReadCurrent(read, tasks, ids)) {
				return [];
			}
			const ganttLinks = tasks.flatMap(taskDto => mapGanttLinksToModels(taskDto.id, taskDto.ganttLinks)).filter(link => options.source !== 'task' || String(link.taskId) === String(taskId));
			await this.$store.dispatch(`${tasks_v2_const.Model.GanttLinks}/upsertMany`, ganttLinks);
			this.endListRead(read);
			return read.applied ? tasks : [];
		}
		async checkDependence(ganttLink) {
			if (!tasks_v2_lib_idUtils.idUtils.isReal(ganttLink.taskId)) {
				return null;
			}
			const error = await this.requestUpdate(tasks_v2_const.Endpoint.TaskRelationGanttDependenceCheck, {
				ganttLink
			});
			if (error) {
				return error.errors?.[0]?.message;
			}
			return null;
		}
		async addDependence(ganttLink) {
			const {
				taskId,
				dependentId
			} = ganttLink;
			this.addStore(taskId, [dependentId]);
			void this.$store.dispatch(`${tasks_v2_const.Model.GanttLinks}/upsert`, ganttLink);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				return null;
			}
			const error = await this.requestUpdate(tasks_v2_const.Endpoint.TaskRelationGanttDependenceAdd, {
				ganttLink
			});
			if (error) {
				this.deleteStore(taskId, [dependentId]);
				console.error('Task.Relation.Gantt.Dependence.add error', error);
				return error.errors?.[0]?.message;
			}
			return null;
		}
		async updateDependence(ganttLink) {
			void this.$store.dispatch(`${tasks_v2_const.Model.GanttLinks}/upsert`, ganttLink);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(ganttLink.taskId)) {
				return null;
			}
			const error = await this.requestUpdate(tasks_v2_const.Endpoint.TaskRelationGanttDependenceUpdate, {
				ganttLink
			});
			if (error) {
				console.error('Task.Relation.Gantt.Dependence.update error', error);
				return error.errors?.[0]?.message;
			}
			return null;
		}
		async delete(taskId, taskIds) {
			const ganttLink = {
				taskId,
				dependentId: taskIds[0]
			};
			this.deleteStore(taskId, taskIds);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				return;
			}
			const error = await this.requestUpdate(tasks_v2_const.Endpoint.TaskRelationGanttDependenceDelete, {
				ganttLink
			});
			if (error) {
				this.addStore(taskId, taskIds);
				console.error('Task.Relation.Gantt.Dependence.delete error', error);
			}
		}
	}

	const subTasksMeta = Object.freeze({
		id: tasks_v2_const.TaskField.SubTasks,
		idsField: 'subTaskIds',
		statusesField: 'subTaskStatuses',
		containsField: 'containsSubTasks',
		relationToField: 'parentId',
		showCompletedField: 'showCompletedSubTasks',
		controller: 'Task.Relation.Child',
		uniqueRight: 'detachParent',
		addError: main_core.Loc.getMessage('TASKS_V2_RELATION_SUBTASKS_NO_ACCESS'),
		addErrorMany: main_core.Loc.getMessage('TASKS_V2_RELATION_SUBTASKS_NO_ACCESS_MANY'),
		overrideError: main_core.Loc.getMessage('TASKS_V2_RELATION_CANNOT_OVERRIDE_PARENT'),
		overrideErrorMany: main_core.Loc.getMessage('TASKS_V2_RELATION_CANNOT_OVERRIDE_PARENT_MANY')
	});
	const relatedTasksMeta = Object.freeze({
		id: tasks_v2_const.TaskField.RelatedTasks,
		idsField: 'relatedTaskIds',
		statusesField: 'relatedTaskStatuses',
		containsField: 'containsRelatedTasks',
		relationToField: 'relatedToTaskId',
		showCompletedField: 'showCompletedRelatedTasks',
		controller: 'Task.Relation.Related',
		uniqueRight: 'detachRelated',
		addError: main_core.Loc.getMessage('TASKS_V2_RELATION_RELATED_TASKS_NO_ACCESS'),
		addErrorMany: main_core.Loc.getMessage('TASKS_V2_RELATION_RELATED_TASKS_NO_ACCESS_MANY')
	});
	const ganttMeta = Object.freeze({
		id: tasks_v2_const.TaskField.Gantt,
		idsField: 'ganttTaskIds',
		statusesField: 'ganttTaskStatuses',
		containsField: 'containsGanttLinks',
		relationToField: 'ganttParentId',
		showCompletedField: 'showCompletedGantt',
		controller: 'Task.Relation.Gantt.Dependence',
		uniqueRight: 'changeDependence'
	});

	const subTasksService = new SubTasksService(subTasksMeta);
	const relatedTasksService = new RelatedTasksService(relatedTasksMeta);
	const ganttService = new GanttService(ganttMeta);

	exports.ganttService = ganttService;
	exports.relatedTasksService = relatedTasksService;
	exports.subTasksService = subTasksService;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2);
//# sourceMappingURL=relation-service.bundle.js.map
