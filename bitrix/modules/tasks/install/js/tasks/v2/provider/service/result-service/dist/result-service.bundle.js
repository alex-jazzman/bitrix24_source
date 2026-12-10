/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, main_core, tasks_v2_provider_service_userService, tasks_v2_core, tasks_v2_const, tasks_v2_lib_idUtils, tasks_v2_lib_apiClient, tasks_v2_provider_service_taskService, tasks_v2_provider_service_fileService, tasks_v2_component_entityText, tasks_v2_provider_service_resultMessageService) {
	'use strict';

	function mapDtoToModel(resultDto) {
		return {
			id: resultDto.id,
			taskId: resultDto.taskId,
			text: main_core.Text.decode(resultDto.text),
			author: resultDto.author ? tasks_v2_provider_service_userService.UserMappers.mapDtoToModel(resultDto.author) : null,
			createdAtTs: resultDto.createdAtTs * 1000,
			updatedAtTs: resultDto.updatedAtTs * 1000,
			status: resultDto.status,
			fileIds: resultDto.fileIds,
			previewId: resultDto.previewId,
			rights: resultDto.rights,
			files: resultDto.files,
			archiveLink: resultDto.archiveLink
		};
	}
	function mapModelToDto(result) {
		return {
			id: result.id,
			taskId: result.taskId,
			text: result.text,
			author: result.author.id,
			status: result.status,
			fileIds: result.fileIds,
			previewId: result.previewId
		};
	}

	const limit = tasks_v2_const.Limit.Results;
	const ResultLoadOutcome = Object.freeze({
		Inserted: 'inserted',
		Discarded: 'discarded',
		Unavailable: 'unavailable'
	});
	class ResultService {
		#loadMissingRequests = new Map();
		async get(id) {
			const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultGet, {
				result: {
					id
				}
			});
			await this.#addResultToStore(data);
		}
		async tail(taskId, withMap = true) {
			const size = limit;
			const page = 1;
			const {
				results,
				map
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultTail, {
				taskId,
				withMap,
				navigation: {
					size,
					page
				}
			});
			for (const result of results) {
				// eslint-disable-next-line no-await-in-loop
				await this.#addResultToStore(result);
			}
			if (withMap) {
				const ids = Object.keys(map).map(it => parseInt(it, 10)).reverse();
				if (this.#hasStore()) {
					void tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
						results: ids,
						resultsMessageMap: map
					});
				}
			}
		}
		async getAll(taskId) {
			const {
				results
			} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultGetAll, {
				taskId,
				withMap: false
			});
			for (const result of results) {
				// eslint-disable-next-line no-await-in-loop
				await this.#addResultToStore(result);
			}
		}
		loadMissing(id) {
			if (!this.#hasStore() || this.hasStoreResult(id)) {
				return Promise.resolve(ResultLoadOutcome.Discarded);
			}
			const pendingRequest = this.#loadMissingRequests.get(id);
			if (pendingRequest) {
				return pendingRequest;
			}
			const request = tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultGet, {
				result: {
					id
				}
			}).then(data => this.#applyMissingResult(id, data)).catch(error => {
				console.error('ResultService.loadMissing error', error);
				return ResultLoadOutcome.Unavailable;
			}).finally(() => {
				if (this.#loadMissingRequests.get(id) === request) {
					this.#loadMissingRequests.delete(id);
				}
			});
			this.#loadMissingRequests.set(id, request);
			return request;
		}

		// Synchronous on purpose: nothing may change the store between the checks and the editor setup
		#applyMissingResult(id, data) {
			if (!data) {
				return ResultLoadOutcome.Unavailable;
			}
			if (this.hasStoreResult(id) || !tasks_v2_provider_service_taskService.taskService.getStoreTask(data.taskId)?.results?.includes(id)) {
				return ResultLoadOutcome.Discarded;
			}
			const result = mapDtoToModel(data);
			void this.$store.dispatch(`${tasks_v2_const.Model.Results}/insert`, result);
			if (main_core.Type.isArrayFilled(result.files)) {
				tasks_v2_provider_service_fileService.fileService.get(id, tasks_v2_provider_service_fileService.EntityTypes.Result).loadFilesFromData(result.files);
			}
			tasks_v2_component_entityText.entityTextEditor.get(id, tasks_v2_component_entityText.EntityTextTypes.Result, {
				content: result.text,
				blockSpaceInline: 'var(--ui-space-stack-xl)'
			});
			return ResultLoadOutcome.Inserted;
		}
		async save(taskId, results, skipNotification = false) {
			const resultsToAdd = results.map(result => {
				return mapModelToDto({
					...result,
					taskId
				});
			});
			const tempIds = resultsToAdd.map(result => result.id);
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultAdd, {
					results: resultsToAdd,
					skipNotification
				});
				for (const result of data) {
					const index = data.indexOf(result);
					const tempId = tempIds[index];

					// eslint-disable-next-line no-await-in-loop
					await this.#handleResultAfterAdd(taskId, tempId, result);
				}
			} catch (error) {
				console.error('ResultService.save error', error);
				tempIds.forEach(tempId => {
					this.deleteResultFromTask(taskId, tempId);
					void this.deleteStoreResult(tempId);
				});
			}
		}
		async add(taskId, result) {
			const tempId = result.id;
			try {
				await this.updateStoreResult(tempId, result);
				this.addResultToTask(taskId, tempId);
				if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
					return true;
				}
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultAdd, {
					results: [mapModelToDto(result)]
				});
				await this.#handleResultAfterAdd(taskId, tempId, data[0]);
				return true;
			} catch (error) {
				console.error('ResultService.add error', error);
				this.deleteResultFromTask(taskId, tempId);
				await this.deleteStoreResult(tempId);
				return false;
			}
		}
		async update(id, fields) {
			const resultBeforeUpdate = this.getStoreResult(id);
			const taskId = resultBeforeUpdate?.taskId;
			const result = {
				...resultBeforeUpdate,
				...fields
			};
			await this.updateStoreResult(id, fields);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				return;
			}
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskResultUpdate, {
					result: mapModelToDto(result)
				});
				void this.updateStoreResult(id, {
					fileIds: data.fileIds
				});
			} catch (error) {
				await this.updateStoreResult(id, resultBeforeUpdate);
				console.error('ResultService.update error', error);
			}
		}
		async delete(id, taskId = null) {
			const resultBeforeDelete = this.getStoreResult(id);
			const resolvedTaskId = taskId ?? resultBeforeDelete?.taskId;
			const messageIdBeforeDelete = this.#getResultMessageId(resolvedTaskId, id);
			this.deleteResultFromTask(resolvedTaskId, id);
			await this.deleteStoreResult(id);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(resolvedTaskId)) {
				return;
			}
			try {
				await tasks_v2_provider_service_resultMessageService.resultMessageService.delete(resolvedTaskId, id);
			} catch (error) {
				console.error('ResultService.delete error', error);
				if (resultBeforeDelete) {
					await this.insertStoreResult(resultBeforeDelete);
					this.addResultToTask(resolvedTaskId, id, messageIdBeforeDelete);
				}
			}
		}
		#getResultMessageId(taskId, resultId) {
			if (!this.#hasStore()) {
				return null;
			}
			return tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId)?.resultsMessageMap?.[resultId] ?? null;
		}
		async addResultFromMessage(taskId, messageId, result) {
			const tempId = result.id;
			try {
				await this.#addResultToStore(result);
				this.addResultToTask(taskId, tempId, messageId);
				const data = await tasks_v2_provider_service_resultMessageService.resultMessageService.add(taskId, messageId, result);
				await this.#handleResultAfterAdd(taskId, tempId, data);
				return true;
			} catch (error) {
				console.error('ResultService.addResultFromMessage error', error);
				this.deleteResultFromTask(taskId, tempId);
				await this.deleteStoreResult(tempId);
				return false;
			}
		}
		hasOpenedResults(taskId) {
			if (!this.#hasStore()) {
				return false;
			}
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!task?.results.length > 0) {
				return false;
			}
			for (const resultId of task.results) {
				const result = this.getStoreResult(resultId);
				if (result && result.status === tasks_v2_const.ResultStatus.Open) {
					return true;
				}
			}
			return false;
		}
		async closeResults(taskId) {
			if (!this.#hasStore()) {
				return;
			}
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			if (!task?.results.length > 0) {
				return;
			}
			for (const resultId of task.results) {
				const result = this.getStoreResult(resultId);
				if (result && result.status === tasks_v2_const.ResultStatus.Open) {
					// eslint-disable-next-line no-await-in-loop
					await this.updateStoreResult(resultId, {
						status: tasks_v2_const.ResultStatus.Closed
					});
				}
			}
		}
		async #handleResultAfterAdd(taskId, tempId, data) {
			const {
				id
			} = data;
			if (!this.#hasStore()) {
				return data;
			}
			tasks_v2_provider_service_fileService.fileService.replace(tempId, id, tasks_v2_provider_service_fileService.EntityTypes.Result);
			tasks_v2_component_entityText.entityTextEditor.replace(tempId, id, tasks_v2_component_entityText.EntityTextTypes.Result);
			await this.#addResultToStore(data);
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const hasResultInTask = (task?.results || []).includes(tempId);
			if (hasResultInTask) {
				const results = (task?.results || []).map(resultId => resultId === tempId ? id : resultId);
				const resultsMessageMap = {
					...task?.resultsMessageMap
				};
				resultsMessageMap[id] = resultsMessageMap[tempId];
				delete resultsMessageMap[tempId];
				this.#updateStoreTask(taskId, results, resultsMessageMap);
			} else {
				this.addResultToTask(taskId, id);
			}
			await this.deleteStoreResult(tempId);
			return data;
		}
		getStoreResult(id) {
			const store = this.$store;
			if (!store) {
				return null;
			}
			return store.getters[`${tasks_v2_const.Model.Results}/getById`](id) || null;
		}
		hasStoreResult(id) {
			return Boolean(this.getStoreResult(id));
		}
		async insertStoreResult(result) {
			const store = this.$store;
			if (!store) {
				return;
			}
			await store.dispatch(`${tasks_v2_const.Model.Results}/insert`, result);
		}
		async updateStoreResult(id, fields) {
			const store = this.$store;
			if (!store) {
				return;
			}
			await store.dispatch(`${tasks_v2_const.Model.Results}/update`, {
				id,
				fields
			});
		}
		async deleteStoreResult(id) {
			const store = this.$store;
			if (!store) {
				return;
			}
			await store.dispatch(`${tasks_v2_const.Model.Results}/delete`, id);
		}
		async #addResultToStore(result) {
			if (!this.#hasStore()) {
				return;
			}
			const mappedResult = mapDtoToModel(result);
			if (this.hasStoreResult(mappedResult.id)) {
				await this.updateStoreResult(mappedResult.id, {
					rights: mappedResult.rights
				});
			} else {
				await this.insertStoreResult(mappedResult);
			}
			if (main_core.Type.isArrayFilled(mappedResult.files)) {
				tasks_v2_provider_service_fileService.fileService.get(mappedResult.id, tasks_v2_provider_service_fileService.EntityTypes.Result).loadFilesFromData(mappedResult.files);
			}
			tasks_v2_component_entityText.entityTextEditor.get(mappedResult.id, tasks_v2_component_entityText.EntityTextTypes.Result, {
				content: mappedResult.text,
				blockSpaceInline: 'var(--ui-space-stack-xl)'
			});
		}
		addResultToTask(taskId, resultId, messageId = null) {
			if (!this.#hasStore()) {
				return;
			}
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const results = [resultId, ...(task?.results || [])];
			const resultsMessageMap = {
				...task?.resultsMessageMap,
				[resultId]: messageId
			};
			this.#updateStoreTask(taskId, results, resultsMessageMap);
		}
		deleteResultFromTask(taskId, resultId) {
			if (!this.#hasStore()) {
				return;
			}
			const task = tasks_v2_provider_service_taskService.taskService.getStoreTask(taskId);
			const results = (task?.results || []).filter(it => it !== resultId);
			const resultsMessageMap = {
				...task?.resultsMessageMap
			};
			delete resultsMessageMap[resultId];
			this.#updateStoreTask(taskId, results, resultsMessageMap);
		}
		#updateStoreTask(taskId, results, resultsMessageMap) {
			if (!this.#hasStore()) {
				return;
			}
			const containsResults = results.length > 0;
			void tasks_v2_provider_service_taskService.taskService.updateStoreTask(taskId, {
				results,
				resultsMessageMap,
				containsResults
			});
		}
		#hasStore() {
			return Boolean(this.$store);
		}
		get $store() {
			return tasks_v2_core.Core.getStore();
		}
	}
	const resultService = new ResultService();

	const ResultMappers = {
		mapModelToDto,
		mapDtoToModel
	};

	exports.ResultLoadOutcome = ResultLoadOutcome;
	exports.ResultMappers = ResultMappers;
	exports.resultService = resultService;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX, BX.Tasks.V2.Provider.Service, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Component, BX.Tasks.V2.Provider.Service);
//# sourceMappingURL=result-service.bundle.js.map
