import { Event, Runtime, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { type Store } from 'ui.vue3.vuex';

import { Core } from 'tasks.v2.core';
import { EventName, Model, Endpoint } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { taskService, TaskMappers, type TagDto, type TaskDto } from 'tasks.v2.provider.service.task-service';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';
import { checkListService, CopyDraftStatus } from 'tasks.v2.provider.service.check-list-service';
import { fileService } from 'tasks.v2.provider.service.file-service';
import { subTasksService, relatedTasksService } from 'tasks.v2.provider.service.relation-service';
import { userFieldsManager } from 'tasks.v2.component.fields.user-fields';
import { type CheckListModel } from 'tasks.v2.model.check-list';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { mapRights } from './mappers';
import { permissionBuilder } from './mappers/permission-builder';

// An empty member list in the request means "remove every member of this role" on the server, so a member
// field that repeats the state before the edit must not travel: it carries no change, and if the model
// holds an empty list for a role the person never touched, sending it would wipe that role.
const MEMBER_FIELDS = ['responsibleIds', 'accomplicesIds', 'auditorsIds'];

export const templateService = new class
{
	constructor()
	{
		Event.bind(window, 'beforeunload', () => {
			setTimeout(() => {
				const pendingIds = Object.keys(this.#updatePromises);
				pendingIds.forEach((id) => this.#requestUpdate(id));
			});
		});
	}

	async get(id: number): Promise<?TaskModel>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TemplateGet, { templateId: idUtils.unbox(id) });

			if (!data)
			{
				taskService.deleteStore(id);

				return null;
			}

			data.id = id;

			taskService.extractTask({ ...data, rights: mapRights(data.rights) }, false);

			return taskService.getStoreTask(id);
		}
		catch (error)
		{
			taskService.deleteStore(id);

			throw error;
		}
	}

	async getCopy(id: number, tmpId: string): Promise<void>
	{
		const template = await this.get(id);

		if (template.checklist?.length > 0)
		{
			await checkListService.load(id, tmpId);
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
			checklistAutonumbering: template.checklistAutonumbering,
		};

		fields.permissions = permissionBuilder.getPermissions(fields);

		if (Type.isArrayFilled(fields.userFields))
		{
			fields.userFields = userFieldsManager.prepareUserFieldsForTaskFromTemplate(
				fields.userFields,
				Core.getParams().templateUserFieldScheme,
			);
		}

		taskService.updateStoreTask(tmpId, fields);
	}

	async add(template: TaskModel): Promise<[number, ?Error]>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TemplateAdd, {
				template: TaskMappers.mapModelToDto(this.#withoutCheckListCopyDraft(template)),
			});

			data.id = idUtils.boxTemplate(data.id);

			const hasCopyDraft = this.#hasCheckListCopyDraft(template.id);

			if (hasCopyDraft)
			{
				void taskService.insertStoreTask({ ...template, id: data.id });
			}
			else
			{
				taskService.updateStoreTask(template.id, { id: data.id });
			}

			taskService.extractTask({ ...data, rights: mapRights(data.rights) });

			EventEmitter.emit(EventName.TemplateAdded, {
				template: taskService.getStoreTask(data.id),
				initialTemplate: template,
			});

			if (template.parentId)
			{
				subTasksService.addStore(template.parentId, [data.id]);
			}

			await this.#saveAddedTemplateCheckLists(template, data.id, hasCopyDraft);

			if (hasCopyDraft)
			{
				taskService.deleteStore(template.id);
			}

			return [data.id, null];
		}
		catch (error)
		{
			console.error(Endpoint.TemplateAdd, error);

			return [0, new Error(error.errors?.[0]?.message)];
		}
	}

	async #saveAddedTemplateCheckLists(template: TaskModel, templateId: string, hasCopyDraft: boolean): Promise<void>
	{
		if (!(template.checklist?.length > 0))
		{
			return;
		}

		if (hasCopyDraft)
		{
			await this.#copyCheckListDraftToAddedTemplate(template, templateId);

			return;
		}

		checkListService.save(
			templateId,
			this.$store.getters[`${Model.CheckList}/getByIds`](template.checklist),
		).catch(() => {});
	}

	async #copyCheckListDraftToAddedTemplate(template: TaskModel, templateId: string): Promise<void>
	{
		let result = null;

		try
		{
			await this.$store.dispatch(`${Model.Interface}/moveCheckListCopyDraft`, {
				fromTaskId: template.id,
				toTaskId: templateId,
			});

			taskService.updateStoreTask(templateId, { checklist: template.checklist });

			result = await checkListService.sendCopyDraft(templateId, true);
		}
		catch (error)
		{
			console.error(Endpoint.TemplateCheckListCopy, error);
		}

		if (result?.status === CopyDraftStatus.Success)
		{
			return;
		}

		EventEmitter.emit(EventName.CheckListCopyFailed, {
			taskId: templateId,
			tmpTaskId: template.id,
			error: result?.error ?? null,
		});
	}

	#withoutCheckListCopyDraft(template: TaskModel): TaskModel
	{
		if (!(template.checklist?.length > 0) || !this.#hasCheckListCopyDraft(template.id))
		{
			return template;
		}

		const checkLists = this.$store.getters[`${Model.CheckList}/getByIds`](template.checklist);
		const checklist = checkListService
			.excludeCopyDraft(template.id, checkLists)
			.map((item) => item.id)
		;

		return { ...template, checklist };
	}

	#hasCheckListCopyDraft(templateId: TaskId): boolean
	{
		return Boolean(this.$store.getters[`${Model.Interface}/checkListCopyDrafts`]?.[templateId]);
	}

	async copy(template: TaskModel): Promise<void>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TemplateCopy, {
				template: TaskMappers.mapModelToDto({ ...template, id: template.copiedFromId }),
			});

			data.id = idUtils.boxTemplate(data.id);

			taskService.updateStoreTask(template.id, { id: data.id });

			taskService.extractTask({ ...data, rights: mapRights(data.rights) });

			EventEmitter.emit(EventName.TemplateAdded, {
				template: taskService.getStoreTask(data.id),
				initialTemplate: template,
			});

			const checkLists = this.#getCheckListsToSave(template.id, template.checklist);

			if (checkLists.length > 0)
			{
				checkListService.save(data.id, checkLists).catch(() => {});
			}

			return [data.id, null];
		}
		catch (error)
		{
			console.error(Endpoint.TemplateCopy, error);

			return [0, new Error(error.errors?.[0]?.message)];
		}
	}

	#getCheckListsToSave(cardId: TaskId, checklist: ?Array<number | string>): CheckListModel[]
	{
		if (!(checklist?.length > 0))
		{
			return [];
		}

		return checkListService.getCopySnapshot(
			cardId,
			this.$store.getters[`${Model.CheckList}/getByIds`](checklist),
		) ?? [];
	}

	async getTask(templateId: number, taskId: TaskId): Promise<void>
	{
		try
		{
			const data: TaskDto = await apiClient.post(Endpoint.TaskFromTemplateGet, { templateId });
			if (!data)
			{
				this.#resetDraftTemplate(taskId);

				return;
			}

			data.id = taskId;
			data.templateId = templateId;

			const isAdmin = Core.getParams().rights.user.admin;

			if (
				!isAdmin
				&& (
					data.responsible?.id !== Core.getParams().currentUser.id
					|| Type.isArrayFilled(data.multiResponsibles)
				)
			)
			{
				data.creator = Core.getParams().currentUser;
			}

			data.group ??= { id: 0 };
			data.stage ??= { id: 0 };

			const tmpTask = taskService.getStoreTask(taskId);
			if (tmpTask.flowId)
			{
				data.creator = Core.getParams().currentUser;
				data.responsible = Core.getParams().currentUser;
				data.description = tmpTask.description + data.description;
				delete data.multiResponsibles;
				delete data.deadlineTs;
				delete data.group;
			}

			if (Type.isArrayFilled(tmpTask.crmItemIds))
			{
				const uniqueCrmItemIds: Set<number> = new Set(
					[...(tmpTask.crmItemIds || []), ...(data.crmItemIds || [])],
				);
				data.crmItemIds = [...uniqueCrmItemIds];

				const uniqueTags: Set<string> = new Set();
				[...(tmpTask.tags || []), ...(data.tags || [])].forEach((tag: TagDto | string): void => {
					if (Type.isString(tag))
					{
						uniqueTags.add(tag);

						return;
					}

					uniqueTags.add(tag.name);
				});

				data.tags = [...uniqueTags].map((tag: string): TagDto => ({ name: tag }));
			}

			if (Type.isArrayFilled(data.userFields))
			{
				data.userFields = userFieldsManager.prepareUserFieldsForTaskFromTemplate(
					data.userFields,
					Core.getParams().taskUserFieldScheme,
				);
			}

			data.replicate = false;
			data.replicateParams = null;

			taskService.extractTask(data, false);

			if (data.checklist?.length > 0)
			{
				await checkListService.load(taskId);
			}
		}
		catch (error)
		{
			console.error(Endpoint.TaskFromTemplateGet, error);

			if (error?.errors?.[0]?.code === 'access_denied')
			{
				this.#resetDraftTemplate(taskId);
			}
		}
	}

	#resetDraftTemplate(taskId: TaskId): void
	{
		taskService.updateStoreTask(taskId, { templateId: 0 });
	}

	async addTask(templateId: number, task: TaskModel, withSubTasks: boolean, view: boolean): Promise<[number, ?Error]>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TaskFromTemplateAdd, {
				template: { id: templateId },
				task: TaskMappers.mapModelToDto(task),
				withSubTasks,
				view,
			});

			data.templateId = 0;

			await taskService.onAfterTaskAdded(task, data);

			if (Type.isArrayFilled(data.files))
			{
				fileService.get(data.id).loadFilesFromData(data.files);
			}

			return [data.id, null];
		}
		catch (error)
		{
			console.error(Endpoint.TaskFromTemplateAdd, error);

			const [firstError] = error.errors ?? [];
			const resultError = new Error(firstError?.message);
			resultError.code = firstError?.code;

			return [0, resultError];
		}
	}

	async addFromExistingTask(taskId: number): Promise<[number, ?Error]>
	{
		return this.#addTemplate(Endpoint.TemplateAddFromExistingTask, { task: { id: taskId } });
	}

	async addFromTaskEntity(task: TaskModel): Promise<[number, ?Error]>
	{
		const [id, error] = await this.#addTemplate(
			Endpoint.TemplateAddFromTaskEntity,
			{ task: TaskMappers.mapModelToDto(task) },
		);

		if (!error)
		{
			const checkLists = this.#getCheckListsToSave(task.id, task.checklist);

			if (checkLists.length > 0)
			{
				void checkListService.save(id, checkLists);
			}
		}

		return [id, error];
	}

	async #addTemplate(endpoint: string, payload: TaskModel): Promise<[number, ?Error]>
	{
		try
		{
			const data = await apiClient.post(endpoint, payload);

			data.id = idUtils.boxTemplate(data.id);

			taskService.extractTask({ ...data, rights: mapRights(data.rights) });

			EventEmitter.emit(EventName.TemplateAdded, {
				template: taskService.getStoreTask(data.id),
				initialTemplate: null,
			});

			if (data.containsRelatedTasks)
			{
				void relatedTasksService.list(data.id, true);
			}

			return [data.id, null];
		}
		catch (error)
		{
			console.error(endpoint, error);

			return [0, new Error(error.errors?.[0]?.message)];
		}
	}

	async update(id: string, fields: TaskModel): Promise<void>
	{
		const templateBefore = taskService.getStoreTask(id);

		taskService.updateStoreTask(id, fields);

		if (!idUtils.isReal(id))
		{
			return {};
		}

		if (taskService.hasChanges(templateBefore, fields))
		{
			EventEmitter.emit(EventName.TemplateBeforeUpdate, {
				template: taskService.getStoreTask(id),
				fields: { id, ...fields },
			});
		}

		return this.#updateDebounced(id, fields, templateBefore);
	}

	async delete(id: string): Promise<void>
	{
		const templateBeforeDelete = taskService.getStoreTask(id);

		await taskService.deleteStore(id);

		if (!idUtils.isReal(id))
		{
			return;
		}

		const templateId = idUtils.unbox(id);

		try
		{
			await apiClient.post(Endpoint.TemplateDelete, { templateId });

			EventEmitter.emit(EventName.TemplateDeleted, { id: templateId });
		}
		catch (error)
		{
			await taskService.insertStoreTask(templateBeforeDelete);

			console.error(Endpoint.TemplateDelete, error);
		}
	}

	async insertStoreTask(task: TaskModel): Promise<void>
	{
		await this.$store.dispatch(`${Model.Tasks}/insert`, {
			...task,
			permissions: [],
		});
	}

	#updateFields: { [id: string]: TaskModel } = {};
	#updateTaskBefore: { [id: string]: TaskModel } = {};
	#updatePromises: { [id: string]: Resolvable } = {};
	#updateServerTaskDebounced: { [id: string]: Function } = {};

	#updateDebounced(id: string, fields: TaskModel, templateBefore: TaskModel): Promise<void>
	{
		this.#updateFields[id] = { ...this.#updateFields[id], ...fields };
		this.#updateTaskBefore[id] ??= templateBefore;
		this.#updatePromises[id] ??= new Resolvable();
		this.#updateServerTaskDebounced[id] ??= Runtime.debounce(this.#requestUpdate, 500, this);
		this.#updateServerTaskDebounced[id](id);

		return this.#updatePromises[id];
	}

	async #requestUpdate(id: string): Promise<void>
	{
		const fields = this.#updateFields[id];
		delete this.#updateFields[id];

		const templateBefore = this.#updateTaskBefore[id];
		delete this.#updateTaskBefore[id];

		const promise = this.#updatePromises[id];
		delete this.#updatePromises[id];

		const templateId = idUtils.unbox(id);
		const fieldsToSend = { ...this.#dropUnchangedMemberFields(fields, templateBefore) };
		if (Type.isNull(fieldsToSend.deadlineAfter))
		{
			fieldsToSend.deadlineAfter = 0;
		}

		try
		{
			await apiClient.post(
				Endpoint.TemplateUpdate,
				{ template: TaskMappers.mapModelToDto({ id: templateId, ...fieldsToSend }) },
			);

			promise.resolve({});
		}
		catch (error)
		{
			taskService.updateStoreTask(id, templateBefore);

			console.error(Endpoint.TemplateUpdate, error);

			promise.resolve({
				[Endpoint.TemplateUpdate]: error.errors,
			});
		}
	}

	#dropUnchangedMemberFields(fields: TaskModel, templateBefore: ?TaskModel): TaskModel
	{
		if (!Type.isPlainObject(templateBefore))
		{
			return fields;
		}

		const fieldsToSend = { ...fields };

		MEMBER_FIELDS.forEach((field: string) => {
			if (Type.isArray(fieldsToSend[field]) && this.#isSameMemberList(fieldsToSend[field], templateBefore[field]))
			{
				delete fieldsToSend[field];
			}
		});

		return fieldsToSend;
	}

	#isSameMemberList(left: number[], right: ?number[]): boolean
	{
		if (!Type.isArray(right) || left.length !== right.length)
		{
			return false;
		}

		const sortById = (a: number, b: number): number => a - b;
		const sortedLeft = left.map(Number).sort(sortById);
		const sortedRight = right.map(Number).sort(sortById);

		return sortedLeft.every((id: number, index: number) => id === sortedRight[index]);
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}();

function Resolvable(): Promise
{
	const promise = new Promise((resolve) => {
		this.resolve = resolve;
	});

	promise.resolve = this.resolve;

	return promise;
}
