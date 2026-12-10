import { type Store } from 'ui.vue3.vuex';

import { Core } from 'tasks.v2.core';
import { Endpoint, Model } from 'tasks.v2.const';
import { idUtils } from 'tasks.v2.lib.id-utils';
import { apiClient } from 'tasks.v2.lib.api-client';
import { type ReminderModel } from 'tasks.v2.model.reminders';

import { mapDtoToModel, mapModelToDto, mapModelToOccurrenceDto, mapMutationToDto } from './mappers';
import { type ReminderDto, type ReminderId, type ReminderMutationOptions } from './types';

const collectionResponseMode = 'collection';

export class RemindersService
{
	#cache: { [taskId: number]: boolean } = {};
	#inFlight: {
		[taskId: number]: {
			generation: number,
			promise: Promise<ReminderModel[]>,
		},
	} = {};

	#generation: { [taskId: number]: number } = {};

	async list(taskId: number, { force = false }: { force?: boolean } = {}): Promise<ReminderModel[]>
	{
		if (!idUtils.isReal(taskId))
		{
			return this.#getTaskReminders(taskId);
		}

		if (this.#cache[taskId] && !force)
		{
			return this.#getTaskReminders(taskId);
		}

		if (this.#inFlight[taskId] && !force)
		{
			return this.#inFlight[taskId].promise;
		}

		const generation = this.#nextGeneration(taskId);
		const promise = this.#load(taskId, generation);
		this.#inFlight[taskId] = { generation, promise };

		return promise;
	}

	async set(taskId: number, reminders: ReminderModel[]): Promise<void>
	{
		this.#invalidate(taskId);

		if (!idUtils.isReal(taskId))
		{
			const reminderIds = this.#getTaskReminders(taskId).map(({ id }) => id);
			const localReminders = reminders.map((reminder: ReminderModel) => ({
				...reminder,
				taskId,
			}));

			if (reminderIds.length > 0)
			{
				await this.$store.dispatch(`${Model.Reminders}/deleteMany`, reminderIds);
			}

			if (localReminders.length > 0)
			{
				await this.$store.dispatch(`${Model.Reminders}/upsertMany`, localReminders);
			}

			this.#updateTaskCounter(taskId, localReminders.length);

			return;
		}

		const task = {
			id: taskId,
			reminders: reminders.map((reminder: ReminderModel) => mapModelToDto({ ...reminder, taskId })),
		};
		const data = await apiClient.post(Endpoint.TaskReminderSet, {
			task,
			responseMode: collectionResponseMode,
		});

		await this.#replaceTaskReminders(taskId, data);
		await this.#removeTemporaryReminders(taskId, reminders);
	}

	async add(reminder: ReminderModel): Promise<ReminderModel>
	{
		this.#invalidate(reminder.taskId);

		if (!idUtils.isReal(reminder.taskId))
		{
			await this.$store.dispatch(`${Model.Reminders}/upsert`, reminder);
			this.#syncCounter(reminder.taskId);

			return reminder;
		}

		const data = await apiClient.post(Endpoint.TaskReminderAdd, {
			taskId: reminder.taskId,
			reminder: mapModelToDto(reminder),
		});
		const savedReminder = mapDtoToModel(data);

		await this.$store.dispatch(`${Model.Reminders}/upsert`, savedReminder);
		this.#increaseTaskCounter(reminder.taskId, 1);

		return savedReminder;
	}

	async addMany(taskId: number, reminders: ReminderModel[]): Promise<ReminderModel[]>
	{
		this.#invalidate(taskId);

		if (!idUtils.isReal(taskId))
		{
			await this.$store.dispatch(`${Model.Reminders}/upsertMany`, reminders);
			this.#syncCounter(taskId);

			return reminders;
		}

		const data = await apiClient.post(Endpoint.TaskReminderAdd, {
			taskId,
			reminders: reminders.map((reminder: ReminderModel) => mapModelToDto(reminder)),
		});
		const savedReminders = data.map((reminderDto: ReminderDto) => mapDtoToModel(reminderDto));

		await this.$store.dispatch(`${Model.Reminders}/upsertMany`, savedReminders);
		this.#increaseTaskCounter(taskId, savedReminders.length);

		return savedReminders;
	}

	async update(reminder: ReminderModel, options: ReminderMutationOptions = {}): Promise<ReminderModel>
	{
		const reminderBefore = this.$store.getters[`${Model.Reminders}/getById`](reminder.id);
		if (
			!options.seriesPatch
			&& !options.occurrencePatch
			&& JSON.stringify(reminderBefore) === JSON.stringify(reminder)
		)
		{
			return reminder;
		}

		this.#invalidate(reminder.taskId);

		if (!idUtils.isReal(reminder.id))
		{
			await this.$store.dispatch(`${Model.Reminders}/upsert`, reminder);

			return reminder;
		}

		const data = await apiClient.post(
			Endpoint.TaskReminderUpdate,
			this.#mapUpdateRequest(reminder, options),
		);
		const savedReminder = mapDtoToModel(data);

		await this.$store.dispatch(`${Model.Reminders}/upsert`, savedReminder);

		return savedReminder;
	}

	async delete(id: ReminderId, options: ReminderMutationOptions = {}): Promise<ReminderModel[]>
	{
		const reminder = this.$store.getters[`${Model.Reminders}/getById`](id);
		if (!reminder)
		{
			throw new Error(`Reminder ${id} is not in the store`);
		}

		this.#invalidate(reminder.taskId);

		if (!idUtils.isReal(reminder.taskId))
		{
			await this.$store.dispatch(`${Model.Reminders}/delete`, id);
			this.#syncCounter(reminder.taskId);

			return this.#getTaskReminders(reminder.taskId);
		}

		const data = await apiClient.post(Endpoint.TaskReminderDelete, {
			id,
			taskId: reminder.taskId,
			...this.#mapMutationOptions(reminder, options),
			responseMode: collectionResponseMode,
		});

		return this.#replaceTaskReminders(reminder.taskId, data);
	}

	clearForTask(taskId: number): void
	{
		this.#invalidate(taskId);
		const userId = Core.getParams().currentUser.id;
		const reminderIds = this.$store.getters[`${Model.Reminders}/getIds`](taskId, userId);
		if (reminderIds.length > 0)
		{
			void this.$store.dispatch(`${Model.Reminders}/deleteMany`, reminderIds);
		}
	}

	async #load(taskId: number, generation: number): Promise<ReminderModel[]>
	{
		try
		{
			const data = await apiClient.post(Endpoint.TaskReminderList, { taskId });
			if (this.#generation[taskId] !== generation)
			{
				return this.#getTaskReminders(taskId);
			}

			const reminders = await this.#replaceTaskReminders(taskId, data);
			if (this.#generation[taskId] === generation)
			{
				this.#cache[taskId] = true;
			}

			return reminders;
		}
		catch (error)
		{
			if (this.#generation[taskId] === generation)
			{
				delete this.#cache[taskId];
			}

			throw error;
		}
		finally
		{
			if (this.#inFlight[taskId]?.generation === generation)
			{
				delete this.#inFlight[taskId];
			}
		}
	}

	#nextGeneration(taskId: number): number
	{
		const generation = (this.#generation[taskId] ?? 0) + 1;
		this.#generation[taskId] = generation;

		return generation;
	}

	#invalidate(taskId: number): void
	{
		delete this.#cache[taskId];
		delete this.#inFlight[taskId];
		this.#nextGeneration(taskId);
	}

	async #replaceTaskReminders(taskId: number, reminderDtos: ReminderDto[]): Promise<ReminderModel[]>
	{
		const reminderIds = this.#getTaskReminders(taskId).map(({ id }) => id);
		const reminders = reminderDtos.map((reminderDto: ReminderDto) => mapDtoToModel(reminderDto));
		const savedIds = new Set(reminders.map(({ id }) => id));
		// a surviving reminder must stay in the collection the whole time: an empty state in between
		// unmounts its list row and takes the editor opened from that row down with it
		const goneIds = reminderIds.filter((id: ReminderId) => !savedIds.has(id));

		if (reminders.length > 0)
		{
			await this.$store.dispatch(`${Model.Reminders}/upsertMany`, reminders);
		}

		if (goneIds.length > 0)
		{
			await this.$store.dispatch(`${Model.Reminders}/deleteMany`, goneIds);
		}

		this.#updateTaskCounter(taskId, reminders.length);

		return this.#getTaskReminders(taskId);
	}

	#getTaskReminders(taskId: number): ReminderModel[]
	{
		const userId = Core.getParams().currentUser.id;
		const reminderIds = this.$store.getters[`${Model.Reminders}/getIds`](taskId, userId);

		return this.$store.getters[`${Model.Reminders}/getByIds`](reminderIds);
	}

	#syncCounter(taskId: number): void
	{
		this.#updateTaskCounter(taskId, this.#getTaskReminders(taskId).length);
	}

	#increaseTaskCounter(taskId: number, count: number): void
	{
		const task = this.$store.getters[`${Model.Tasks}/getById`](taskId);
		if (task)
		{
			this.#updateTaskCounter(taskId, task.numberOfReminders + count);
		}
	}

	#updateTaskCounter(taskId: number | string, numberOfReminders: number): void
	{
		const task = this.$store.getters[`${Model.Tasks}/getById`](taskId);
		if (task)
		{
			void this.$store.dispatch(`${Model.Tasks}/update`, {
				id: taskId,
				fields: { numberOfReminders },
			});
		}
	}

	#mapMutationOptions(reminder: ReminderModel, options: ReminderMutationOptions): ReminderMutationOptions
	{
		return {
			...options,
			expectedSeriesVersion: options.expectedSeriesVersion ?? reminder.series?.version,
		};
	}

	#mapUpdateRequest(reminder: ReminderModel, options: ReminderMutationOptions): Object
	{
		const base = {
			id: reminder.id,
			taskId: reminder.taskId,
		};

		if (options.seriesPatch || options.occurrencePatch)
		{
			return {
				...base,
				...mapMutationToDto(reminder, options),
			};
		}

		return {
			...base,
			reminder: options.scope === 'occurrence'
				? mapModelToOccurrenceDto(reminder)
				: mapModelToDto(reminder),
			...this.#mapMutationOptions(reminder, options),
		};
	}

	async #removeTemporaryReminders(taskId: number, reminders: ReminderModel[]): Promise<void>
	{
		const temporaryIds = reminders
			.filter((reminder: ReminderModel) => reminder.taskId !== taskId)
			.map((reminder: ReminderModel) => reminder.id);
		if (temporaryIds.length > 0)
		{
			await this.$store.dispatch(`${Model.Reminders}/deleteMany`, temporaryIds);
		}
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}
