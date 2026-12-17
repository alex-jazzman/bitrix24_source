/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, main_core, tasks_v2_core, tasks_v2_const, tasks_v2_lib_idUtils, tasks_v2_provider_service_checkListService, tasks_v2_provider_service_remindersService, tasks_v2_provider_service_templateService, tasks_v2_lib_calendar, main_core_events, tasks_v2_lib_analytics, tasks_v2_lib_apiClient, tasks_v2_provider_service_groupService, tasks_v2_provider_service_replicationService, tasks_v2_provider_service_fileService, tasks_v2_provider_service_relationService, tasks_v2_provider_service_resultService, tasks_v2_component_fields_userFields, tasks_taskModel, tasks_v2_provider_service_flowService, tasks_v2_provider_service_userService) {
	'use strict';

	function mapModelToDto(task) {
		const user = tasks_v2_core.Core.getParams().currentUser;
		const parentId = task.parentId;
		const responsibleIds = task.responsibleIds;
		return {
			id: task.id,
			title: task.title,
			description: mapValue(task.description, mapDescription(task.description)),
			descriptionChecksum: task.descriptionChecksum,
			creator: task.creator,
			createdTs: mapValue(task.createdTs, Math.floor(task.createdTs / 1000)),
			responsible: mapValue(responsibleIds, responsibleIds?.length < 2 ? {
				id: responsibleIds?.[0] ?? 0
			} : user),
			responsibleCollection: mapValue(responsibleIds, responsibleIds?.map(id => ({
				id
			}))),
			isMultitask: mapValue(responsibleIds, responsibleIds?.length > 1),
			deadlineTs: mapValue(task.deadlineTs, Math.floor(task.deadlineTs / 1000)),
			deadlineAfter: mapValue(task.deadlineAfter, Math.floor(task.deadlineAfter / 1000)),
			needsControl: tasks_v2_core.Core.getParams().restrictions.control.available ? task.needsControl : false,
			startPlanTs: mapValue(task.startPlanTs, Math.floor(task.startPlanTs / 1000)),
			endPlanTs: mapValue(task.endPlanTs, Math.floor(task.endPlanTs / 1000)),
			startDatePlanAfter: mapValue(task.startDatePlanAfter, Math.floor(task.startDatePlanAfter / 1000)),
			endDatePlanAfter: mapValue(task.endDatePlanAfter, Math.floor(task.endDatePlanAfter / 1000)),
			fileIds: task.fileIds,
			checklist: task.checklist,
			parent: mapValue(parentId, tasks_v2_lib_idUtils.idUtils.isTemplate(parentId) ? null : {
				id: parentId
			}),
			base: mapValue(parentId, tasks_v2_lib_idUtils.idUtils.isTemplate(parentId) ? {
				id: tasks_v2_lib_idUtils.idUtils.unbox(parentId)
			} : null),
			dependsOn: task.relatedTaskIds,
			ganttLinks: mapValue(task.ganttTaskIds, mapGanttLinks(task.id, task.ganttTaskIds)),
			group: mapValue(task.groupId, {
				id: task.groupId
			}),
			stage: mapValue(task.stageId, {
				id: task.stageId
			}),
			epicId: task.epicId,
			storyPoints: task.storyPoints,
			flow: mapValue(task.flowId, {
				id: task.flowId
			}),
			priority: mapValue(task.isImportant, task.isImportant ? 'high' : 'average'),
			status: task.status,
			statusChangedTs: mapValue(task.statusChangedTs, Math.floor(task.statusChangedTs / 1000)),
			accomplices: mapValue(task.accomplicesIds, task.accomplicesIds?.map(id => ({
				id
			}))),
			auditors: mapValue(task.auditorsIds, task.auditorsIds?.map(id => ({
				id
			}))),
			tags: mapValue(task.tags, task.tags?.map(name => ({
				name
			}))),
			chatId: task.chatId,
			crmItemIds: task.crmItemIds,
			email: mapEmailModelToDto(task.email),
			allowsChangeDeadline: task.allowsChangeDeadline,
			allowsChangeDatePlan: task.allowsChangeDatePlan,
			allowsTimeTracking: task.allowsTimeTracking,
			estimatedTime: task.estimatedTime,
			matchesWorkTime: tasks_v2_core.Core.getParams().restrictions.skipWeekends.available ? task.matchesWorkTime : false,
			matchesSubTasksTime: tasks_v2_core.Core.getParams().restrictions.relatedSubtaskDeadlines.available ? task.matchesSubTasksTime : false,
			autocompleteSubTasks: tasks_v2_core.Core.getParams().restrictions.relatedSubtaskDeadlines.available ? task.autocompleteSubTasks : false,
			source: task.source,
			templateId: task.templateId,
			requireResult: task.requireResult,
			checklistAutonumbering: task.checklistAutonumbering,
			reminders: mapValue(task.reminders, task.reminders?.map(it => tasks_v2_provider_service_remindersService.RemindersMappers.mapModelToDto(it))),
			maxDeadlineChangeDate: task.maxDeadlineChangeDate,
			maxDeadlineChanges: task.maxDeadlineChanges,
			requireDeadlineChangeReason: task.requireDeadlineChangeReason,
			deadlineChangeReason: task.deadlineChangeReason,
			containsSubTasks: task.containsSubTasks,
			userFields: task.userFields,
			type: mapValue(task.isForNewUser, task.isForNewUser ? tasks_v2_const.TemplateType.NewUsers : tasks_v2_const.TemplateType.Usual),
			permissions: mapValue(task.permissions, task.permissions?.map(it => tasks_v2_provider_service_templateService.TemplateMappers.mapPermissionModelToDto(it))),
			mark: task.mark,
			replicate: task.replicate && main_core.Type.isObject(task.replicateParams),
			regularityType: task.regularityType,
			replicateParams: mapReplicateParamsToDto(task)
		};
	}
	function mapDtoToModel(taskDto) {
		const allowedNullFields = new Set(['requireDeadlineChangeReason', 'maxDeadlineChangeDate', 'maxDeadlineChanges']);
		const task = {
			id: taskDto.id,
			title: taskDto.title,
			isImportant: mapValue(taskDto.priority, taskDto.priority === 'high'),
			description: mapValue(taskDto.description, main_core.Text.decode(taskDto.description)),
			descriptionChecksum: taskDto.descriptionChecksum,
			creator: taskDto.creator,
			createdTs: mapValue(taskDto.createdTs, taskDto.createdTs * 1000),
			changedTs: mapValue(taskDto.changedTs, taskDto.changedTs * 1000),
			activityTs: mapValue(taskDto.activityTs, taskDto.activityTs * 1000),
			responsibleIds: mapTaskDtoToResponsibleIds(taskDto),
			deadlineTs: mapValue(taskDto.deadlineTs, taskDto.deadlineTs * 1000),
			deadlineAfter: mapValue(taskDto.deadlineAfter, taskDto.deadlineAfter * 1000),
			needsControl: taskDto.needsControl,
			startPlanTs: mapValue(taskDto.startPlanTs, taskDto.startPlanTs * 1000),
			endPlanTs: mapValue(taskDto.endPlanTs, taskDto.endPlanTs * 1000),
			startDatePlanAfter: mapValue(taskDto.startDatePlanAfter, taskDto.startDatePlanAfter * 1000),
			endDatePlanAfter: mapValue(taskDto.endDatePlanAfter, taskDto.endDatePlanAfter * 1000),
			fileIds: taskDto.fileIds,
			checklist: taskDto.checklist,
			containsChecklist: taskDto.containsChecklist,
			parentId: taskDto.parent?.id ?? mapValue(taskDto.base, tasks_v2_lib_idUtils.idUtils.boxTemplate(taskDto.base?.id)),
			subTaskIds: taskDto.subTaskIds,
			containsSubTasks: taskDto.containsSubTasks ?? taskDto.containsSubTemplates,
			containsRelatedTasks: taskDto.containsRelatedTasks,
			containsGanttLinks: taskDto.containsGanttLinks,
			containsPlacements: taskDto.containsPlacements,
			containsCommentFiles: taskDto.containsCommentFiles,
			requireResult: taskDto.requireResult,
			checklistAutonumbering: taskDto.checklistAutonumbering,
			containsResults: taskDto.containsResults,
			numberOfReminders: taskDto.numberOfReminders,
			groupId: taskDto.group?.id,
			stageId: taskDto.stage?.id,
			flowId: taskDto.flow?.id,
			status: taskDto.status,
			statusChangedTs: mapValue(taskDto.statusChangedTs, taskDto.statusChangedTs * 1000),
			accomplicesIds: mapValue(taskDto.accomplices, taskDto.accomplices?.map(({
				id
			}) => id)),
			auditorsIds: mapValue(taskDto.auditors, taskDto.auditors?.map(({
				id
			}) => id)),
			chatId: taskDto.chatId,
			crmItemIds: taskDto.crmItemIds,
			allowsChangeDeadline: taskDto.allowsChangeDeadline,
			allowsChangeDatePlan: taskDto.allowsChangeDatePlan,
			allowsTimeTracking: taskDto.allowsTimeTracking,
			timers: taskDto.timers,
			timeSpent: taskDto.timeSpent,
			estimatedTime: taskDto.estimatedTime,
			numberOfElapsedTimes: taskDto.numberOfElapsedTimes,
			matchesWorkTime: taskDto.matchesWorkTime,
			matchesSubTasksTime: taskDto.matchesSubTasksTime,
			autocompleteSubTasks: taskDto.autocompleteSubTasks,
			templateId: taskDto.templateId,
			rights: taskDto.rights,
			tags: mapValue(taskDto.tags, taskDto.tags?.map(({
				name
			}) => name)),
			isFavorite: mapValue(taskDto.inFavorite, taskDto.inFavorite?.includes(tasks_v2_core.Core.getParams().currentUser.id)),
			isMuted: mapValue(taskDto.inMute, taskDto.inMute?.includes(tasks_v2_core.Core.getParams().currentUser.id)),
			archiveLink: taskDto.archiveLink,
			maxDeadlineChangeDate: taskDto.maxDeadlineChangeDate,
			maxDeadlineChanges: taskDto.maxDeadlineChanges,
			deadlineChangeCount: taskDto.deadlineChangeCount,
			requireDeadlineChangeReason: taskDto.requireDeadlineChangeReason,
			deadlineChangeReason: taskDto.deadlineChangeReason,
			email: mapValue(taskDto.email, taskDto.email ? {
				...taskDto.email,
				dateTs: taskDto.email.dateTs * 1000
			} : null),
			userFields: mapValue(taskDto.userFields, mapUserFields(taskDto.id, taskDto.userFields ?? [])),
			isForNewUser: mapValue(taskDto.type, taskDto.type === tasks_v2_const.TemplateType.NewUsers),
			permissions: mapValue(taskDto.permissions, taskDto.permissions?.map(it => tasks_v2_provider_service_templateService.TemplateMappers.mapPermissionDtoToModel(it))),
			replicate: taskDto.replicate,
			regularityType: taskDto.regularityType,
			mark: taskDto.mark,
			replicateParams: mapReplicateParamsToModel(taskDto),
			replicateTemplateDeleted: taskDto.replicateTemplateDeleted,
			replicateTemplate: taskDto.replicateTemplate,
			forkedByTemplate: taskDto.forkedByTemplate
		};
		return Object.fromEntries(Object.entries(task).filter(([key, value]) => {
			if (allowedNullFields.has(key)) {
				return !main_core.Type.isUndefined(value);
			}
			return !main_core.Type.isNil(value);
		}));
	}
	function mapModelToSliderData(task, checkLists) {
		const accomplices = tasks_v2_provider_service_checkListService.CheckListMappers.getUserIdsFromChecklists(checkLists, 'accomplices');
		const auditors = tasks_v2_provider_service_checkListService.CheckListMappers.getUserIdsFromChecklists(checkLists, 'auditors');
		const data = {
			TITLE: task.title,
			DESCRIPTION: mapValue(task.description, mapDescription(task.description)),
			RESPONSIBLE_ID: task.responsibleIds[0],
			GROUP_ID: task.groupId,
			DEADLINE_TS: mapValue(task.deadlineTs, Math.floor(task.deadlineTs / 1000)),
			IS_IMPORTANT: mapValue(task.isImportant, task.isImportant ? 'Y' : null),
			FILE_IDS: mapValue(task.fileIds, task.fileIds?.length > 0 ? task.fileIds : null),
			CHECKLIST: tasks_v2_provider_service_checkListService.CheckListMappers.mapModelToSliderData(checkLists),
			ACCOMPLICES: mapValue(accomplices, accomplices.length > 0 ? accomplices : null),
			AUDITORS: mapValue(auditors, auditors.length > 0 ? auditors : null)
		};
		return Object.fromEntries(Object.entries(data).filter(([, value]) => !main_core.Type.isNil(value)));
	}
	function mapSliderDataToModel(data, options = {}) {
		const decodeUriParams = options.decodeUriParams ?? true;
		const task = {
			title: data.TITLE ? mapSliderParam(data.TITLE, decodeUriParams) : null,
			description: main_core.Text.decode(data.DESCRIPTION),
			fileIds: data.UF_TASK_WEBDAV_FILES,
			parentId: Number(data.PARENT_ID) || mapValue(data.BASE_TEMPLATE, tasks_v2_lib_idUtils.idUtils.boxTemplate(data.BASE_TEMPLATE)),
			crmItemIds: data.UF_CRM_TASK ? data.UF_CRM_TASK.split(';').filter(id => id.trim()) : undefined,
			email: data.UF_MAIL_MESSAGE || data.MAIL_SOURCE_TYPE ? mapEmail(data, decodeUriParams) : undefined,
			tags: data.TAGS ? data.TAGS.split(',').map(tag => tag.trim()) : undefined,
			groupId: Number(data.GROUP_ID) || undefined,
			stageId: Number(data.STAGE_ID) || undefined,
			flowId: Number(data.FLOW_ID) || undefined,
			templateId: Number(data.TEMPLATE) || undefined,
			copiedFromId: Number(data.COPY) || undefined,
			source: mapSource(data),
			context: data.context || undefined
		};
		return Object.fromEntries(Object.entries(task).filter(([, value]) => !main_core.Type.isNil(value)));
	}
	function mapSliderParam(value, decodeUriParams) {
		return decodeUriParams ? decodeSliderParam(value) : value;
	}
	function decodeSliderParam(value) {
		try {
			return decodeURIComponent(value);
		} catch (error) {
			if (error instanceof URIError) {
				return value;
			}
			throw error;
		}
	}
	function mapValue(value, mappedValue) {
		return main_core.Type.isNil(value) ? value : mappedValue;
	}

	// TODO: Temporary. Remove when removing old full card
	function mapDescription(description) {
		return description?.replaceAll(/\[p]\n|\[p]\[\/p]|\[\/p]/gi, '').trim();
	}
	function mapGanttLinks(taskId, taskIds) {
		if (!taskIds) {
			return null;
		}
		return Object.fromEntries(taskIds.map(dependentId => [dependentId, tasks_v2_core.Core.getStore().getters[`${tasks_v2_const.Model.GanttLinks}/getLink`]({
			taskId,
			dependentId
		}).type]));
	}
	function mapEmail(data, decodeUriParams) {
		// A CRM activity source carries no mail message id and may carry no subject or sender at all,
		// hence the null id and the guards: decodeSliderParam would turn an absent value into 'undefined'.
		const id = Number(data.UF_MAIL_MESSAGE) || null;
		const title = data.MAIL_SUBJECT ? mapSliderParam(data.MAIL_SUBJECT, decodeUriParams) : '';
		const from = data.MAIL_FROM ? mapSliderParam(data.MAIL_FROM, decodeUriParams) : '';
		const dateTs = data.MAIL_DATE ? parseInt(data.MAIL_DATE, 10) * 1000 : null;
		return {
			id,
			title,
			from,
			dateTs,
			link: id ? `/mail/message/${id}` : null
		};
	}
	function mapEmailModelToDto(email) {
		if (email?.mailboxId === null) {
			return undefined;
		}
		return email;
	}
	function mapSource(data) {
		if (data.MAIL_SOURCE_TYPE && Number(data.MAIL_SOURCE_ID) > 0) {
			return {
				type: data.MAIL_SOURCE_TYPE,
				entityId: Number(data.MAIL_SOURCE_ID)
			};
		}
		return mapValue(data.IM_MESSAGE_ID, {
			type: 'chat',
			entityId: Number(data.IM_CHAT_ID),
			subEntityId: Number(data.IM_MESSAGE_ID)
		});
	}
	function mapUserFields(taskId, userFields) {
		if (main_core.Type.isArrayFilled(userFields)) {
			return userFields;
		}
		const task = tasks_v2_core.Core.getStore().getters[`${tasks_v2_const.Model.Tasks}/getById`](taskId);
		return task && main_core.Type.isArray(task.userFields) ? task.userFields : [];
	}
	function mapTaskDtoToResponsibleIds(taskDto) {
		const responsibleIds = new Set();
		let hasResponsibleData = false;
		if (main_core.Type.isArray(taskDto.responsibleCollection)) {
			hasResponsibleData = true;
			taskDto.responsibleCollection.forEach(({
				id
			}) => responsibleIds.add(id));
		}
		if (main_core.Type.isArray(taskDto.multiResponsibles)) {
			hasResponsibleData = true;
			taskDto.multiResponsibles.forEach(({
				id
			}) => responsibleIds.add(id));
		}
		if (main_core.Type.isNumber(taskDto.responsible?.id)) {
			hasResponsibleData = true;
			responsibleIds.add(taskDto.responsible.id);
		}
		if (hasResponsibleData) {
			return [...responsibleIds];
		}
		return undefined;
	}
	function mapReplicateParamsToModel({
		replicateParams
	}) {
		if (!main_core.Type.isObject(replicateParams)) {
			return null;
		}
		const startDate = tasks_v2_lib_calendar.DateStringConverter.parseServerDate(replicateParams.startDate);
		const startTime = tasks_v2_lib_calendar.TimeStringConverter.parseServerTime(replicateParams.time);
		const startTs = tasks_v2_lib_calendar.DateStringConverter.convertServerDateToTs(startDate, startTime);
		let endTs = null;
		if (!main_core.Type.isNil(replicateParams.endDate)) {
			const endDate = tasks_v2_lib_calendar.DateStringConverter.parseServerDate(replicateParams.endDate);
			endTs = tasks_v2_lib_calendar.DateStringConverter.convertServerDateToTs(endDate);
		}
		return {
			...replicateParams,
			startTs,
			endTs,
			yearlyMonth1: mapValue(replicateParams.yearlyMonth1, replicateParams.yearlyMonth1 + 1),
			yearlyMonth2: mapValue(replicateParams.yearlyMonth2, replicateParams.yearlyMonth2 + 1),
			yearlyWeekDay: mapValue(replicateParams.yearlyWeekDay, replicateParams.yearlyWeekDay + 1)
		};
	}
	function mapReplicateParamsToDto({
		replicateParams
	}) {
		if (!main_core.Type.isObject(replicateParams)) {
			return undefined;
		}
		const startDate = tasks_v2_lib_calendar.DateStringConverter.convertTsToServerDateString(replicateParams.startTs);
		const time = tasks_v2_lib_calendar.TimeStringConverter.convertTsToServerTimeString(replicateParams.startTs);
		const endDate = main_core.Type.isNil(replicateParams.endTs) ? null : tasks_v2_lib_calendar.DateStringConverter.convertTsToServerDateString(replicateParams.endTs);
		return {
			...replicateParams,
			startDate,
			time,
			endDate,
			yearlyMonth1: mapValue(replicateParams.yearlyMonth1, replicateParams.yearlyMonth1 - 1),
			yearlyMonth2: mapValue(replicateParams.yearlyMonth2, replicateParams.yearlyMonth2 - 1),
			yearlyWeekDay: mapValue(replicateParams.yearlyWeekDay, replicateParams.yearlyWeekDay - 1)
		};
	}

	const auditorService = new class {
		async update(task, taskBefore) {
			const idsToAdd = task.auditorsIds.filter(id => !taskBefore.auditorsIds.includes(id));
			const idsToDelete = taskBefore.auditorsIds.filter(id => !task.auditorsIds.includes(id));
			const addResult = await this.#add(idsToAdd, taskBefore);
			const deleteResult = await this.#delete(idsToDelete, taskBefore);
			return {
				...addResult,
				...deleteResult
			};
		}
		#add(auditorsIds, taskBefore) {
			if (auditorsIds.length === 0) {
				return {};
			}
			const watch = auditorsIds.length === 1 && auditorsIds[0] === tasks_v2_core.Core.getParams().currentUser.id;
			const endpoint = watch ? 'Task.Audit.watch' : 'Task.Stakeholder.Auditor.add';
			return taskService.requestUpdate(endpoint, {
				auditorsIds
			}, taskBefore);
		}
		#delete(auditorsIds, taskBefore) {
			if (auditorsIds.length === 0) {
				return {};
			}
			const unwatch = auditorsIds.length === 1 && auditorsIds[0] === tasks_v2_core.Core.getParams().currentUser.id;
			const endpoint = unwatch ? 'Task.Audit.unwatch' : 'Task.Stakeholder.Auditor.delete';
			return taskService.requestUpdate(endpoint, {
				auditorsIds
			}, taskBefore);
		}
	}();

	const creatorService = new class {
		update(task, taskBefore) {
			const fields = {
				creator: task.creator,
				responsibleIds: taskBefore.responsibleIds
			};
			return taskService.requestUpdate('Task.Stakeholder.Creator.update', fields, taskBefore);
		}
	}();

	const descriptionService = new class {
		async update(task, taskBefore) {
			const endpoint = task.forceUpdateDescription ? tasks_v2_const.Endpoint.TaskDescriptionForceUpdate : tasks_v2_const.Endpoint.TaskDescriptionUpdate;
			const fields = {
				description: task.description,
				descriptionChecksum: task.descriptionChecksum
			};
			return taskService.requestUpdate(endpoint, fields, taskBefore);
		}
	}();

	const crmService = new class {
		async update(task, taskBefore) {
			const idsToAdd = task.crmItemIds.filter(id => !taskBefore.crmItemIds.includes(id));
			const idsToDelete = taskBefore.crmItemIds.filter(id => !task.crmItemIds.includes(id));
			const addResult = await this.#add(idsToAdd, taskBefore);
			const deleteResult = await this.#delete(idsToDelete, taskBefore);
			return {
				...addResult,
				...deleteResult
			};
		}
		#add(crmItemIds, taskBefore) {
			if (crmItemIds.length === 0) {
				return {};
			}
			return taskService.requestUpdate(tasks_v2_const.Endpoint.TaskCrmItemAdd, {
				crmItemIds
			}, taskBefore);
		}
		#delete(crmItemIds, taskBefore) {
			if (crmItemIds.length === 0) {
				return {};
			}
			return taskService.requestUpdate(tasks_v2_const.Endpoint.TaskCrmItemDelete, {
				crmItemIds
			}, taskBefore);
		}
	}();

	class TaskGetExtractor {
		#data;
		constructor(data) {
			this.#data = data;
		}
		getTask() {
			return mapDtoToModel(this.#data);
		}
		getFlow() {
			return this.#data.flow ? tasks_v2_provider_service_flowService.FlowMappers.mapDtoToModel(this.#data.flow) : null;
		}
		getGroup() {
			return this.#data.group?.id ? tasks_v2_provider_service_groupService.GroupMappers.mapDtoToModel(this.#data.group) : null;
		}
		getStages() {
			return this.#data.stage ? [tasks_v2_provider_service_groupService.GroupMappers.mapStageDtoToModel(this.#data.stage)] : [];
		}
		getUsers() {
			return [this.#hasCreatorProfile(this.#data.creator) ? this.#data.creator : null, this.#data.responsible, ...(this.#data?.responsibleCollection ?? []), ...(this.#data.multiResponsibles ?? []), ...(this.#data?.accomplices ?? []), ...(this.#data?.auditors ?? [])].filter(userDto => Boolean(userDto)).map(userDto => tasks_v2_provider_service_userService.UserMappers.mapDtoToModel(userDto));
		}
		#hasCreatorProfile(creator) {
			if (!creator || creator.isDeleted !== false) {
				return false;
			}
			return Object.entries(creator).some(([field, value]) => {
				return field !== 'id' && field !== 'isDeleted' && !main_core.Type.isNil(value);
			});
		}
	}

	const separateFields = [{
		fields: new Set(['storyPoints', 'epicId']),
		endpoint: tasks_v2_const.Endpoint.ScrumUpdateTask
	}, {
		fields: new Set(['requireResult']),
		endpoint: 'Task.Result.require'
	}, {
		fields: new Set(['checklistAutonumbering']),
		endpoint: tasks_v2_const.Endpoint.CheckListSetAutonumbering
	}, {
		fields: new Set(['deadlineTs', 'deadlineChangeReason']),
		endpoint: tasks_v2_const.Endpoint.TaskDeadlineUpdate
	}, {
		fields: new Set(['startPlanTs', 'endPlanTs', 'matchesWorkTime', 'matchesSubTasksTime']),
		endpoint: tasks_v2_const.Endpoint.TaskPlanUpdate
	}, {
		fields: new Set(['responsibleIds']),
		endpoint: tasks_v2_const.Endpoint.TaskStakeholderResponsibleDelegate
	}, {
		fields: new Set(['accomplicesIds']),
		endpoint: 'Task.Stakeholder.Accomplice.set'
	}, {
		fields: new Set(['creator']),
		service: creatorService
	}, {
		fields: new Set(['auditorsIds']),
		service: auditorService
	}, {
		fields: new Set(['description', 'forceUpdateDescription']),
		service: descriptionService
	}, {
		fields: new Set(['crmItemIds']),
		service: crmService
	}];
	const taskService = new class {
		constructor() {
			main_core.Event.bind(window, 'beforeunload', () => {
				setTimeout(() => {
					const pendingIds = Object.keys(this.#updatePromises);
					pendingIds.forEach(id => this.#updateTask(id));
				});
			});
		}
		async get(id, taskSelect, ignoreContains = false, isChecklistAutonumberingActual = () => true) {
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(id)) {
				try {
					const task = await tasks_v2_provider_service_templateService.templateService.get(id);
					await this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/removePartiallyLoaded`, id);
					return {
						task,
						error: null
					};
				} catch (error) {
					if (!this.#silentErrorMode) {
						console.error(tasks_v2_const.Endpoint.TemplateGet, error);
					}
					return {
						task: null,
						error: new Error(error.errors?.[0]?.code)
					};
				}
			}
			const checklistVersion = this.getChecklistAutonumberingVersion(id);
			const checklistWasPending = this.#pendingChecklistAutonumberingUpdates[id] > 0;
			const reads = this.#taskReads.get(id) ?? new Set();
			const read = {
				invalidated: false,
				stageChanged: this.#stageMoves.has(id)
			};
			reads.add(read);
			this.#taskReads.set(id, reads);
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskGet, {
					task: {
						id
					},
					taskSelect
				});
				if (read.invalidated) {
					return {
						task: null,
						error: null
					};
				}
				const currentData = this.#preserveChecklistAutonumbering(data, id, checklistVersion, checklistWasPending, isChecklistAutonumberingActual());
				const taskData = currentData && read.stageChanged ? {
					...currentData,
					stage: undefined
				} : currentData;
				if (main_core.Type.isNil(taskData?.stage?.id)) {
					this.extractTask(taskData, ignoreContains);
				} else {
					this.extractTask(taskData, ignoreContains, read);
				}
				if (!read.invalidated && !main_core.Type.isNil(taskData?.stage?.id)) {
					this.noteStagePulled(id);
				}
				if (!read.invalidated) {
					await this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/removePartiallyLoaded`, id);
				}
				this.#confirmTaskRead(id, taskData, read);
			} catch (error) {
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.TaskGet, error);
				}
				return {
					task: null,
					error: new Error(error.errors?.[0]?.code)
				};
			} finally {
				reads.delete(read);
				if (reads.size === 0) {
					this.#taskReads.delete(id);
				}
			}
			return {
				task: read.invalidated ? null : this.getStoreTask(id),
				error: null
			};
		}
		async getCopy(id, tmpId) {
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(tmpId)) {
				await tasks_v2_provider_service_templateService.templateService.getCopy(tasks_v2_lib_idUtils.idUtils.boxTemplate(id), tmpId);
				return;
			}
			const {
				task
			} = await this.get(id);
			if (!task) {
				return;
			}
			if (task.checklist?.length > 0) {
				await tasks_v2_provider_service_checkListService.checkListService.load(id, tmpId);
			}
			const fields = {
				title: task.title,
				description: task.description,
				creator: task.creator,
				responsibleIds: task.responsibleIds,
				deadlineTs: task.deadlineTs,
				needsControl: task.needsControl,
				startPlanTs: task.startPlanTs,
				endPlanTs: task.endPlanTs,
				fileIds: task.fileIds,
				containsSubTasks: task.containsSubTasks,
				groupId: task.groupId,
				flowId: task.flowId,
				isImportant: task.isImportant,
				accomplicesIds: task.accomplicesIds,
				auditorsIds: task.auditorsIds,
				parentId: task.parentId,
				allowsChangeDeadline: task.allowsChangeDeadline,
				matchesWorkTime: task.matchesWorkTime,
				tags: task.tags,
				crmItemIds: task.crmItemIds,
				requireResult: task.requireResult,
				checklistAutonumbering: task.checklistAutonumbering,
				containsRelatedTasks: task.containsRelatedTasks,
				relatedTaskIds: task.relatedTaskIds,
				reminders: task.reminders,
				numberOfReminders: task.numberOfReminders,
				allowsTimeTracking: task.allowsTimeTracking,
				estimatedTime: task.estimatedTime,
				userFields: task.userFields,
				epicId: task.epicId,
				storyPoints: task.storyPoints,
				replicate: task.replicate,
				replicateParams: task.replicateParams
			};
			if (main_core.Type.isArrayFilled(fields.userFields)) {
				fields.userFields = tasks_v2_component_fields_userFields.userFieldsManager.prepareUserFieldsForTaskFromTemplate(fields.userFields, tasks_v2_core.Core.getParams().taskUserFieldScheme);
			}
			this.updateStoreTask(tmpId, fields);
		}
		async getRights(id) {
			try {
				const {
					rights
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskAccessGet, {
					task: {
						id
					}
				});
				this.updateStoreTask(id, {
					rights: {
						...this.getStoreTask(id)?.rights,
						...rights
					}
				});
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskAccessGet, error);
			}
		}
		async add(props) {
			const {
				task,
				view,
				deadlineManuallySet
			} = props;
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(task.id)) {
				return tasks_v2_provider_service_templateService.templateService.add(task);
			}
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskAdd, {
					task: this.#withCheckListLink(task, mapModelToDto(this.#withoutCheckListCopyDraft(task))),
					view: Boolean(view),
					// SC-003 (AC-013): explicit client marker that the user set the deadline
					// themselves in the create form. The controller prefers it over the
					// server-side !empty(DEADLINE) heuristic, which cannot tell an accepted
					// default auto deadline from a manual one.
					deadlineManuallySet: Boolean(deadlineManuallySet)
				});
				await this.onAfterTaskAdded(task, data);
				if (task.checkListItemId > 0) {
					// Started and not awaited, like every other reread of the tail above: the draft is gone
					// from the store by now, so a card still mounted on it would sit on screen with nothing
					// in it for the whole round trip. The chip comes with the answer, not with the close.
					void tasks_v2_provider_service_checkListService.checkListService.refreshItemLinkNow(task.checkListItemId);
				}
				return [data.id, null];
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskAdd, error);
				return [0, new Error(error.errors?.[0]?.message)];
			}
		}
		async onAfterTaskAdded(initialTask, data) {
			// The item is context of the form, not of the task it created: carried into the store it would keep
			// the created task reading as one born from an item for the rest of the life of the page.
			void this.insertStoreTask({
				...initialTask,
				id: data.id,
				checkListItemId: 0
			});
			this.extractTask(data, false);
			await this.#saveAddedTaskCheckLists(initialTask, data.id);
			const remindersIds = this.$store.getters[`${tasks_v2_const.Model.Reminders}/getIds`](initialTask.id, tasks_v2_core.Core.getParams().currentUser.id);
			if (remindersIds.length > 0) {
				await tasks_v2_provider_service_remindersService.remindersService.set(data.id, remindersIds.map(id => this.$store.getters[`${tasks_v2_const.Model.Reminders}/getById`](id)));
			}
			if (initialTask.responsibleIds.length > 1) {
				const userIds = await this.addMultiTask(data.id, initialTask.responsibleIds);
				tasks_v2_provider_service_relationService.subTasksService.addStore(initialTask.id, userIds.map(id => `userTask${id}`));
			}
			if (initialTask.results?.length > 0) {
				void tasks_v2_provider_service_resultService.resultService.save(data.id, this.$store.getters[`${tasks_v2_const.Model.Results}/getByIds`](initialTask.results), true);
			}
			if (initialTask.relatedToTaskId) {
				void tasks_v2_provider_service_relationService.relatedTasksService.add(initialTask.relatedToTaskId, [data.id]);
			}
			main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskAdded, {
				task: this.getStoreTask(data.id),
				initialTask
			});
			const taskSnapshot = this.getStoreTask(initialTask.id);
			const subTaskIds = taskSnapshot.subTaskIds;
			const relatedTaskIds = taskSnapshot.relatedTaskIds;
			const ganttTaskIds = taskSnapshot.ganttTaskIds;
			subTaskIds.forEach(id => {
				if (/^tmp\..+/.test(id)) {
					this.deleteStore(id);
				}
			});
			if (taskSnapshot.containsSubTasks) {
				tasks_v2_provider_service_relationService.subTasksService.addStore(data.id, subTaskIds);
				void tasks_v2_provider_service_relationService.subTasksService.list(data.id, true);
			}
			if (taskSnapshot.containsRelatedTasks) {
				tasks_v2_provider_service_relationService.relatedTasksService.addStore(data.id, relatedTaskIds);
				void tasks_v2_provider_service_relationService.relatedTasksService.list(data.id, true);
			}
			if (taskSnapshot.containsGanttLinks) {
				tasks_v2_provider_service_relationService.ganttService.addStore(data.id, ganttTaskIds);
				void tasks_v2_provider_service_relationService.ganttService.list(data.id, true);
			}
			if (taskSnapshot.parentId) {
				tasks_v2_provider_service_relationService.subTasksService.addStore(taskSnapshot.parentId, [data.id]);
			}
			if (taskSnapshot.replicate && main_core.Type.isObject(taskSnapshot.replicateParams)) {
				void tasks_v2_provider_service_replicationService.replicationService.add(data.id, taskSnapshot);
			}
			this.deleteStore(taskSnapshot.id);
		}
		#withoutCheckListCopyDraft(task) {
			if (!(task.checklist?.length > 0) || !this.#hasCheckListCopyDraft(task.id)) {
				return task;
			}
			const checkLists = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](task.checklist);
			const checklist = tasks_v2_provider_service_checkListService.checkListService.excludeCopyDraft(task.id, checkLists).map(item => item.id);
			return {
				...task,
				checklist
			};
		}

		// The item the form was opened from is context of the creation, not a field of the task: the mapper knows
		// nothing of it, and the link travels as a door of its own beside the fields the mapper builds.
		#withCheckListLink(task, taskDto) {
			const itemId = Number(task.checkListItemId) || 0;
			if (itemId <= 0) {
				return taskDto;
			}
			return {
				...taskDto,
				checkListLink: {
					itemId
				}
			};
		}
		#hasCheckListCopyDraft(taskId) {
			return Boolean(this.$store.getters[`${tasks_v2_const.Model.Interface}/checkListCopyDrafts`]?.[taskId]);
		}
		async #saveAddedTaskCheckLists(initialTask, taskId) {
			if (!(initialTask.checklist?.length > 0)) {
				return;
			}
			if (this.#hasCheckListCopyDraft(initialTask.id)) {
				await this.#copyCheckListDraftToAddedTask(initialTask, taskId);
				return;
			}
			await tasks_v2_provider_service_checkListService.checkListService.save(taskId, this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](initialTask.checklist), true);
		}
		async #copyCheckListDraftToAddedTask(initialTask, taskId) {
			let result = null;
			try {
				await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/moveCheckListCopyDraft`, {
					fromTaskId: initialTask.id,
					toTaskId: taskId
				});
				this.updateStoreTask(taskId, {
					checklist: initialTask.checklist
				});
				result = await tasks_v2_provider_service_checkListService.checkListService.sendCopyDraft(taskId, true);
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.CheckListCopy, error);
			}
			if (result?.status === tasks_v2_provider_service_checkListService.CopyDraftStatus.Success) {
				return;
			}
			main_core_events.EventEmitter.emit(tasks_v2_const.EventName.CheckListCopyFailed, {
				taskId,
				tmpTaskId: initialTask.id,
				error: result?.error ?? null
			});
		}
		async copy(props) {
			const {
				task,
				withSubTasks,
				view
			} = props;
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(task.id)) {
				return tasks_v2_provider_service_templateService.templateService.copy(task);
			}
			try {
				const checkLists = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](task.checklist);
				const checkListSnapshot = tasks_v2_provider_service_checkListService.checkListService.getCopySnapshot(task.id, checkLists);
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskCopy, {
					task: mapModelToDto({
						...task,
						id: task.copiedFromId,
						checklist: checkListSnapshot
					}),
					withSubTasks,
					view: Boolean(view)
				});
				if (task.responsibleIds.length > 1) {
					const userIds = await this.addMultiTask(data.id, task.responsibleIds);
					tasks_v2_provider_service_relationService.subTasksService.addStore(task.id, userIds.map(id => `userTask${id}`));
				}
				this.updateStoreTask(task.id, {
					id: data.id
				});
				this.extractTask(data);
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskAdded, {
					task: this.getStoreTask(data.id),
					initialTask: task
				});
				if (task.checklist.length > 0) {
					void tasks_v2_provider_service_checkListService.checkListService.load(data.id);
				}
				return [data.id, null];
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskCopy, error);
				return [0, new Error(error.errors?.[0]?.message)];
			}
		}
		async addMultiTask(taskId, responsibleIds) {
			try {
				const userIds = responsibleIds.filter(id => id !== tasks_v2_core.Core.getParams().currentUser.id);
				await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskMultiTaskAdd, {
					taskId,
					userIds
				});
				return userIds;
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskMultiTaskAdd, error);
				return [];
			}
		}
		async update(id, fields) {
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(id)) {
				return tasks_v2_provider_service_templateService.templateService.update(id, fields);
			}
			const taskBeforeUpdate = this.getStoreTask(id);
			this.#recalculateReplicationDeadlineOffset(taskBeforeUpdate, fields);
			const needsGroupUpdate = tasks_v2_lib_idUtils.idUtils.isReal(id) && !main_core.Type.isUndefined(fields.groupId) && (this.hasChanges(taskBeforeUpdate, {
				groupId: fields.groupId
			}) || this.#pendingGroupUpdates[id] > 0);
			const groupUpdate = needsGroupUpdate ? new Resolvable() : null;
			if (needsGroupUpdate) {
				if (!this.#pendingGroupUpdates[id]) {
					this.#confirmedGroupFields[id] = this.#getGroupFields(taskBeforeUpdate);
				}
				this.#pendingGroupUpdates[id] = (this.#pendingGroupUpdates[id] ?? 0) + 1;
				this.#groupUpdateVersions[id] = (this.#groupUpdateVersions[id] ?? 0) + 1;
				tasks_v2_provider_service_groupService.groupService.setPendingGroupUpdate(id, groupUpdate);
			}
			this.#updateFieldVersions[id] ??= {};
			const fieldVersions = this.#updateFieldVersions[id];
			Object.keys(fields).forEach(field => {
				fieldVersions[field] = (fieldVersions[field] ?? 0) + 1;
			});
			this.updateStoreTask(id, fields);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(id)) {
				return {};
			}
			const hasChecklistAutonumbering = 'checklistAutonumbering' in fields;
			if (hasChecklistAutonumbering) {
				this.#pendingChecklistAutonumberingUpdates[id] = (this.#pendingChecklistAutonumberingUpdates[id] ?? 0) + 1;
				this.#checklistAutonumberingDrains[id] ??= new Resolvable();
			}
			if (this.hasChanges(taskBeforeUpdate, fields)) {
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskBeforeUpdate, {
					task: this.getStoreTask(id),
					fields: {
						id,
						...fields
					}
				});
			}
			try {
				const result = await this.#updateTaskDebounced(id, fields, taskBeforeUpdate);
				const isAccessLost = this.#accessLostTaskIds.has(id);
				this.#accessLostTaskIds.delete(id);
				const storeTask = this.getStoreTask(id);
				if (!isAccessLost && storeTask) {
					main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskAfterUpdate, {
						task: storeTask
					});
				}
				return result;
			} finally {
				if (hasChecklistAutonumbering) {
					this.#pendingChecklistAutonumberingUpdates[id] -= 1;
					if (this.#pendingChecklistAutonumberingUpdates[id] === 0) {
						delete this.#pendingChecklistAutonumberingUpdates[id];
						delete this.#checklistAutonumberingUpdates[id];
						const drain = this.#checklistAutonumberingDrains[id];
						delete this.#checklistAutonumberingDrains[id];
						drain?.resolve();
					}
				}
				if (groupUpdate) {
					this.#pendingGroupUpdates[id] -= 1;
					if (this.#pendingGroupUpdates[id] === 0) {
						delete this.#pendingGroupUpdates[id];
						delete this.#confirmedGroupFields[id];
					}
					groupUpdate.resolve();
				}
			}
		}
		async setFavorite(taskId, isFavorite) {
			this.updateStoreTask(taskId, {
				isFavorite
			});
			const endpoint = isFavorite ? tasks_v2_const.Endpoint.TaskFavoriteAdd : tasks_v2_const.Endpoint.TaskFavoriteDelete;
			try {
				await tasks_v2_lib_apiClient.apiClient.post(endpoint, {
					taskId
				});
				return true;
			} catch (error) {
				this.updateStoreTask(taskId, {
					isFavorite: !isFavorite
				});
				console.error(endpoint, error);
				return false;
			}
		}
		#stageMoves = new Map();
		noteStagePulled(taskId) {
			const stageMove = this.#stageMoves.get(taskId);
			if (stageMove) {
				stageMove.pullRevision += 1;
			}
		}
		async setStage(taskId, stageId, options = {}) {
			const queued = this.#stageMoves.has(taskId);
			const stageMove = this.#stageMoves.get(taskId) ?? {
				tail: Promise.resolve(),
				pullRevision: 0
			};
			const previousMove = stageMove.tail;
			const currentMove = new Resolvable();
			stageMove.tail = currentMove;
			this.#stageMoves.set(taskId, stageMove);
			let previousStageId = null;
			let previousPlacement = null;
			let placementGen = 0;
			let placementMoveInFlightAtStart = false;
			let pullRevision = 0;
			let optimisticUpdateApplied = false;
			try {
				if (queued) {
					await previousMove;
				}
				const taskBeforeMove = this.getStoreTask(taskId);
				previousStageId = taskBeforeMove?.stageId;
				previousPlacement = taskBeforeMove?.placement;
				placementGen = this.getPlacementMoveGen(taskId);
				placementMoveInFlightAtStart = this.hasPlacementMoveInFlight(taskId);
				pullRevision = stageMove.pullRevision;
				this.updateStoreTask(taskId, {
					stageId
				});
				optimisticUpdateApplied = true;
				const response = await tasks_v2_lib_apiClient.apiClient.postComponent('bitrix:tasks.task', 'moveStage', {
					taskId,
					stageId,
					...options
				});
				// moveStage answers a plain false for a move it refused, and the refusal does not always
				// carry an error to throw on: KanbanService::moveTask returns false for an item of the
				// backlog without adding one (kanbanservice.php:636-639), so the optimistic write above
				// would stand for a stage the server never stored, and the card would keep it until a
				// reload. A backlog task reaches this path whenever its place is not known - the chip
				// degrades to the interactive one after a failed Scrum.getTaskInfo - so false is a
				// refusal for every caller here, not only for the checklist path.
				if (response === false) {
					throw new Error('The task stage was not moved');
				}
				return null;
			} catch (error) {
				const currentTask = this.getStoreTask(taskId);
				const currentStageId = currentTask?.stageId;
				if (optimisticUpdateApplied && previousStageId !== undefined && currentStageId !== undefined && currentTask?.placement === previousPlacement && this.getPlacementMoveGen(taskId) === placementGen && !placementMoveInFlightAtStart && stageMove.pullRevision === pullRevision && (currentStageId === stageId || currentStageId === previousStageId)) {
					this.updateStoreTask(taskId, {
						stageId: previousStageId
					});
				}
				console.error('bitrix:tasks.task.moveStage', error);
				return new Error(error.errors?.[0]?.message ?? error.message);
			} finally {
				currentMove.resolve();
				if (stageMove.tail === currentMove) {
					this.#stageMoves.delete(taskId);
				}
			}
		}
		async moveToBacklog(taskId) {
			// Outside a sprint a scrum task has no stage at all, hence the empty one.
			return this.#movePlacement(taskId, tasks_v2_const.Endpoint.ScrumMoveTaskToBacklog, 'backlog', 0);
		}

		/**
		 * @param stageId a guess that only fills the frame until the answer lands: the system initial
		 *                stage is the server's to pick, and a second calculation here would diverge.
		 */
		async moveToActiveSprint(taskId, stageId) {
			return this.#movePlacement(taskId, tasks_v2_const.Endpoint.ScrumMoveTaskToActiveSprint, 'activeSprint', stageId);
		}

		// Monotonic generation per task, bumped synchronously before the request of every move. With
		// the project the move started from it is the ordering guard of both writes below: the place
		// now decides whether the row of the stage exists at all, so neither a late answer nor the
		// rollback of one may land on a task the card has meanwhile moved to another project - or moved
		// again. The shape is the one of #scrumInfoGen in group-service, which guards the same two
		// fields on the way in; last writer wins.
		#movePlacementGen = {};

		/**
		 * Both moves change the place and the stage together, so the optimistic write, the answer and
		 * the rollback all carry the same pair: restoring one of the two would leave the field in an
		 * impossible state, with the place saying one thing and the stage another.
		 */
		async #movePlacement(taskId, endpoint, placement, stageId) {
			const taskBeforeMove = this.getStoreTask(taskId);
			const previous = {
				placement: taskBeforeMove?.placement,
				stageId: taskBeforeMove?.stageId
			};
			const groupId = taskBeforeMove?.groupId;
			this.#movePlacementGen[taskId] = (this.#movePlacementGen[taskId] ?? 0) + 1;
			const gen = this.#movePlacementGen[taskId];
			this.updateStoreTask(taskId, {
				placement,
				stageId
			});
			this.#movePlacementInFlight[taskId] = (this.#movePlacementInFlight[taskId] ?? 0) + 1;
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(endpoint, {
					taskId
				});
				if (!this.#isCurrentMove(taskId, groupId, gen)) {
					return this.#buildStaleMoveResult();
				}
				this.updateStoreTask(taskId, {
					placement: data?.placement ?? placement,
					stageId: data?.stageId ?? stageId
				});
				return null;
			} catch (error) {
				console.error(endpoint, error);
				if (!this.#isCurrentMove(taskId, groupId, gen)) {
					return this.#buildStaleMoveResult();
				}
				this.updateStoreTask(taskId, previous);
				return this.#buildMoveError(error);
			} finally {
				this.#movePlacementInFlight[taskId] -= 1;
			}
		}
		#isCurrentMove(taskId, groupId, gen) {
			return this.#movePlacementGen[taskId] === gen && this.getStoreTask(taskId)?.groupId === groupId;
		}

		/**
		 * The answer of a move the guard above dropped: the card has meanwhile moved to another project,
		 * or a second move has taken the task over. Neither the store nor the screen belongs to this
		 * operation any more, so its outcome must not be read out loud and must not take the focus
		 * either - the newer state owns both, and its own handler is the one that hands the focus over.
		 * A refusal of that kind is a refusal of nothing the user can see, and a success of that kind
		 * writes nothing, so both leave through the same marker and the caller returns on it (stage.js
		 * handleAddClick, moveToBacklog). The message is for a console alone and is never announced.
		 */
		#buildStaleMoveResult() {
			const staleResult = new Error('The scrum placement move was superseded before its answer');
			staleResult.isStale = true;
			return staleResult;
		}

		// Moves in flight per task, counted for the push handler: the stage push of a move of the card's
		// own must not start a parallel re-read of the place (task-pull-handler #refreshScrumPlacement),
		// because the request of that re-read can be answered from a state the server held before the move
		// committed, and its write is not covered by the guard of the move. Counted and not flagged, so
		// two moves of the same task in a row cannot clear each other's mark.
		#movePlacementInFlight = {};
		hasPlacementMoveInFlight(taskId) {
			return (this.#movePlacementInFlight[taskId] ?? 0) > 0;
		}

		// The other half of the same protection, for a re-read that was already on its way when the move
		// started: the generation is read before the request and after the answer, and a value that has
		// moved means a move of the card's own has happened in between and owns the pair now
		// (group-service getScrumPlacement).
		getPlacementMoveGen(taskId) {
			return this.#movePlacementGen[taskId] ?? 0;
		}

		/**
		 * The code of a refusal travels with its message: the card announces the message assertively,
		 * and only the code tells a refusal the server wrote for a human (Scrum.php
		 * buildPlacementError) from a failure of the transport or of an engine filter, whose text is
		 * internal.
		 */
		#buildMoveError(error) {
			const serverError = error?.errors?.[0];
			const moveError = new Error(serverError?.message ?? error?.message);
			moveError.code = serverError?.code ?? '';
			return moveError;
		}
		async setMark(taskId, mark) {
			this.updateStoreTask(taskId, {
				mark
			});
			try {
				await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskMarkSet, {
					task: {
						id: taskId,
						mark
					}
				});
				return true;
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskMarkSet, error);
				return false;
			}
		}
		async setMute(taskId, isMuted) {
			this.updateStoreTask(taskId, {
				isMuted
			});
			const endpoint = isMuted ? tasks_v2_const.Endpoint.TaskAttentionMute : tasks_v2_const.Endpoint.TaskAttentionUnmute;
			try {
				await tasks_v2_lib_apiClient.apiClient.post(endpoint, {
					taskId
				});
				return true;
			} catch (error) {
				this.updateStoreTask(taskId, {
					isMuted: !isMuted
				});
				console.error(endpoint, error);
				return false;
			}
		}
		async delete(id, analyticsParams = {}) {
			const taskBeforeDelete = this.getStoreTask(id);
			if (taskBeforeDelete) {
				this.deleteStore(id);
			}
			if (!tasks_v2_lib_idUtils.idUtils.isReal(id)) {
				return false;
			}
			try {
				await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskDelete, {
					task: {
						id
					}
				});
				tasks_v2_lib_analytics.analytics.sendDeleteTask(analyticsParams, {
					taskId: id,
					// The store entry is already gone by now, so the snapshot can only come from this copy.
					task: taskBeforeDelete
				});
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskDeleted, {
					id
				});
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.LegacyTasksTaskEvent, new main_core_events.BaseEvent({
					data: id,
					compatData: ['DELETE', {
						task: {
							ID: id
						},
						taskUgly: {
							id
						},
						options: {}
					}]
				}));
				return true;
			} catch (error) {
				if (taskBeforeDelete) {
					void this.insertStoreTask(taskBeforeDelete);
				}
				console.error(tasks_v2_const.Endpoint.TaskDelete, error);
				return false;
			}
		}
		async requestAccess(id) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskAccessRequest, {
					task: {
						id
					}
				});
				return {
					accessRequest: data,
					error: null
				};
			} catch (error) {
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.TaskAccessRequest, error);
				}
				return {
					accessRequest: null,
					error: new Error(error.errors?.[0]?.message)
				};
			}
		}
		async isAccessRequested(id) {
			try {
				return await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskAccessIsRequested, {
					task: {
						id
					}
				});
			} catch (error) {
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.TaskAccessIsRequested, error);
				}
				return false;
			}
		}
		extractTask(data, ignoreContains = true, sourceRead = null, acceptDeadlineFields = false) {
			if (!data) {
				return;
			}
			if (data?.rights?.read === false) {
				this.deleteStore(data.id);
				return;
			}
			const extractor = new TaskGetExtractor(data);
			let task = extractor.getTask();
			const currentTask = this.getStoreTask(task.id);
			task = this.#mergeExtractedTaskWithStoreTask(task, currentTask, acceptDeadlineFields);
			if (ignoreContains) {
				['containsSubTasks', 'containsRelatedTasks', 'containsGanttLinks', 'containsPlacements'].forEach(prop => delete task[prop]);
			}
			if (!main_core.Type.isUndefined(task.stageId)) {
				this.#markTaskReadStagesChanged(task.id, sourceRead);
			}
			void Promise.all([this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/upsert`, task), this.$store.dispatch(`${tasks_v2_const.Model.Flows}/upsert`, extractor.getFlow()), this.$store.dispatch(`${tasks_v2_const.Model.Groups}/insert`, extractor.getGroup()), this.$store.dispatch(`${tasks_v2_const.Model.Stages}/upsertMany`, extractor.getStages()), this.$store.dispatch(`${tasks_v2_const.Model.Users}/upsertMany`, extractor.getUsers())]);
			if (task.numberOfReminders === 0 && (currentTask?.numberOfReminders ?? 0) > 0) {
				tasks_v2_provider_service_remindersService.remindersService.clearForTask(task.id);
			}
			void tasks_v2_provider_service_fileService.fileService.get(data.id).list(data.fileIds);
		}
		#mergeExtractedTaskWithStoreTask(task, currentTask, acceptDeadlineFields) {
			const mergedTask = {
				...task
			};
			mergedTask.rights = {
				...currentTask?.rights,
				...mergedTask.rights
			};
			const mergedSubTaskIds = [...(currentTask?.subTaskIds ?? []), ...(mergedTask?.subTaskIds ?? [])];
			mergedTask.subTaskIds = [...new Set(mergedSubTaskIds)];
			const statusesFields = ['subTaskStatuses', 'relatedTaskStatuses', 'ganttTaskStatuses'];
			statusesFields.forEach(field => {
				mergedTask[field] = {
					...mergedTask?.[field],
					...currentTask?.[field]
				};
			});
			const deadlineFields = ['maxDeadlineChanges', 'deadlineChangeCount'];
			deadlineFields.forEach(field => {
				if (acceptDeadlineFields && field in mergedTask) {
					return;
				}
				if (!main_core.Type.isUndefined(currentTask?.[field])) {
					mergedTask[field] = currentTask[field];
				}
			});
			return mergedTask;
		}
		#recalculateReplicationDeadlineOffset(taskBeforeUpdate, fields) {
			if (main_core.Type.isNil(fields.matchesWorkTime) || taskBeforeUpdate?.matchesWorkTime === fields.matchesWorkTime) {
				return;
			}
			const replicateParams = fields.replicateParams ?? taskBeforeUpdate?.replicateParams;
			const deadlineOffset = replicateParams?.deadlineOffset;
			if (!main_core.Type.isObject(replicateParams) || !deadlineOffset) {
				return;
			}
			const recalculatedOffsetMs = tasks_v2_lib_calendar.calendar.recalculateDurationByMatchWorkTime(deadlineOffset * 1000, taskBeforeUpdate.matchesWorkTime, fields.matchesWorkTime);
			Object.assign(fields, {
				replicateParams: {
					...replicateParams,
					deadlineOffset: Math.round(recalculatedOffsetMs / 1000)
				}
			});
		}
		#taskReads = new Map();
		#markTaskReadStagesChanged(id, sourceRead = null) {
			// A GET supersedes only earlier reads; other stage writes supersede every pending read.
			for (const read of this.#taskReads.get(id) ?? []) {
				if (read === sourceRead) {
					break;
				}
				read.stageChanged = true;
			}
		}
		deleteStore(id) {
			this.#cancelChecklistAutonumberingReconcile(id);
			for (const read of this.#taskReads.get(id) ?? []) {
				read.invalidated = true;
			}
			tasks_v2_provider_service_relationService.subTasksService.unlinkStore(id);
			tasks_v2_provider_service_relationService.relatedTasksService.unlinkStore(id);
			tasks_v2_provider_service_relationService.ganttService.unlinkStore(id);
			void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/delete`, id);
		}
		#silentErrorMode = false;
		#accessLostTaskIds = new Set();
		#accessRevision = 0;
		#taskAccessRevisions = new Map();
		#pendingRelationRestores = new Map();
		#relationRestoreStates = new Map();
		#activeRelationRestores = new Set();
		#updateFields = {};
		#updateTaskBefore = {};
		#updatePromises = {};
		#updateServerTaskDebounced = {};
		#updateTaskDebounced(id, fields, taskBeforeUpdate) {
			this.#updateFields[id] = {
				...this.#updateFields[id],
				...fields
			};
			this.#updateTaskBefore[id] ??= taskBeforeUpdate;
			this.#updatePromises[id] ??= new Resolvable();
			const promise = this.#updatePromises[id];
			this.#updateServerTaskDebounced[id] ??= main_core.Runtime.debounce(this.#updateTask, 500, this);
			this.#updateServerTaskDebounced[id](id);
			return promise;
		}
		async #updateTask(id) {
			const promise = this.#updatePromises[id];
			if (!promise) {
				return;
			}
			delete this.#updatePromises[id];
			const fields = this.#updateFields[id];
			delete this.#updateFields[id];
			const taskBefore = this.#updateTaskBefore[id];
			delete this.#updateTaskBefore[id];
			const task = {
				id,
				...fields
			};
			const fieldVersions = {
				...this.#updateFieldVersions[id]
			};
			const startedAt = this.getAccessRevision();
			const update = this.#updateTaskFields(task, taskBefore);
			const checklistFields = {
				checklistAutonumbering: task.checklistAutonumbering
			};
			const hasChecklistUpdate = !main_core.Type.isUndefined(task.checklistAutonumbering) && (this.hasChanges(taskBefore, checklistFields) || this.#checklistAutonumberingUpdates[id]);
			const checklistUpdate = hasChecklistUpdate ? this.#requestChecklistAutonumberingUpdate(taskBefore, checklistFields, fieldVersions.checklistAutonumbering, update) : Promise.resolve({});
			const result = await update;
			if (this.#accessLostTaskIds.has(id) || !this.canApplyTaskRead(id, startedAt)) {
				await checklistUpdate;
				const skippedResult = this.#getSkippedSeparateResult(task, taskBefore);
				promise.resolve({
					...result,
					...skippedResult
				});
				return;
			}
			const results = await Promise.all([checklistUpdate, ...separateFields.filter(meta => meta.endpoint !== tasks_v2_const.Endpoint.CheckListSetAutonumbering).map(meta => this.#updateSeparateFields(task, taskBefore, meta))]);
			promise.resolve({
				...result,
				...Object.assign({}, ...results)
			});
		}
		#handleTaskAccessLost(id) {
			this.#cancelChecklistAutonumberingReconcile(id);
			this.#accessLostTaskIds.add(id);
			this.#taskAccessRevisions.set(id, ++this.#accessRevision);
			this.#taskReads.get(id)?.forEach(read => {
				read.invalidated = true;
			});
			this.#rememberAffectedRelations(id);
			this.#removeTaskFromStoreRelations(id);
			void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/delete`, id);
			main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskLostAccess, {
				taskId: id
			});
		}
		getAccessRevision() {
			return this.#accessRevision;
		}
		#confirmTaskRead(id, data, read) {
			if (!read.invalidated && data && this.getStoreTask(id)?.rights?.read) {
				void this.#restoreTaskRelations(id);
			}
		}
		canApplyTaskRead(id, startedAt) {
			return (this.#taskAccessRevisions.get(id) ?? 0) <= startedAt;
		}
		async #restoreTaskRelations(id) {
			const promises = [];
			for (const [key, pair] of this.#pendingRelationRestores.get(id) ?? []) {
				promises.push(this.#queueRelationRestore(id, key, pair));
			}
			await Promise.allSettled(promises);
		}
		async restorePendingRelationsForOwner(ownerId) {
			if (!tasks_v2_lib_idUtils.idUtils.isReal(ownerId) || !this.hasStoreTask(ownerId, false)) {
				return;
			}
			const promises = new Set();
			for (const [id, pairs] of this.#pendingRelationRestores) {
				for (const [key, pair] of pairs) {
					if (pair.ownerId === ownerId) {
						promises.add(this.#queueRelationRestore(id, key, pair, true));
					}
				}
			}
			await Promise.allSettled(promises);
		}
		#queueRelationRestore(id, key, pair, ownerTriggered = false) {
			const generation = this.#taskAccessRevisions.get(id) ?? 0;
			let state = this.#relationRestoreStates.get(key);
			if (state) {
				if (ownerTriggered && (this.#activeRelationRestores.has(key) || state.triggers.has(id))) {
					return state.promise;
				}
				state.triggers.set(id, generation);
				if (ownerTriggered) {
					state.ownerTriggers.add(id);
				} else {
					state.ownerTriggers.delete(id);
				}
			} else {
				state = {
					triggers: new Map([[id, generation]]),
					ownerTriggers: new Set(ownerTriggered ? [id] : []),
					promise: Promise.resolve()
				};
				this.#relationRestoreStates.set(key, state);
				state.promise = Promise.resolve().then(() => this.#drainRelationRestore(key, pair, state));
			}
			return state.promise;
		}
		async #drainRelationRestore(key, pair, state) {
			try {
				await this.#processRelationRestore(key, pair, state);
			} catch {
				this.#relationRestoreStates.delete(key);
				return;
			}
			if (state.triggers.size > 0) {
				await this.#drainRelationRestore(key, pair, state);
				return;
			}
			this.#relationRestoreStates.delete(key);
		}
		async #processRelationRestore(key, pair, state) {
			const services = {
				subTaskIds: tasks_v2_provider_service_relationService.subTasksService,
				relatedTaskIds: tasks_v2_provider_service_relationService.relatedTasksService,
				ganttTaskIds: tasks_v2_provider_service_relationService.ganttService
			};
			const triggers = new Map(state.triggers);
			const ownerTriggers = new Set(state.ownerTriggers);
			state.triggers.clear();
			state.ownerTriggers.clear();
			const hasCurrentTrigger = [...triggers].some(([id, generation]) => {
				return this.#pendingRelationRestores.get(id)?.has(key) && this.canApplyTaskRead(id, generation) && (this.getStoreTask(id)?.rights?.read || ownerTriggers.has(id) && this.getStoreTask(pair.ownerId)?.rights?.read);
			});
			if (hasCurrentTrigger && this.hasStoreTask(pair.ownerId, true)) {
				const startedAt = this.getAccessRevision();
				let applied = false;
				this.#activeRelationRestores.add(key);
				try {
					applied = await services[pair.family].refresh(pair.ownerId);
				} catch {
					applied = false;
				}
				this.#activeRelationRestores.delete(key);
				if (applied) {
					this.#completeRelationRestore(key, pair, triggers, ownerTriggers, startedAt);
				}
			}
		}
		#completeRelationRestore(key, pair, triggers, ownerTriggers, startedAt) {
			for (const [id, generation] of triggers) {
				if (generation > startedAt || !this.canApplyTaskRead(id, generation) || !this.canApplyTaskRead(pair.ownerId, startedAt) || (ownerTriggers.has(id) || !this.getStoreTask(id)?.rights?.read) && !this.getStoreTask(pair.ownerId)?.[pair.family]?.includes(id)) {
					continue;
				}
				const pending = this.#pendingRelationRestores.get(id);
				pending?.delete(key);
				if (pending?.size === 0) {
					this.#pendingRelationRestores.delete(id);
				}
			}
		}
		#rememberAffectedRelations(id) {
			const services = {
				subTaskIds: tasks_v2_provider_service_relationService.subTasksService,
				relatedTaskIds: tasks_v2_provider_service_relationService.relatedTasksService,
				ganttTaskIds: tasks_v2_provider_service_relationService.ganttService
			};
			const pairs = this.#pendingRelationRestores.get(id) ?? new Map();
			for (const task of this.$store.getters[`${tasks_v2_const.Model.Tasks}/getAll`]) {
				for (const family of Object.keys(services)) {
					if (task[family]?.includes(id)) {
						pairs.set(`${task.id}:${family}`, {
							ownerId: task.id,
							family
						});
					}
				}
			}
			this.#pendingRelationRestores.set(id, pairs);
			for (const {
				ownerId,
				family
			} of pairs.values()) {
				services[family].invalidateList(ownerId);
			}
		}
		#removeTaskFromStoreRelations(id) {
			const relations = [['subTaskIds', 'subTaskStatuses', 'containsSubTasks'], ['relatedTaskIds', 'relatedTaskStatuses', 'containsRelatedTasks'], ['ganttTaskIds', 'ganttTaskStatuses', 'containsGanttLinks']];
			for (const task of this.$store.getters[`${tasks_v2_const.Model.Tasks}/getAll`]) {
				const fields = {};
				for (const [idsField, statusesField, containsField] of relations) {
					if (!task[idsField]?.includes(id)) {
						continue;
					}
					const remainingIds = task[idsField].filter(taskId => taskId !== id);
					fields[idsField] = remainingIds;
					fields[containsField] = remainingIds.length > 0;
					if (task[statusesField] && id in task[statusesField]) {
						fields[statusesField] = {
							...task[statusesField]
						};
						delete fields[statusesField][id];
					}
				}
				if (Object.keys(fields).length > 0) {
					this.updateStoreTask(task.id, fields);
				}
			}
			this.#removeTaskGanttLinks(id);
		}
		#removeTaskGanttLinks(id) {
			for (const link of Object.values(this.$store.state[tasks_v2_const.Model.GanttLinks]?.collection ?? {})) {
				if (String(link.taskId) === String(id) || String(link.dependentId) === String(id)) {
					void this.$store.dispatch(`${tasks_v2_const.Model.GanttLinks}/delete`, `${link.taskId}.${link.dependentId}`);
				}
			}
		}
		#getSkippedSeparateResult(task, taskBefore) {
			// The card shows NoRights instead, so the error carries no message to notify about.
			const error = [{
				code: 'access_lost'
			}];
			const result = {};
			separateFields.forEach(meta => {
				const fields = this.#getFilteredFields(task, meta.fields);
				if (!this.hasChanges(taskBefore, fields)) {
					return;
				}
				if (meta.endpoint) {
					result[meta.endpoint] = error;
				}
				if (meta.fields.has('description')) {
					result[tasks_v2_const.Endpoint.TaskDescriptionUpdate] = error;
					result[tasks_v2_const.Endpoint.TaskDescriptionForceUpdate] = error;
				} else if (meta.fields.has('auditorsIds')) {
					result['Task.Stakeholder.Auditor.add'] = error;
					result['Task.Stakeholder.Auditor.delete'] = error;
					result['Task.Audit.watch'] = error;
					result['Task.Audit.unwatch'] = error;
				} else if (meta.fields.has('creator')) {
					result['Task.Stakeholder.Creator.update'] = error;
				} else if (meta.fields.has('crmItemIds')) {
					result[tasks_v2_const.Endpoint.TaskCrmItemSet] = error;
					result[tasks_v2_const.Endpoint.TaskCrmItemAdd] = error;
					result[tasks_v2_const.Endpoint.TaskCrmItemDelete] = error;
				}
			});
			return result;
		}
		#updateTaskFields(task, taskBefore) {
			const fields = this.#getTaskFields(task);
			const hasPendingGroup = !main_core.Type.isUndefined(fields.groupId) && this.#pendingGroupUpdates[taskBefore.id] > 0;
			if (!this.hasChanges(taskBefore, fields) && !hasPendingGroup) {
				return {};
			}
			return this.requestUpdate(tasks_v2_const.Endpoint.TaskUpdate, fields, taskBefore);
		}
		#updateSeparateFields(task, taskBefore, meta) {
			const fields = this.#getFilteredFields(task, meta.fields);
			if (!this.hasChanges(taskBefore, fields)) {
				return {};
			}
			if (meta.service) {
				return meta.service.update(task, taskBefore);
			}
			return this.requestUpdate(meta.endpoint, fields, taskBefore);
		}
		#updateFieldVersions = {};
		#pendingChecklistAutonumberingUpdates = {};
		#checklistAutonumberingUpdates = {};
		#checklistAutonumberingDrains = {};
		#checklistAutonumberingReconciles = new Map();
		#pendingGroupUpdates = {};
		#groupUpdateVersions = {};
		#groupUpdateTails = {};
		#confirmedGroupFields = {};
		getChecklistAutonumberingVersion(id) {
			return this.#updateFieldVersions[id]?.checklistAutonumbering ?? 0;
		}
		reconcileChecklistAutonumbering(id, enabled, isOwnUpdate = true) {
			if (!isOwnUpdate) {
				this.#cancelChecklistAutonumberingReconcile(id);
				return Promise.resolve();
			}
			const task = this.getStoreTask(id);
			if (!task) {
				return Promise.resolve();
			}
			let state = this.#checklistAutonumberingReconciles.get(id);
			if (state) {
				state.generation++;
				state.expected = enabled;
				state.requiresRead ||= task.checklistAutonumbering !== enabled;
				return state.promise;
			}
			if (task.checklistAutonumbering === enabled && !this.#checklistAutonumberingDrains[id]) {
				return Promise.resolve();
			}
			state = {
				generation: 1,
				expected: enabled,
				requiresRead: task.checklistAutonumbering !== enabled,
				promise: Promise.resolve(),
				cancel: new Resolvable()
			};
			this.#checklistAutonumberingReconciles.set(id, state);
			state.promise = Promise.resolve().then(() => this.#reconcileChecklistAutonumbering(id, state));
			return state.promise;
		}
		async #reconcileChecklistAutonumbering(id, state) {
			const startedAt = this.getAccessRevision();
			const isActual = () => this.#checklistAutonumberingReconciles.get(id) === state && this.canApplyTaskRead(id, startedAt) && this.hasStoreTask(id);
			try {
				while (isActual()) {
					while (this.#checklistAutonumberingDrains[id] && isActual()) {
						// eslint-disable-next-line no-await-in-loop -- include writes still waiting in debounce
						await Promise.race([this.#checklistAutonumberingDrains[id], state.cancel]);
					}
					if (!isActual()) {
						return;
					}
					if (!state.requiresRead && this.getStoreTask(id)?.checklistAutonumbering === state.expected) {
						return;
					}
					Object.assign(state, {
						requiresRead: true
					});
					const generation = state.generation;
					const version = this.getChecklistAutonumberingVersion(id);
					const isReadActual = () => isActual() && state.generation === generation && this.getChecklistAutonumberingVersion(id) === version;
					// eslint-disable-next-line no-await-in-loop -- a new pull or local generation needs a fresh snapshot
					await this.#readChecklistAutonumbering(id, isReadActual);
					if (state.generation === generation && this.getChecklistAutonumberingVersion(id) === version) {
						return;
					}
				}
			} catch (error) {
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.TaskGet, error);
				}
			} finally {
				if (this.#checklistAutonumberingReconciles.get(id) === state) {
					this.#checklistAutonumberingReconciles.delete(id);
				}
			}
		}
		async #readChecklistAutonumbering(id, isActual) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskGet, {
					task: {
						id
					}
				});
				if (!isActual()) {
					return;
				}
				if (data?.rights?.read === false) {
					this.deleteStore(id);
				} else if (!main_core.Type.isUndefined(data?.checklistAutonumbering)) {
					this.updateStoreTask(id, {
						checklistAutonumbering: data.checklistAutonumbering
					});
				}
			} catch (error) {
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.TaskGet, error);
				}
			}
		}
		#cancelChecklistAutonumberingReconcile(id) {
			const state = this.#checklistAutonumberingReconciles.get(id);
			this.#checklistAutonumberingReconciles.delete(id);
			state?.cancel.resolve();
		}
		#preserveChecklistAutonumbering(data, id, version, wasPending, isActual = true) {
			if (!main_core.Type.isUndefined(data?.checklistAutonumbering) && (version !== this.getChecklistAutonumberingVersion(id) || wasPending || !isActual || this.#pendingChecklistAutonumberingUpdates[id] > 0)) {
				return {
					...data,
					checklistAutonumbering: this.getStoreTask(id)?.checklistAutonumbering
				};
			}
			return data;
		}
		async #requestChecklistAutonumberingUpdate(taskBefore, fields, version, update) {
			const id = taskBefore.id;
			this.#checklistAutonumberingUpdates[id] ??= {
				confirmed: taskBefore.checklistAutonumbering === true,
				tail: null
			};
			const state = this.#checklistAutonumberingUpdates[id];
			const previous = state.tail;
			const completed = new Resolvable();
			state.tail = completed;
			const startedAt = this.getAccessRevision();
			try {
				if (previous) {
					await previous;
				}
				await update;
				if (!this.canApplyTaskRead(id, startedAt)) {
					return {};
				}
				await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.CheckListSetAutonumbering, {
					task: {
						id,
						checklistAutonumbering: fields.checklistAutonumbering
					}
				});
				state.confirmed = fields.checklistAutonumbering;
				return {};
			} catch (error) {
				if (this.canApplyTaskRead(id, startedAt) && version === this.getChecklistAutonumberingVersion(id)) {
					this.updateStoreTask(id, {
						checklistAutonumbering: state.confirmed
					});
				}
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.CheckListSetAutonumbering, error);
				}
				return {
					[tasks_v2_const.Endpoint.CheckListSetAutonumbering]: error.errors ?? [error]
				};
			} finally {
				completed.resolve();
			}
		}
		#getGroupFields(task) {
			return {
				groupId: task.groupId,
				stageId: task.stageId,
				epicId: task.epicId,
				storyPoints: task.storyPoints,
				canCreateEpic: task.canCreateEpic,
				canUpdateScrumFields: task.canUpdateScrumFields,
				placement: task.placement,
				hasActiveSprint: task.hasActiveSprint
			};
		}
		async requestUpdate(endpoint, fields, taskBefore) {
			const id = taskBefore.id;
			const task = mapModelToDto({
				id,
				...fields
			});
			if (JSON.stringify(task) === JSON.stringify({
				id
			})) {
				return {};
			}
			if (endpoint === tasks_v2_const.Endpoint.TaskUpdate && !main_core.Type.isUndefined(fields.groupId) && this.#pendingGroupUpdates[id] > 0) {
				return this.#requestGroupUpdate(task, fields, taskBefore);
			}
			const startedAt = this.getAccessRevision();
			const checklistVersion = this.getChecklistAutonumberingVersion(id);
			const checklistWasPending = this.#pendingChecklistAutonumberingUpdates[id] > 0;
			try {
				let data = await tasks_v2_lib_apiClient.apiClient.post(endpoint, {
					task
				});
				if (!this.canApplyTaskRead(id, startedAt)) {
					return {};
				}
				if (endpoint === 'Task.Audit.unwatch' && !data) {
					this.deleteStore(id);
					main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TaskAccessRevoked, {
						id
					});
					return {};
				}
				if (endpoint === tasks_v2_const.Endpoint.TaskUpdate && data === null) {
					this.#handleTaskAccessLost(id);
					return {};
				}
				const hasDeadlineLimit = 'maxDeadlineChanges' in fields || 'maxDeadlineChangeDate' in fields;
				data = this.#preserveChecklistAutonumbering(data, id, checklistVersion, checklistWasPending);
				this.extractTask(data, true, null, endpoint === tasks_v2_const.Endpoint.TaskUpdate && hasDeadlineLimit);
				return {};
			} catch (error) {
				if (this.canApplyTaskRead(id, startedAt)) {
					const rollback = {
						...taskBefore
					};
					if (main_core.Type.isUndefined(fields.checklistAutonumbering)) {
						delete rollback.checklistAutonumbering;
					}
					this.updateStoreTask(id, rollback);
				}
				if (!this.#silentErrorMode) {
					console.error(endpoint, error);
				}
				return {
					[endpoint]: error.errors
				};
			}
		}
		async #requestGroupUpdate(task, fields, taskBefore) {
			const id = task.id;
			const startedAt = this.getAccessRevision();
			const fieldVersions = {
				...this.#updateFieldVersions[id]
			};
			const checklistWasPending = this.#pendingChecklistAutonumberingUpdates[id] > 0;
			const version = this.#groupUpdateVersions[id];
			const previous = this.#groupUpdateTails[id];
			const completed = new Resolvable();
			this.#groupUpdateTails[id] = completed;
			try {
				if (previous) {
					await previous;
				}
				if (!this.canApplyTaskRead(id, startedAt)) {
					return {};
				}
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskUpdate, {
					task
				});
				if (!this.canApplyTaskRead(id, startedAt)) {
					return {};
				}
				if (data === null) {
					this.#handleTaskAccessLost(id);
					return {};
				}
				this.#confirmedGroupFields[id] = {
					groupId: fields.groupId,
					stageId: data?.stage?.id ?? fields.stageId ?? 0,
					epicId: 0,
					storyPoints: '',
					canCreateEpic: false,
					canUpdateScrumFields: false,
					placement: 'none',
					hasActiveSprint: false
				};
				if (version === this.#groupUpdateVersions[id]) {
					const hasDeadlineLimit = 'maxDeadlineChanges' in fields || 'maxDeadlineChangeDate' in fields;
					const currentData = this.#preserveChecklistAutonumbering(data, id, fieldVersions.checklistAutonumbering ?? 0, checklistWasPending);
					this.extractTask(currentData, true, null, hasDeadlineLimit);
				}
				return {};
			} catch (error) {
				if (!this.canApplyTaskRead(id, startedAt)) {
					return {
						[tasks_v2_const.Endpoint.TaskUpdate]: error.errors
					};
				}
				const currentTask = this.getStoreTask(id);
				const groupFields = this.#confirmedGroupFields[id];
				const rollback = Object.fromEntries(Object.keys(fields).filter(field => !(field in groupFields) && fieldVersions[field] === this.#updateFieldVersions[id]?.[field] && JSON.stringify(currentTask?.[field]) === JSON.stringify(fields[field])).map(field => [field, taskBefore[field]]));
				if (version === this.#groupUpdateVersions[id]) {
					Object.assign(rollback, groupFields);
				}
				this.updateStoreTask(id, rollback);
				if (!this.#silentErrorMode) {
					console.error(tasks_v2_const.Endpoint.TaskUpdate, error);
				}
				return {
					[tasks_v2_const.Endpoint.TaskUpdate]: error.errors
				};
			} finally {
				completed.resolve();
				if (this.#groupUpdateTails[id] === completed) {
					delete this.#groupUpdateTails[id];
				}
			}
		}
		#getTaskFields(task) {
			return Object.fromEntries(Object.entries(task).filter(([field]) => {
				return Object.values(separateFields).every(({
					fields
				}) => !fields.has(field));
			}));
		}
		#getFilteredFields(fields, filterSet) {
			return Object.fromEntries(Object.entries(fields).filter(([field]) => filterSet.has(field)));
		}

		/**
		 * A template update is rerouted to Template.update, so the task endpoints are absent from its
		 * result and reading them there would count a rejected save as a completed action.
		 */
		isUpdateConfirmed(id, result, endpoints) {
			const keys = tasks_v2_lib_idUtils.idUtils.isTemplate(id) ? [tasks_v2_const.Endpoint.TemplateUpdate] : main_core.Type.isArray(endpoints) ? endpoints : [endpoints];
			return keys.every(endpoint => !result?.[endpoint]?.length);
		}
		hasChanges(task, fields) {
			if (main_core.Type.isObject(task)) {
				return Object.entries(fields).some(([field, value]) => JSON.stringify(task[field]) !== JSON.stringify(value));
			}
			return false;
		}
		async insertStoreTask(task) {
			if (tasks_v2_lib_idUtils.idUtils.isTemplate(task.id)) {
				await tasks_v2_provider_service_templateService.templateService.insertStoreTask(task);
				return;
			}
			await this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/insert`, task);
		}
		updateStoreTask(id, fields) {
			if (this.hasStoreTask(id)) {
				if (!main_core.Type.isUndefined(fields.stageId)) {
					this.#markTaskReadStagesChanged(id);
				}
				void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/update`, {
					id,
					fields
				});
			}
		}
		hasStoreTask(id, withPartiallyLoaded = true) {
			const isPartiallyLoaded = this.$store.getters[`${tasks_v2_const.Model.Tasks}/isPartiallyLoaded`](id);
			return this.getStoreTask(id) !== null && (withPartiallyLoaded || !isPartiallyLoaded);
		}
		getStoreTask(id) {
			const task = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getById`](id);
			return task ? {
				...task
			} : null;
		}
		setSilentErrorMode(silentErrorMode) {
			this.#silentErrorMode = silentErrorMode;
		}
		get $store() {
			return tasks_v2_core.Core.getStore();
		}
	}();
	function Resolvable() {
		const promise = new Promise(resolve => {
			this.resolve = resolve;
		});
		promise.resolve = this.resolve;
		return promise;
	}

	class ReplicateCreator {
		static createDefaultRegularityType() {
			return tasks_v2_const.RegularityType.Schedule;
		}
		static createEmptyReplicateParams() {
			return {
				period: tasks_v2_const.ReplicationPeriod.Daily,
				time: null,
				startDate: null,
				repeatTill: tasks_v2_const.ReplicationRepeatTill.Endless,
				endDate: null,
				times: null,
				nextExecutionTime: null,
				deadlineOffset: null,
				createOffset: null,
				completionDelay: null,
				...ReplicateCreator.createReplicateParamsDaily(),
				...ReplicateCreator.createReplicateParamsWeekly(),
				...ReplicateCreator.createReplicateParamsMonthly(),
				...ReplicateCreator.createReplicateParamsYearly()
			};
		}
		static createReplicateParamsDeadline(data = {}) {
			return {
				createOffset: null,
				...data
			};
		}
		static createDefaultReplicationParamsDeadline() {
			return ReplicateCreator.createReplicateParamsDeadline({
				createOffset: 0
			});
		}
		static createReplicateParamsAfterCompletion(data = {}) {
			return {
				completionDelay: null,
				...data
			};
		}
		static createDefaultReplicationParamsAfterCompletion() {
			return ReplicateCreator.createReplicateParamsAfterCompletion({
				completionDelay: 0
			});
		}
		static createReplicateParamsDaily(data = {}) {
			return {
				dailyMonthInterval: null,
				...data
			};
		}
		static createDefaultReplicationParamsDaily() {
			return ReplicateCreator.createReplicateParamsDaily({});
		}
		static createReplicateParamsWeekly(data = {}) {
			return {
				everyWeek: null,
				weekDays: [],
				...data
			};
		}
		static createDefaultReplicationParamsWeekly() {
			return ReplicateCreator.createReplicateParamsWeekly({});
		}
		static createReplicateParamsMonthly(data = {}) {
			return {
				monthlyData: null,
				monthlyDataNum: null,
				monthlyMonthNum1: null,
				monthlyMonthNum2: null,
				monthlyWeekDay: null,
				monthlyWeekDayNum: null,
				...data
			};
		}
		static createDefaultReplicationParamsMonthly() {
			return ReplicateCreator.createReplicateParamsMonthly({
				monthlyType: tasks_v2_const.ReplicationMonthlyType.Absolute,
				monthlyDayNum: 1
			});
		}
		static createReplicateParamsYearly(data = {}) {
			return {
				yearlyData: null,
				yearlyDayNum: null,
				yearlyMonth1: null,
				yearlyMonth2: null,
				yearlyWeekDay: null,
				yearlyWeekDayNum: null,
				...data
			};
		}
		static createDefaultReplicationParamsYearly() {
			return ReplicateCreator.createReplicateParamsYearly({
				yearlyType: tasks_v2_const.ReplicationYearlyType.Absolute,
				yearlyDayNum: 1,
				yearlyMonth1: 1
			});
		}
	}

	const TaskMappers = {
		mapModelToDto,
		mapDtoToModel,
		mapModelToSliderData,
		mapSliderDataToModel
	};

	exports.ReplicateCreator = ReplicateCreator;
	exports.TaskMappers = TaskMappers;
	exports.taskService = taskService;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Lib, BX.Event, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Component.Fields, BX.Tasks.TaskModel, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service);
//# sourceMappingURL=task-service.bundle.js.map
