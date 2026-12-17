/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, main_core, tasks_v2_core, tasks_v2_const, tasks_v2_lib_idUtils, main_core_events, tasks_v2_lib_apiClient, tasks_v2_provider_service_taskService, tasks_v2_provider_service_checkListService, tasks_v2_provider_service_fileService, tasks_v2_provider_service_relationService, tasks_v2_component_fields_userFields) {
	'use strict';

	const permissionBuilder = new class {
		getPermissions(task) {
			const currentUserId = tasks_v2_core.Core.getParams().currentUser.id;
			const permissions = (task.permissions ?? []).map(p => ({
				...p
			}));
			const creatorId = task.creator?.id;
			if (!tasks_v2_lib_idUtils.idUtils.isReal(task.id)) {
				this.#grantUser(currentUserId, permissions);
				if (creatorId !== null && creatorId !== undefined && creatorId !== currentUserId && task.creator?.isDeleted !== true) {
					this.#grantUser(creatorId, permissions);
				}
			}
			return permissions;
		}
		buildFromItem(item) {
			const entityId = item.getId();
			let entityType = item.getEntityId();
			if ([tasks_v2_const.EntitySelectorEntity.Group, tasks_v2_const.EntitySelectorEntity.Project].includes(entityType)) {
				entityType = tasks_v2_const.EntitySelectorEntity.Group;
			}
			return {
				id: this.buildId(entityType, entityId),
				entityType,
				entityId,
				title: item.getTitle(),
				image: item.getAvatar(),
				permission: tasks_v2_const.PermissionType.Full
			};
		}
		buildItemId(permission) {
			const mainDepartmentId = tasks_v2_core.Core.getParams().mainDepartmentUfId;
			let type = permission.entityType;
			let id = permission.entityId;
			if (type === tasks_v2_const.EntitySelectorEntity.Group) {
				type = tasks_v2_const.EntitySelectorEntity.Project;
			}
			if (type === tasks_v2_const.EntitySelectorEntity.Department && permission.entityId === mainDepartmentId) {
				type = tasks_v2_const.EntitySelectorEntity.MetaUser;
				id = tasks_v2_const.EntitySelectorEntity.AllUser;
			}
			return [type, id];
		}
		buildId(entityType, entityId) {
			return `${entityType}:${entityId}`;
		}
		#grantUser(userId, permissions) {
			if (!this.#userGranted(userId, permissions)) {
				permissions.push(this.#buildUser(userId));
			}
			return permissions;
		}
		#userGranted(userId, permissions) {
			return permissions.find(it => it.entityType === tasks_v2_const.EntitySelectorEntity.User && it.entityId === userId);
		}
		#buildUser(userId) {
			const user = tasks_v2_core.Core.getStore().getters[`${tasks_v2_const.Model.Users}/getById`](userId);
			return {
				id: this.buildId(tasks_v2_const.EntitySelectorEntity.User, user.id),
				entityType: tasks_v2_const.EntitySelectorEntity.User,
				entityId: user.id,
				title: user.name,
				image: user.image,
				permission: tasks_v2_const.PermissionType.Full
			};
		}
	}();

	const mapPermissionDtoToModel = dto => ({
		id: permissionBuilder.buildId(dto.accessEntity.type, dto.accessEntity.id),
		entityId: dto.accessEntity.id,
		entityType: dto.accessEntity.type,
		title: dto.accessEntity.name,
		image: dto.accessEntity?.image?.src,
		permission: dto.permissionId
	});
	const mapPermissionModelToDto = permission => ({
		accessEntity: {
			id: permission.entityId,
			type: permission.entityType
		},
		permissionId: permission.permission
	});
	const mapRights = ({
		read,
		edit,
		remove,
		create
	}) => ({
		read,
		edit,
		remove,
		create,
		complete: edit,
		approve: edit,
		disapprove: edit,
		start: edit,
		take: edit,
		delegate: edit,
		defer: edit,
		renew: edit,
		deadline: edit,
		datePlan: edit,
		changeDirector: edit,
		changeResponsible: edit,
		changeAccomplices: edit,
		pause: edit,
		timeTracking: edit,
		rate: edit,
		changeStatus: edit,
		reminder: edit,
		addAuditors: edit,
		elapsedTime: edit,
		favorite: edit,
		checklistAdd: edit,
		checklistEdit: edit,
		checklistSave: edit,
		checklistToggle: edit,
		automate: edit,
		resultEdit: edit,
		completeResult: edit,
		removeResult: edit,
		resultRead: edit,
		admin: edit,
		watch: edit,
		mute: edit,
		createSubtask: edit,
		copy: edit,
		createFromTemplate: edit,
		saveAsTemplate: edit,
		attachFile: edit,
		detachFile: edit,
		detachParent: edit,
		detachRelated: edit,
		changeDependence: edit,
		createGanttDependence: edit,
		sort: edit
	});
	const mapDtoToTaskDto = templateDto => ({
		title: templateDto.title,
		responsibleCollection: templateDto.responsibleCollection,
		deadlineTs: mapValue(templateDto.deadlineAfter, ceilTs(Date.now() + templateDto.deadlineAfter * 1000) / 1000),
		matchesWorkTime: templateDto.matchesWorkTime,
		subTaskIds: templateDto.subTemplateIds
	});
	const step = 60 * 1000;
	const ceilTs = timestamp => Math.ceil(timestamp / step) * step;
	const mapValue = (value, mapped) => main_core.Type.isNil(value) ? value : mapped;

	// An empty member list in the request means "remove every member of this role" on the server, so a member
	// field that repeats the state before the edit must not travel: it carries no change, and if the model
	// holds an empty list for a role the person never touched, sending it would wipe that role.
	const MEMBER_FIELDS = ['responsibleIds', 'accomplicesIds', 'auditorsIds'];
	const templateService = new class {
		constructor() {
			main_core.Event.bind(window, 'beforeunload', () => {
				setTimeout(() => {
					const pendingIds = Object.keys(this.#updatePromises);
					pendingIds.forEach(id => this.#requestUpdate(id));
				});
			});
		}
		async get(id) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateGet, {
					templateId: tasks_v2_lib_idUtils.idUtils.unbox(id)
				});
				if (!data) {
					tasks_v2_provider_service_taskService.taskService.deleteStore(id);
					return null;
				}
				data.id = id;
				tasks_v2_provider_service_taskService.taskService.extractTask({
					...data,
					rights: mapRights(data.rights)
				}, false);
				return tasks_v2_provider_service_taskService.taskService.getStoreTask(id);
			} catch (error) {
				tasks_v2_provider_service_taskService.taskService.deleteStore(id);
				throw error;
			}
		}
		async getCopy(id, tmpId) {
			const template = await this.get(id);
			if (template.checklist?.length > 0) {
				await tasks_v2_provider_service_checkListService.checkListService.load(id, tmpId);
			}
			const fields = {
				title: template.title,
				description: template.description,
				creator: template.creator,
				responsibleIds: template.isForNewUser ? [0] : template.responsibleIds,
				deadlineAfter: template.deadlineAfter,
				needsControl: template.needsControl,
				startDatePlanAfter: template.startDatePlanAfter,
				endDatePlanAfter: template.endDatePlanAfter,
				fileIds: template.fileIds,
				groupId: template.groupId,
				isImportant: template.isImportant,
				accomplicesIds: template.accomplicesIds,
				auditorsIds: template.auditorsIds,
				parentId: template.parentId,
				allowsChangeDeadline: template.allowsChangeDeadline,
				matchesWorkTime: template.matchesWorkTime,
				tags: template.tags,
				crmItemIds: template.crmItemIds,
				containsRelatedTasks: template.containsRelatedTasks,
				relatedTaskIds: template.relatedTaskIds,
				allowsTimeTracking: template.allowsTimeTracking,
				estimatedTime: template.estimatedTime,
				permissions: [],
				userFields: template.userFields,
				isForNewUser: template.isForNewUser,
				replicate: template.replicate,
				replicateParams: template.replicateParams,
				requireResult: template.requireResult,
				checklistAutonumbering: template.checklistAutonumbering
			};
			fields.permissions = permissionBuilder.getPermissions(fields);
			if (main_core.Type.isArrayFilled(fields.userFields)) {
				fields.userFields = tasks_v2_component_fields_userFields.userFieldsManager.prepareUserFieldsForTaskFromTemplate(fields.userFields, tasks_v2_core.Core.getParams().templateUserFieldScheme);
			}
			tasks_v2_provider_service_taskService.taskService.updateStoreTask(tmpId, fields);
		}
		async add(template) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateAdd, {
					template: tasks_v2_provider_service_taskService.TaskMappers.mapModelToDto(this.#withoutCheckListCopyDraft(template))
				});
				data.id = tasks_v2_lib_idUtils.idUtils.boxTemplate(data.id);
				const hasCopyDraft = this.#hasCheckListCopyDraft(template.id);
				if (hasCopyDraft) {
					void tasks_v2_provider_service_taskService.taskService.insertStoreTask({
						...template,
						id: data.id
					});
				} else {
					tasks_v2_provider_service_taskService.taskService.updateStoreTask(template.id, {
						id: data.id
					});
				}
				tasks_v2_provider_service_taskService.taskService.extractTask({
					...data,
					rights: mapRights(data.rights)
				});
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TemplateAdded, {
					template: tasks_v2_provider_service_taskService.taskService.getStoreTask(data.id),
					initialTemplate: template
				});
				if (template.parentId) {
					tasks_v2_provider_service_relationService.subTasksService.addStore(template.parentId, [data.id]);
				}
				await this.#saveAddedTemplateCheckLists(template, data.id, hasCopyDraft);
				if (hasCopyDraft) {
					tasks_v2_provider_service_taskService.taskService.deleteStore(template.id);
				}
				return [data.id, null];
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TemplateAdd, error);
				return [0, new Error(error.errors?.[0]?.message)];
			}
		}
		async #saveAddedTemplateCheckLists(template, templateId, hasCopyDraft) {
			if (!(template.checklist?.length > 0)) {
				return;
			}
			if (hasCopyDraft) {
				await this.#copyCheckListDraftToAddedTemplate(template, templateId);
				return;
			}
			tasks_v2_provider_service_checkListService.checkListService.save(templateId, this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](template.checklist)).catch(() => {});
		}
		async #copyCheckListDraftToAddedTemplate(template, templateId) {
			let result = null;
			try {
				await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/moveCheckListCopyDraft`, {
					fromTaskId: template.id,
					toTaskId: templateId
				});
				tasks_v2_provider_service_taskService.taskService.updateStoreTask(templateId, {
					checklist: template.checklist
				});
				result = await tasks_v2_provider_service_checkListService.checkListService.sendCopyDraft(templateId, true);
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TemplateCheckListCopy, error);
			}
			if (result?.status === tasks_v2_provider_service_checkListService.CopyDraftStatus.Success) {
				return;
			}
			main_core_events.EventEmitter.emit(tasks_v2_const.EventName.CheckListCopyFailed, {
				taskId: templateId,
				tmpTaskId: template.id,
				error: result?.error ?? null
			});
		}
		#withoutCheckListCopyDraft(template) {
			if (!(template.checklist?.length > 0) || !this.#hasCheckListCopyDraft(template.id)) {
				return template;
			}
			const checkLists = this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](template.checklist);
			const checklist = tasks_v2_provider_service_checkListService.checkListService.excludeCopyDraft(template.id, checkLists).map(item => item.id);
			return {
				...template,
				checklist
			};
		}
		#hasCheckListCopyDraft(templateId) {
			return Boolean(this.$store.getters[`${tasks_v2_const.Model.Interface}/checkListCopyDrafts`]?.[templateId]);
		}
		async copy(template) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateCopy, {
					template: tasks_v2_provider_service_taskService.TaskMappers.mapModelToDto({
						...template,
						id: template.copiedFromId
					})
				});
				data.id = tasks_v2_lib_idUtils.idUtils.boxTemplate(data.id);
				tasks_v2_provider_service_taskService.taskService.updateStoreTask(template.id, {
					id: data.id
				});
				tasks_v2_provider_service_taskService.taskService.extractTask({
					...data,
					rights: mapRights(data.rights)
				});
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TemplateAdded, {
					template: tasks_v2_provider_service_taskService.taskService.getStoreTask(data.id),
					initialTemplate: template
				});
				const checkLists = this.#getCheckListsToSave(template.id, template.checklist);
				if (checkLists.length > 0) {
					tasks_v2_provider_service_checkListService.checkListService.save(data.id, checkLists).catch(() => {});
				}
				return [data.id, null];
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TemplateCopy, error);
				return [0, new Error(error.errors?.[0]?.message)];
			}
		}
		#getCheckListsToSave(cardId, checklist) {
			if (!(checklist?.length > 0)) {
				return [];
			}
			return tasks_v2_provider_service_checkListService.checkListService.getCopySnapshot(cardId, this.$store.getters[`${tasks_v2_const.Model.CheckList}/getByIds`](checklist)) ?? [];
		}
		async getTask(templateId, taskId) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskFromTemplateGet, {
					templateId
				});
				if (!data) {
					this.#resetDraftTemplate(taskId);
					return;
				}
				data.id = taskId;
				data.templateId = templateId;
				const isAdmin = tasks_v2_core.Core.getParams().rights.user.admin;
				if (!isAdmin && (data.responsible?.id !== tasks_v2_core.Core.getParams().currentUser.id || main_core.Type.isArrayFilled(data.multiResponsibles))) {
					data.creator = tasks_v2_core.Core.getParams().currentUser;
				}
				data.group ??= {
					id: 0
				};
				data.stage ??= {
					id: 0
				};
				const tmpTask = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
				if (tmpTask.flowId) {
					data.creator = tasks_v2_core.Core.getParams().currentUser;
					data.responsible = tasks_v2_core.Core.getParams().currentUser;
					data.description = tmpTask.description + data.description;
					delete data.multiResponsibles;
					delete data.deadlineTs;
					delete data.group;
				}
				if (main_core.Type.isArrayFilled(tmpTask.crmItemIds)) {
					const uniqueCrmItemIds = new Set([...(tmpTask.crmItemIds || []), ...(data.crmItemIds || [])]);
					data.crmItemIds = [...uniqueCrmItemIds];
					const uniqueTags = new Set();
					[...(tmpTask.tags || []), ...(data.tags || [])].forEach(tag => {
						if (main_core.Type.isString(tag)) {
							uniqueTags.add(tag);
							return;
						}
						uniqueTags.add(tag.name);
					});
					data.tags = [...uniqueTags].map(tag => ({
						name: tag
					}));
				}
				if (main_core.Type.isArrayFilled(data.userFields)) {
					data.userFields = tasks_v2_component_fields_userFields.userFieldsManager.prepareUserFieldsForTaskFromTemplate(data.userFields, tasks_v2_core.Core.getParams().taskUserFieldScheme);
				}
				data.replicate = false;
				data.replicateParams = null;
				tasks_v2_provider_service_taskService.taskService.extractTask(data, false);
				if (data.checklist?.length > 0) {
					await tasks_v2_provider_service_checkListService.checkListService.load(taskId);
				}
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskFromTemplateGet, error);
				if (error?.errors?.[0]?.code === 'access_denied') {
					this.#resetDraftTemplate(taskId);
				}
			}
		}
		#resetDraftTemplate(taskId) {
			tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
				templateId: 0
			});
		}
		async addTask(templateId, task, withSubTasks, view) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskFromTemplateAdd, {
					template: {
						id: templateId
					},
					task: tasks_v2_provider_service_taskService.TaskMappers.mapModelToDto(task),
					withSubTasks,
					view
				});
				data.templateId = 0;
				await tasks_v2_provider_service_taskService.taskService.onAfterTaskAdded(task, data);
				if (main_core.Type.isArrayFilled(data.files)) {
					tasks_v2_provider_service_fileService.fileService.get(data.id).loadFilesFromData(data.files);
				}
				return [data.id, null];
			} catch (error) {
				console.error(tasks_v2_const.Endpoint.TaskFromTemplateAdd, error);
				const [firstError] = error.errors ?? [];
				const resultError = new Error(firstError?.message);
				resultError.code = firstError?.code;
				return [0, resultError];
			}
		}
		async addFromExistingTask(taskId) {
			return this.#addTemplate(tasks_v2_const.Endpoint.TemplateAddFromExistingTask, {
				task: {
					id: taskId
				}
			});
		}
		async addFromTaskEntity(task) {
			const [id, error] = await this.#addTemplate(tasks_v2_const.Endpoint.TemplateAddFromTaskEntity, {
				task: tasks_v2_provider_service_taskService.TaskMappers.mapModelToDto(task)
			});
			if (!error) {
				const checkLists = this.#getCheckListsToSave(task.id, task.checklist);
				if (checkLists.length > 0) {
					void tasks_v2_provider_service_checkListService.checkListService.save(id, checkLists);
				}
			}
			return [id, error];
		}
		async #addTemplate(endpoint, payload) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(endpoint, payload);
				data.id = tasks_v2_lib_idUtils.idUtils.boxTemplate(data.id);
				tasks_v2_provider_service_taskService.taskService.extractTask({
					...data,
					rights: mapRights(data.rights)
				});
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TemplateAdded, {
					template: tasks_v2_provider_service_taskService.taskService.getStoreTask(data.id),
					initialTemplate: null
				});
				if (data.containsRelatedTasks) {
					void tasks_v2_provider_service_relationService.relatedTasksService.list(data.id, true);
				}
				return [data.id, null];
			} catch (error) {
				console.error(endpoint, error);
				return [0, new Error(error.errors?.[0]?.message)];
			}
		}
		async update(id, fields) {
			const templateBefore = tasks_v2_provider_service_taskService.taskService.getStoreTask(id);
			tasks_v2_provider_service_taskService.taskService.updateStoreTask(id, fields);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(id)) {
				return {};
			}
			if (tasks_v2_provider_service_taskService.taskService.hasChanges(templateBefore, fields)) {
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TemplateBeforeUpdate, {
					template: tasks_v2_provider_service_taskService.taskService.getStoreTask(id),
					fields: {
						id,
						...fields
					}
				});
			}
			return this.#updateDebounced(id, fields, templateBefore);
		}
		async delete(id) {
			const templateBeforeDelete = tasks_v2_provider_service_taskService.taskService.getStoreTask(id);
			await tasks_v2_provider_service_taskService.taskService.deleteStore(id);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(id)) {
				return;
			}
			const templateId = tasks_v2_lib_idUtils.idUtils.unbox(id);
			try {
				await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateDelete, {
					templateId
				});
				main_core_events.EventEmitter.emit(tasks_v2_const.EventName.TemplateDeleted, {
					id: templateId
				});
			} catch (error) {
				await tasks_v2_provider_service_taskService.taskService.insertStoreTask(templateBeforeDelete);
				console.error(tasks_v2_const.Endpoint.TemplateDelete, error);
			}
		}
		async insertStoreTask(task) {
			await this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/insert`, {
				...task,
				permissions: []
			});
		}
		#updateFields = {};
		#updateTaskBefore = {};
		#updatePromises = {};
		#updateServerTaskDebounced = {};
		#updateDebounced(id, fields, templateBefore) {
			this.#updateFields[id] = {
				...this.#updateFields[id],
				...fields
			};
			this.#updateTaskBefore[id] ??= templateBefore;
			this.#updatePromises[id] ??= new Resolvable();
			this.#updateServerTaskDebounced[id] ??= main_core.Runtime.debounce(this.#requestUpdate, 500, this);
			this.#updateServerTaskDebounced[id](id);
			return this.#updatePromises[id];
		}
		async #requestUpdate(id) {
			const fields = this.#updateFields[id];
			delete this.#updateFields[id];
			const templateBefore = this.#updateTaskBefore[id];
			delete this.#updateTaskBefore[id];
			const promise = this.#updatePromises[id];
			delete this.#updatePromises[id];
			const templateId = tasks_v2_lib_idUtils.idUtils.unbox(id);
			const fieldsToSend = {
				...this.#dropUnchangedMemberFields(fields, templateBefore)
			};
			if (main_core.Type.isNull(fieldsToSend.deadlineAfter)) {
				fieldsToSend.deadlineAfter = 0;
			}
			try {
				await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateUpdate, {
					template: tasks_v2_provider_service_taskService.TaskMappers.mapModelToDto({
						id: templateId,
						...fieldsToSend
					})
				});
				promise.resolve({});
			} catch (error) {
				tasks_v2_provider_service_taskService.taskService.updateStoreTask(id, templateBefore);
				console.error(tasks_v2_const.Endpoint.TemplateUpdate, error);
				promise.resolve({
					[tasks_v2_const.Endpoint.TemplateUpdate]: error.errors
				});
			}
		}
		#dropUnchangedMemberFields(fields, templateBefore) {
			if (!main_core.Type.isPlainObject(templateBefore)) {
				return fields;
			}
			const fieldsToSend = {
				...fields
			};
			MEMBER_FIELDS.forEach(field => {
				if (main_core.Type.isArray(fieldsToSend[field]) && this.#isSameMemberList(fieldsToSend[field], templateBefore[field])) {
					delete fieldsToSend[field];
				}
			});
			return fieldsToSend;
		}
		#isSameMemberList(left, right) {
			if (!main_core.Type.isArray(right) || left.length !== right.length) {
				return false;
			}
			const sortById = (a, b) => a - b;
			const sortedLeft = left.map(Number).sort(sortById);
			const sortedRight = right.map(Number).sort(sortById);
			return sortedLeft.every((id, index) => id === sortedRight[index]);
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

	const TemplateMappers = {
		mapPermissionDtoToModel,
		mapPermissionModelToDto,
		mapDtoToTaskDto,
		mapRights
	};

	exports.TemplateMappers = TemplateMappers;
	exports.permissionBuilder = permissionBuilder;
	exports.templateService = templateService;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Event, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Component.Fields);
//# sourceMappingURL=template-service.bundle.js.map
