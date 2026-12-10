/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Provider = this.BX.Tasks.V2.Provider || {};
(function (exports, tasks_v2_model_groups, tasks_v2_const, tasks_v2_lib_apiClient, main_core) {
	'use strict';

	/* global Partial */

	class GroupService {
		async getUrl(id, type) {
			if (this.#getCore().getParams().features.isNewProjectsOn) {
				return this.getProjectUrl(id, type);
			}
			if (type !== tasks_v2_const.GroupType.Collab) {
				return `/workgroups/group/${id}/`;
			}
			try {
				return tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.GroupUrlGet, {
					group: {
						id,
						type
					}
				});
			} catch (error) {
				console.error('GroupService: getUrl error', error);
				return '';
			}
		}
		async getStages(id) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.GroupStageList, {
					group: {
						id
					}
				});
				const stages = data.map(stage => tasks_v2_model_groups.mapStageDtoToModel(stage));
				const stagesIds = stages.map(stage => stage.id);
				await Promise.all([this.#getCore().getStore().dispatch(`${tasks_v2_const.Model.Stages}/upsertMany`, stages), this.#getCore().getStore().dispatch(`${tasks_v2_const.Model.Groups}/update`, {
					id,
					fields: {
						stagesIds
					}
				})]);
			} catch (error) {
				console.error('GroupService: getStages error', error);
			}
		}
		async getGroup(id) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.GroupGet, {
					group: {
						id
					}
				});
				const group = tasks_v2_model_groups.mapDtoToModel(data);
				await this.#getCore().getStore().dispatch(`${tasks_v2_const.Model.Groups}/insert`, group);
				return group;
			} catch (error) {
				console.error('GroupService: getGroup error', error);
				return null;
			}
		}
		async getGroupByTaskId(id) {
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.GroupGetByTaskId, {
					task: {
						id
					}
				});
				const group = tasks_v2_model_groups.mapDtoToModel(data);
				await this.#getCore().getStore().dispatch(`${tasks_v2_const.Model.Groups}/insert`, group);
				return group;
			} catch (error) {
				console.error('GroupService: getGroupByTaskId error', error);
				return null;
			}
		}
		#scrumInfoPromises = {};
		#scrumInfoStates = {};
		#scrumInfoSubscribers = {};
		#scrumInfoUnsubscribers = {};
		#scrumInfoContexts = {};
		// Monotonic generation per task, bumped synchronously before every fetch's await. It is the
		// request ordering guard: the response is applied only if its generation is still current, so a
		// stale fetch (a mount-fetch started before a group change, or an earlier force in a burst)
		// cannot overwrite the fresh data a later fetch just wrote — last writer wins.
		//
		// Force refetches are deliberately NOT coalesced. Coalescing by taskId alone was incorrect:
		// a second group change would await the in-flight request of the first and skip its own,
		// letting the first group's answer land on a task already moved to the second group. Each
		// force now issues its own request and bumps the generation, so the last change always wins
		// regardless of response order. The trade-off — a burst of rapid changes fires N requests
		// instead of 1 — is accepted: correctness over de-dup, and group changes are rare.
		#scrumInfoGen = {};

		// A failed fetch writes nothing to the store and drops its cache entry, so hasScrumInfo()
		// alone cannot tell "still loading" from "never arrived". A consumer that renders a skeleton
		// while the data is missing reads this flag to degrade instead of waiting forever.
		#scrumInfoFailedIds = new Set();
		#pendingGroupUpdates = {};
		setPendingGroupUpdate(taskId, promise) {
			this.#pendingGroupUpdates[taskId] = promise;
			this.setHasScrumInfo(taskId);
		}
		async getScrumInfo(taskId, options = {}) {
			const wasPending = Boolean(this.#pendingGroupUpdates[taskId]);
			while (this.#pendingGroupUpdates[taskId]) {
				const pending = this.#pendingGroupUpdates[taskId];
				// eslint-disable-next-line no-await-in-loop
				await pending;
				if (this.#pendingGroupUpdates[taskId] === pending) {
					delete this.#pendingGroupUpdates[taskId];
				}
			}
			if (wasPending && !this.#getStoreTask(taskId)) {
				this.#invalidateScrumInfo(taskId);
				return;
			}
			await this.#getSavedScrumInfo(taskId, options);
		}
		async #getSavedScrumInfo(taskId, options) {
			if (!this.#isRealTaskId(taskId)) {
				return;
			}

			// Skip the refetch when the current group is known to be non-scrum. Of the three consumers
			// of this data, Epic and StoryPoints are not mounted for such groups at all, and the Stage
			// subfield, which is mounted there too, does not wait for the answer: the first check of its
			// ALG-01 order returns the plain stage chip for a non-scrum project, so a skipped request
			// leaves nothing hanging in a skeleton. Skip ONLY on a known non-scrum type; when the group
			// is not in the store yet (type undefined) fall through to the fetch to preserve current
			// behavior.
			const store = this.#getCore().getStore();
			const task = this.#getStoreTask(taskId);
			const groupId = task?.groupId;
			if (groupId != null && groupId <= 0) {
				this.#invalidateScrumInfo(taskId);
				return;
			}
			const group = store.getters[`${tasks_v2_const.Model.Groups}/getById`](groupId ?? 0);
			if (group && group.type !== tasks_v2_const.GroupType.Scrum) {
				this.#invalidateScrumInfo(taskId);
				return;
			}
			const force = options.force === true;
			if (!force && this.hasScrumInfo(taskId)) {
				await this.#scrumInfoPromises[taskId];
				return;
			}
			const gen = (this.#scrumInfoGen[taskId] ?? 0) + 1;
			this.#scrumInfoGen[taskId] = gen;
			this.#scrumInfoFailedIds.delete(taskId);
			const promise = new Resolvable();
			this.#scrumInfoPromises[taskId] = promise;
			const context = {
				store,
				groupId,
				hasTask: Boolean(task)
			};
			this.#scrumInfoContexts[taskId] = context;
			const isCurrent = () => {
				if (this.#scrumInfoGen[taskId] !== gen) {
					return false;
				}
				if (!this.#isScrumInfoContextCurrent(taskId, context)) {
					this.#invalidateScrumInfo(taskId);
					return false;
				}
				return true;
			};
			const unsubscribe = store.subscribe(() => isCurrent());
			this.#setScrumInfoState(taskId, 'loading');
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ScrumGetTaskInfo, {
					taskId
				});
				if (data?.status === 'error') {
					throw new Error('Scrum information request failed');
				}

				// Drop the result if a newer fetch superseded this one; last writer wins.
				if (isCurrent()) {
					if (!this.#getStoreTask(taskId)) {
						this.#invalidateScrumInfo(taskId);
						return;
					}
					await Promise.all([store.dispatch(`${tasks_v2_const.Model.Epics}/upsert`, data.epic), this.#updateStoreTask(taskId, {
						storyPoints: data.storyPoints,
						epicId: data.epic?.id,
						canCreateEpic: data.canCreateEpic === true,
						placement: data.placement ?? 'none',
						hasActiveSprint: data.hasActiveSprint === true,
						canUpdateScrumFields: data.canUpdateScrumFields === true
					})]);
					if (isCurrent()) {
						this.#setScrumInfoState(taskId, 'loaded');
					}
				}
			} catch (error) {
				console.error('GroupService: getScrumInfo error', error);

				// Drop the cache entry: otherwise hasScrumInfo() keeps reporting data that never
				// arrived, every plain retry short-circuits on the resolved promise, and the task is
				// stuck with the fail-safe canCreateEpic: false until a force refetch or a reload.
				// Guarded by the generation — a newer fetch may already own the entry.
				if (isCurrent()) {
					this.#setScrumInfoState(taskId, 'error');
					delete this.#scrumInfoPromises[taskId];
					delete this.#scrumInfoContexts[taskId];
					this.#scrumInfoFailedIds.add(taskId);
				}
			} finally {
				unsubscribe();

				// A superseded caller must wait for the current generation before it observes completion.
				// Otherwise a component that started before a group change can keep the loading state after
				// the new force request has already started.
				const current = this.#scrumInfoPromises[taskId];
				if (current && current !== promise) {
					await current;
				}

				// Always resolve so a failed fetch cannot leave the promise forever-pending and
				// hang the next mount on a phantom loader.
				promise.resolve();
			}
		}

		// Monotonic generation of the narrow refresh below, per task: it orders those refreshes among
		// themselves, while the shared #scrumInfoGen above orders them against the full fetch.
		#scrumPlacementGen = {};

		// The narrow half of getScrumInfo: the same answer, but only the pair of the place is applied and
		// nothing is dispatched to the epics. A push of a stage change tells only that the PLACE may have
		// changed (task-pull-handler #refreshScrumPlacement), and it arrives for every card whose scrum
		// info the client already holds, the card the user is editing right now included. The full method
		// rewrites five fields at once, so an edit of the story points or of the epic in flight (an
		// optimistic write of taskService.update) would be overwritten by an answer the server snapshotted
		// before that edit.
		//
		// The ordering guard is the one of the full fetch, read from the outside: #scrumInfoGen is
		// CAPTURED and never bumped here, so a full fetch in flight keeps its right to write all five
		// fields, while this answer is dropped as soon as anything fresher has taken the pair over: a
		// force refetch, or the synchronous reset of a project change (setHasScrumInfo).
		// A move of the card's own is the third writer of the pair, and the only one whose answer is
		// authoritative: it writes the place the user just chose, under a guard of its own. A move that
		// started while this request was on its way therefore drops it, by the generation of the move
		// (task-service getPlacementMoveGen); a move that was ALREADY in flight keeps the request from
		// being issued at all, on the side of the caller (task-pull-handler #refreshScrumPlacement).
		// Without the pair of them the answer of a re-read, snapshotted by the server before the move
		// committed, could put the previous place back and hand the row an action the server is bound to
		// refuse.
		//
		// A failure writes nothing and does NOT raise the failed flag: the card holds an answer of its
		// own, and degrading it to the stage chip over a missed push would take the actions of the field
		// away from a state that is perfectly known.
		async getScrumPlacement(taskId) {
			if (!this.#isRealTaskId(taskId)) {
				return;
			}
			const infoGen = this.#scrumInfoGen[taskId] ?? 0;
			const taskService = BX.Tasks.V2.Provider.Service.taskService;
			const moveGen = taskService.getPlacementMoveGen(taskId);
			const gen = this.#scrumPlacementGen[taskId] = (this.#scrumPlacementGen[taskId] ?? 0) + 1;
			try {
				const data = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ScrumGetTaskInfo, {
					taskId
				});
				const isCurrent = (this.#scrumInfoGen[taskId] ?? 0) === infoGen && this.#scrumPlacementGen[taskId] === gen && taskService.getPlacementMoveGen(taskId) === moveGen;
				if (isCurrent) {
					this.#updateStoreTask(taskId, {
						placement: data.placement ?? 'none',
						hasActiveSprint: data.hasActiveSprint === true
					});
				}
			} catch (error) {
				console.error('GroupService: getScrumPlacement error', error);
			}
		}

		// Resolves the "create epic" right for a create-mode draft, whose string taskId keeps getScrumInfo
		// (which needs a real taskId for Scrum.getTaskInfo(int)) from ever confirming it. The right does
		// not depend on the task: server-side it is Group::can(groupId, ACTION_CREATE_TASKS) — the same
		// gate as getTaskInfo and createEpic — so it is answered by groupId alone and the draft's string
		// id never leaves the client. A real task keeps resolving the right through getScrumInfo.
		async getEpicCreationRight(taskId) {
			if (this.#isRealTaskId(taskId)) {
				return;
			}
			const groupId = this.#getStoreTask(taskId)?.groupId ?? 0;
			const group = this.#getCore().getStore().getters[`${tasks_v2_const.Model.Groups}/getById`](groupId);
			if (groupId <= 0 || group?.type !== tasks_v2_const.GroupType.Scrum) {
				return;
			}

			// Share getScrumInfo's generation guard: setHasScrumInfo() bumps it on every group/flow change
			// and resets canCreateEpic to false, so a late response for a superseded group must not
			// overwrite the fresh state. Bump-and-capture, apply only if still current — last writer wins.
			const gen = (this.#scrumInfoGen[taskId] ?? 0) + 1;
			this.#scrumInfoGen[taskId] = gen;
			try {
				const canCreateEpic = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ScrumGetEpicCreationRight, {
					groupId
				});
				if (this.#scrumInfoGen[taskId] === gen) {
					this.#updateStoreTask(taskId, {
						canCreateEpic: canCreateEpic === true
					});
				}
			} catch (error) {
				console.error('GroupService: getEpicCreationRight error', error);
			}
		}

		// Invariant: between setHasScrumInfo() and the task.groupId write (inside taskService.update)
		// there must be no await — otherwise Vue can mount the Epic component and fire a competing
		// mount-fetch for the old group before the new groupId lands, reintroducing a race.
		setHasScrumInfo(taskId) {
			// Reset Scrum rights too (fail-safe): until the force refetch confirms the new group's
			// rights, do not keep the old group's interactive controls. This write is synchronous, so
			// the no-await invariant above still holds. The server enforces the rights regardless.
			// The generation bump invalidates in-flight fetches started before the group change,
			// so a late response cannot resurrect stale data over this fail-safe reset.
			this.#scrumInfoGen[taskId] = (this.#scrumInfoGen[taskId] ?? 0) + 1;
			this.#scrumInfoFailedIds.delete(taskId);
			this.#updateStoreTask(taskId, {
				epicId: 0,
				storyPoints: '',
				canCreateEpic: false,
				canUpdateScrumFields: false,
				placement: 'none',
				hasActiveSprint: false
			});
			this.#scrumInfoPromises[taskId] = new Resolvable();
			this.#scrumInfoPromises[taskId].resolve();
			this.#scrumInfoContexts[taskId] = {
				store: this.#getCore().getStore(),
				groupId: this.#getStoreTask(taskId)?.groupId,
				hasTask: Boolean(this.#getStoreTask(taskId))
			};
			this.#setScrumInfoState(taskId, 'loading');
		}
		#isScrumInfoContextCurrent(taskId, context) {
			const task = this.#getStoreTask(taskId);
			return context.store === this.#getCore().getStore() && context.groupId === task?.groupId && context.hasTask === Boolean(task);
		}
		#invalidateScrumInfo(taskId) {
			if (this.#scrumInfoGen[taskId] == null) {
				return;
			}
			this.#scrumInfoGen[taskId] += 1;
			delete this.#scrumInfoPromises[taskId];
			delete this.#scrumInfoContexts[taskId];
			this.#scrumInfoFailedIds.delete(taskId);
			this.#setScrumInfoState(taskId, this.#getStoreTask(taskId) ? 'loading' : 'missing');
		}
		#getStoreTask(taskId) {
			const task = this.#getCore().getStore().getters[`${tasks_v2_const.Model.Tasks}/getById`](taskId);
			return task ? {
				...task
			} : null;
		}
		#updateStoreTask(taskId, fields) {
			if (this.#getStoreTask(taskId)) {
				return this.#getCore().getStore().dispatch(`${tasks_v2_const.Model.Tasks}/update`, {
					id: taskId,
					fields
				});
			}
			return Promise.resolve();
		}
		#getCore() {
			const core = BX.Tasks?.V2?.Core;
			if (!core) {
				throw new Error('GroupService: tasks.v2.core must be initialized before use');
			}
			return core;
		}
		#isRealTaskId(taskId) {
			return Number.isInteger(taskId) && taskId > 0;
		}
		hasScrumInfo(taskId) {
			if (!this.#isRealTaskId(taskId)) {
				return true;
			}
			const context = this.#scrumInfoContexts[taskId];
			if (context && !this.#isScrumInfoContextCurrent(taskId, context)) {
				this.#invalidateScrumInfo(taskId);
			}
			return taskId in this.#scrumInfoPromises;
		}
		hasScrumInfoFailed(taskId) {
			return this.#scrumInfoFailedIds.has(taskId);
		}

		// The tasks whose scrum info the client holds - the same set hasScrumInfo() answers for, read as
		// a whole. A push that names a group instead of a task (the sprint lifecycle does: sprintUpdated
		// carries id and groupId only) has no other way to find the cards it concerns, and this set is
		// the narrow one: a task nobody asked the scrum info about is not refreshed, so a group-wide
		// event costs no request per task of a list. Keys come back as numbers - object keys are strings,
		// and the ids travel into endpoints typed for int.
		getScrumInfoTaskIds() {
			return Object.keys(this.#scrumInfoPromises).map(taskId => Number(taskId)).filter(taskId => this.#isRealTaskId(taskId) && this.hasScrumInfo(taskId));
		}
		getScrumInfoState(taskId) {
			if (!this.#isRealTaskId(taskId)) {
				return 'loaded';
			}
			this.hasScrumInfo(taskId);
			return this.#scrumInfoStates[taskId] ?? 'loading';
		}
		subscribeScrumInfoState(taskId, callback) {
			this.#scrumInfoSubscribers[taskId] ??= new Set();
			const subscribers = this.#scrumInfoSubscribers[taskId];
			subscribers.add(callback);
			if (this.#isRealTaskId(taskId) && !this.#scrumInfoUnsubscribers[taskId]) {
				const store = this.#getCore().getStore();
				const getTask = () => store.getters[`${tasks_v2_const.Model.Tasks}/getById`](taskId);
				let hasTask = Boolean(getTask());
				this.#scrumInfoUnsubscribers[taskId] = store.subscribe(() => {
					if (this.#getCore().getStore() !== store) {
						return;
					}
					const isPresent = Boolean(getTask());
					if (isPresent === hasTask) {
						return;
					}
					hasTask = isPresent;
					this.#invalidateScrumInfo(taskId);
					if (!isPresent) {
						if (this.#scrumInfoStates[taskId] !== 'missing') {
							this.#setScrumInfoState(taskId, 'missing');
						}
						return;
					}

					// Let component watchers start their refresh before joining the current request.
					void Promise.resolve().then(() => {
						if (this.#scrumInfoSubscribers[taskId]?.size && this.#getCore().getStore() === store && getTask()) {
							return this.getScrumInfo(taskId);
						}
						return undefined;
					});
				});
				if (!hasTask) {
					this.#setScrumInfoState(taskId, 'missing');
				}
			}
			return () => {
				subscribers.delete(callback);
				if (subscribers.size === 0 && this.#scrumInfoSubscribers[taskId] === subscribers) {
					delete this.#scrumInfoSubscribers[taskId];
					this.#scrumInfoUnsubscribers[taskId]?.();
					delete this.#scrumInfoUnsubscribers[taskId];
					this.#invalidateScrumInfo(taskId);
				}
			};
		}
		#setScrumInfoState(taskId, state) {
			this.#scrumInfoStates[taskId] = state;
			this.#scrumInfoSubscribers[taskId]?.forEach(callback => callback(state));
		}
		#groupInfoPromises = {};
		async getGroupInfo(groupId) {
			if (this.#groupInfoPromises[groupId]) {
				return this.#groupInfoPromises[groupId];
			}
			this.#groupInfoPromises[groupId] = new Resolvable();
			try {
				const GroupFields = Object.freeze({
					OwnerData: 'OWNER_DATA',
					DateCreate: 'DATE_CREATE',
					SubjectData: 'SUBJECT_DATA',
					NumberOfMembers: 'NUMBER_OF_MEMBERS'
				});
				const {
					data
				} = await BX.ajax.runAction('socialnetwork.api.workgroup.get', {
					data: {
						params: {
							select: Object.values(GroupFields),
							groupId
						}
					}
				});
				this.#groupInfoPromises[groupId].resolve({
					ownerId: data[GroupFields.OwnerData]?.ID,
					ownerName: data[GroupFields.OwnerData]?.FORMATTED_NAME,
					dateCreate: data[GroupFields.DateCreate],
					subjectTitle: data[GroupFields.SubjectData]?.NAME,
					numberOfMembers: data[GroupFields.NumberOfMembers]
				});
				return this.#groupInfoPromises[groupId];
			} catch (error) {
				const emptyGroupInfo = {};
				this.#groupInfoPromises[groupId].resolve(emptyGroupInfo);
				console.error('GroupService: getGroupInfo error', error);
				return emptyGroupInfo;
			}
		}
		getProjectUrl(id, type) {
			if (type === tasks_v2_const.GroupType.Scrum) {
				return `/workgroups/group/${id}/tasks/?scrum=y`;
			}
			return `/workgroups/group/${id}/`;
		}
	}
	const groupService = new GroupService();
	function Resolvable() {
		const promise = new Promise(resolve => {
			this.resolve = resolve;
		});
		promise.resolve = this.resolve;
		return promise;
	}

	function createGroupDto(raw) {
		return {
			id: raw.id ?? null,
			name: raw.name ?? '',
			image: raw.image ?? null,
			type: raw.type ?? null,
			isRestrictedView: raw.isRestrictedView ?? null,
			stages: main_core.Type.isArray(raw.stages) ? raw.stages.map(stage => createStageDto(stage)) : []
		};
	}
	function createStageDto(raw) {
		return {
			id: raw.id ?? null,
			title: raw.title ?? '',
			color: raw.color ?? '',
			systemType: raw.systemType ?? '',
			sort: raw.sort ?? 0
		};
	}

	const GroupMappers = {
		mapDtoToModel: tasks_v2_model_groups.mapDtoToModel,
		mapStageDtoToModel: tasks_v2_model_groups.mapStageDtoToModel
	};

	exports.GroupMappers = GroupMappers;
	exports.createGroupDto = createGroupDto;
	exports.groupService = groupService;

})(this.BX.Tasks.V2.Provider.Service = this.BX.Tasks.V2.Provider.Service || {}, BX.Tasks.V2.Model, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX);
//# sourceMappingURL=group-service.bundle.js.map
