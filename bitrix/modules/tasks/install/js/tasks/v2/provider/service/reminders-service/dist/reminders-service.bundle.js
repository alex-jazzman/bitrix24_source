/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, main_core, tasks_v2_core, tasks_v2_const, tasks_v2_lib_idUtils, tasks_v2_lib_apiClient) {
	'use strict';

	const recipientOrder = ['responsible', 'creator', 'accomplice', 'myself'];
	function mapModelToDto(reminder) {
		const dto = {
			id: reminder.id,
			taskId: reminder.taskId,
			remindBy: reminder.remindBy,
			remindVia: reminder.remindVia,
			recipient: reminder.recipient,
			recipients: reminder.recipients,
			recurrence: mapRecurrence(reminder.recurrence)
		};
		if (!reminder.recurrence && !main_core.Type.isNil(reminder.nextRemindTs)) {
			dto.nextRemindTs = Math.floor(reminder.nextRemindTs / 1000);
		}
		if (!main_core.Type.isNil(reminder.before)) {
			dto.before = Math.floor(reminder.before / 1000);
		}
		return dto;
	}
	function mapModelToOccurrenceDto(reminder) {
		return {
			id: reminder.id,
			taskId: reminder.taskId,
			nextRemindTs: mapValue(reminder.nextRemindTs ?? undefined, Math.floor(reminder.nextRemindTs / 1000)),
			remindVia: reminder.remindVia,
			recipients: reminder.recipients
		};
	}
	function mapDtoToModel(reminderDto) {
		const recipients = normalizeRecipients(reminderDto.recipients, reminderDto.recipient);
		return {
			...reminderDto,
			id: reminderDto.id,
			taskId: reminderDto.taskId,
			userId: reminderDto.userId,
			nextRemindTs: mapNullableValue(reminderDto.nextRemindTs, reminderDto.nextRemindTs * 1000),
			remindBy: reminderDto.remindBy,
			remindVia: reminderDto.remindVia,
			recipient: reminderDto.recipient ?? recipients[0],
			recipients,
			before: mapValue(reminderDto.before ?? undefined, reminderDto.before * 1000),
			recurrence: normalizeRecurrence(reminderDto.recurrence),
			series: mapSeriesToModel(reminderDto.series),
			compatibilityMode: reminderDto.compatibilityMode ?? (reminderDto.rrule && !reminderDto.recurrence ? 'legacyReadOnly' : 'native')
		};
	}
	function mapMutationToDto(reminder, options) {
		const dto = {
			expectedSeriesVersion: options.expectedSeriesVersion ?? reminder.series?.version
		};
		if (options.seriesPatch) {
			dto.seriesPatch = mapSeriesPatchToDto(options.seriesPatch);
		}
		if (options.occurrencePatch) {
			dto.occurrencePatch = mapOccurrencePatchToDto(options.occurrencePatch);
		}
		if (!main_core.Type.isUndefined(options.confirmClearFutureExceptions)) {
			dto.confirmClearFutureExceptions = options.confirmClearFutureExceptions;
		}
		return dto;
	}
	function mapSeriesPatchToDto(patch) {
		const dto = {
			...patch
		};
		if (Object.hasOwn(patch, 'before')) {
			dto.before = mapNullableValue(patch.before, Math.floor(patch.before / 1000));
		}
		if (Object.hasOwn(patch, 'recurrence')) {
			dto.recurrence = mapRecurrence(patch.recurrence);
		}
		if (patch.recipients) {
			dto.recipients = [...patch.recipients];
		}
		return dto;
	}
	function mapOccurrencePatchToDto(patch) {
		const dto = {
			...patch
		};
		if (Object.hasOwn(patch, 'nextRemindTs')) {
			dto.nextRemindTs = Math.floor(patch.nextRemindTs / 1000);
		}
		if (patch.recipients) {
			dto.recipients = [...patch.recipients];
		}
		return dto;
	}
	function mapReminderError(error) {
		const source = asRecord(error);
		const customData = getCustomData(source);
		const code = main_core.Type.isString(source?.code) ? source.code : '';
		const message = main_core.Type.isString(source?.message) ? source.message : '';
		const addressedError = mapAddressedError(code, message, customData);
		if (addressedError) {
			return addressedError;
		}
		const blockingError = mapBlockingError(code, message, customData);
		if (blockingError) {
			return blockingError;
		}
		return {
			category: 'request',
			code,
			message,
			customData: {}
		};
	}
	function mapAddressedError(code, message, customData) {
		const field = main_core.Type.isString(customData.field) ? customData.field : null;
		const indexes = main_core.Type.isArray(customData.indexes) ? customData.indexes.filter(index => Number.isInteger(index)) : [];
		if (!field && indexes.length === 0) {
			return null;
		}
		return {
			category: 'field',
			code,
			message,
			customData: {
				...(field ? {
					field
				} : {}),
				...(indexes.length > 0 ? {
					indexes
				} : {})
			}
		};
	}
	function mapBlockingError(code, message, customData) {
		if (customData.scope !== 'form' || customData.blocking !== true) {
			return null;
		}
		return {
			category: 'form',
			code,
			message,
			customData: {
				scope: 'form',
				blocking: true,
				...(main_core.Type.isString(customData.reason) ? {
					reason: customData.reason
				} : {}),
				...(['reloadAndReapply', 'close'].includes(customData.recoveryAction) ? {
					recoveryAction: customData.recoveryAction
				} : {})
			}
		};
	}
	function normalizeRecipients(recipients, recipient) {
		const normalized = recipientOrder.filter(role => recipients?.includes(role));
		return normalized.length > 0 ? normalized : recipientOrder.filter(role => role === recipient);
	}
	function getCustomData(error) {
		if (main_core.Type.isFunction(error?.getCustomData)) {
			return asRecord(error.getCustomData()) ?? {};
		}
		return asRecord(error?.customData) ?? {};
	}
	function asRecord(value) {
		return main_core.Type.isObject(value) ? value : null;
	}
	function mapValue(value, mappedValue) {
		return main_core.Type.isUndefined(value) ? undefined : mappedValue;
	}
	function mapSeriesToModel(series) {
		if (!series?.nextOccurrence) {
			return series;
		}
		const occurrence = series.nextOccurrence;
		return {
			...series,
			nextOccurrence: {
				...occurrence,
				originalTs: mapNullableValue(occurrence.originalTs, occurrence.originalTs * 1000),
				effectiveTs: mapNullableValue(occurrence.effectiveTs, occurrence.effectiveTs * 1000)
			}
		};
	}
	function mapNullableValue(value, mappedValue) {
		return value === null ? null : mapValue(value, mappedValue);
	}
	function mapRecurrence(recurrence) {
		if (!recurrence) {
			return recurrence;
		}
		const {
			timeZoneId,
			...rule
		} = recurrence;
		return normalizeRecurrence(rule);
	}
	function normalizeRecurrence(recurrence) {
		if (!recurrence) {
			return recurrence;
		}
		return {
			...recurrence,
			time: normalizeTime(recurrence.time)
		};
	}
	function normalizeTime(time) {
		return main_core.Type.isString(time) && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : time;
	}

	const collectionResponseMode = 'collection';
	class RemindersService {
		#cache = {};
		#inFlight = {};
		#generation = {};
		async list(taskId, {
			force = false
		} = {}) {
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				return this.#getTaskReminders(taskId);
			}
			if (this.#cache[taskId] && !force) {
				return this.#getTaskReminders(taskId);
			}
			if (this.#inFlight[taskId] && !force) {
				return this.#inFlight[taskId].promise;
			}
			const generation = this.#nextGeneration(taskId);
			const promise = this.#load(taskId, generation);
			this.#inFlight[taskId] = {
				generation,
				promise
			};
			return promise;
		}
		async set(taskId, reminders) {
			this.#invalidate(taskId);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				const reminderIds = this.#getTaskReminders(taskId).map(({
					id
				}) => id);
				const localReminders = reminders.map(reminder => ({
					...reminder,
					taskId
				}));
				if (reminderIds.length > 0) {
					await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/deleteMany`, reminderIds);
				}
				if (localReminders.length > 0) {
					await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsertMany`, localReminders);
				}
				this.#updateTaskCounter(taskId, localReminders.length);
				return;
			}
			const task = {
				id: taskId,
				reminders: reminders.map(reminder => mapModelToDto({
					...reminder,
					taskId
				}))
			};
			const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskReminderSet, {
				task,
				responseMode: collectionResponseMode
			});
			await this.#replaceTaskReminders(taskId, data);
			await this.#removeTemporaryReminders(taskId, reminders);
		}
		async add(reminder) {
			this.#invalidate(reminder.taskId);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(reminder.taskId)) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsert`, reminder);
				this.#syncCounter(reminder.taskId);
				return reminder;
			}
			const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskReminderAdd, {
				taskId: reminder.taskId,
				reminder: mapModelToDto(reminder)
			});
			const savedReminder = mapDtoToModel(data);
			await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsert`, savedReminder);
			this.#increaseTaskCounter(reminder.taskId, 1);
			return savedReminder;
		}
		async addMany(taskId, reminders) {
			this.#invalidate(taskId);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(taskId)) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsertMany`, reminders);
				this.#syncCounter(taskId);
				return reminders;
			}
			const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskReminderAdd, {
				taskId,
				reminders: reminders.map(reminder => mapModelToDto(reminder))
			});
			const savedReminders = data.map(reminderDto => mapDtoToModel(reminderDto));
			await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsertMany`, savedReminders);
			this.#increaseTaskCounter(taskId, savedReminders.length);
			return savedReminders;
		}
		async update(reminder, options = {}) {
			const reminderBefore = this.$store.getters[`${tasks_v2_const.Model.Reminders}/getById`](reminder.id);
			if (!options.seriesPatch && !options.occurrencePatch && JSON.stringify(reminderBefore) === JSON.stringify(reminder)) {
				return reminder;
			}
			this.#invalidate(reminder.taskId);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(reminder.id)) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsert`, reminder);
				return reminder;
			}
			const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskReminderUpdate, this.#mapUpdateRequest(reminder, options));
			const savedReminder = mapDtoToModel(data);
			await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsert`, savedReminder);
			return savedReminder;
		}
		async delete(id, options = {}) {
			const reminder = this.$store.getters[`${tasks_v2_const.Model.Reminders}/getById`](id);
			if (!reminder) {
				throw new Error(`Reminder ${id} is not in the store`);
			}
			this.#invalidate(reminder.taskId);
			if (!tasks_v2_lib_idUtils.idUtils.isReal(reminder.taskId)) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/delete`, id);
				this.#syncCounter(reminder.taskId);
				return this.#getTaskReminders(reminder.taskId);
			}
			const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskReminderDelete, {
				id,
				taskId: reminder.taskId,
				...this.#mapMutationOptions(reminder, options),
				responseMode: collectionResponseMode
			});
			return this.#replaceTaskReminders(reminder.taskId, data);
		}
		clearForTask(taskId) {
			this.#invalidate(taskId);
			const userId = tasks_v2_core.Core.getParams().currentUser.id;
			const reminderIds = this.$store.getters[`${tasks_v2_const.Model.Reminders}/getIds`](taskId, userId);
			if (reminderIds.length > 0) {
				void this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/deleteMany`, reminderIds);
			}
		}
		async #load(taskId, generation) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TaskReminderList, {
					taskId
				});
				if (this.#generation[taskId] !== generation) {
					return this.#getTaskReminders(taskId);
				}
				const reminders = await this.#replaceTaskReminders(taskId, data);
				if (this.#generation[taskId] === generation) {
					this.#cache[taskId] = true;
				}
				return reminders;
			} catch (error) {
				if (this.#generation[taskId] === generation) {
					delete this.#cache[taskId];
				}
				throw error;
			} finally {
				if (this.#inFlight[taskId]?.generation === generation) {
					delete this.#inFlight[taskId];
				}
			}
		}
		#nextGeneration(taskId) {
			const generation = (this.#generation[taskId] ?? 0) + 1;
			this.#generation[taskId] = generation;
			return generation;
		}
		#invalidate(taskId) {
			delete this.#cache[taskId];
			delete this.#inFlight[taskId];
			this.#nextGeneration(taskId);
		}
		async #replaceTaskReminders(taskId, reminderDtos) {
			const reminderIds = this.#getTaskReminders(taskId).map(({
				id
			}) => id);
			const reminders = reminderDtos.map(reminderDto => mapDtoToModel(reminderDto));
			const savedIds = new Set(reminders.map(({
				id
			}) => id));
			// a surviving reminder must stay in the collection the whole time: an empty state in between
			// unmounts its list row and takes the editor opened from that row down with it
			const goneIds = reminderIds.filter(id => !savedIds.has(id));
			if (reminders.length > 0) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/upsertMany`, reminders);
			}
			if (goneIds.length > 0) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/deleteMany`, goneIds);
			}
			this.#updateTaskCounter(taskId, reminders.length);
			return this.#getTaskReminders(taskId);
		}
		#getTaskReminders(taskId) {
			const userId = tasks_v2_core.Core.getParams().currentUser.id;
			const reminderIds = this.$store.getters[`${tasks_v2_const.Model.Reminders}/getIds`](taskId, userId);
			return this.$store.getters[`${tasks_v2_const.Model.Reminders}/getByIds`](reminderIds);
		}
		#syncCounter(taskId) {
			this.#updateTaskCounter(taskId, this.#getTaskReminders(taskId).length);
		}
		#increaseTaskCounter(taskId, count) {
			const task = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getById`](taskId);
			if (task) {
				this.#updateTaskCounter(taskId, task.numberOfReminders + count);
			}
		}
		#updateTaskCounter(taskId, numberOfReminders) {
			const task = this.$store.getters[`${tasks_v2_const.Model.Tasks}/getById`](taskId);
			if (task) {
				void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/update`, {
					id: taskId,
					fields: {
						numberOfReminders
					}
				});
			}
		}
		#mapMutationOptions(reminder, options) {
			return {
				...options,
				expectedSeriesVersion: options.expectedSeriesVersion ?? reminder.series?.version
			};
		}
		#mapUpdateRequest(reminder, options) {
			const base = {
				id: reminder.id,
				taskId: reminder.taskId
			};
			if (options.seriesPatch || options.occurrencePatch) {
				return {
					...base,
					...mapMutationToDto(reminder, options)
				};
			}
			return {
				...base,
				reminder: options.scope === 'occurrence' ? mapModelToOccurrenceDto(reminder) : mapModelToDto(reminder),
				...this.#mapMutationOptions(reminder, options)
			};
		}
		async #removeTemporaryReminders(taskId, reminders) {
			const temporaryIds = reminders.filter(reminder => reminder.taskId !== taskId).map(reminder => reminder.id);
			if (temporaryIds.length > 0) {
				await this.$store.dispatch(`${tasks_v2_const.Model.Reminders}/deleteMany`, temporaryIds);
			}
		}
		get $store() {
			return tasks_v2_core.Core.getStore();
		}
	}

	const remindersService = new RemindersService();
	const RemindersMappers = {
		mapDtoToModel,
		mapModelToDto,
		mapModelToOccurrenceDto,
		mapMutationToDto,
		mapOccurrencePatchToDto,
		mapReminderError,
		mapSeriesPatchToDto
	};

	exports.RemindersMappers = RemindersMappers;
	exports.remindersService = remindersService;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=reminders-service.bundle.js.map
