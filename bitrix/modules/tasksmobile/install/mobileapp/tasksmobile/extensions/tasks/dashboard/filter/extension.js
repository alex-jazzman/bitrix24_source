/**
 * @module tasks/dashboard/filter
 */
jn.define('tasks/dashboard/filter', (require, exports, module) => {
	const { BaseListFilter } = require('layout/ui/list/base-filter');
	const { Type } = require('type');
	const { FieldChangeRegistry } = require('tasks/statemanager/redux/slices/tasks/field-change-registry');
	const { EntityReady } = require('entity-ready');
	const { StorageCache } = require('storage-cache');
	const {
		RoleValue,
		CounterValue,
		FieldMatcher,
		matchGroup,
		matchRoleCounter,
		matchSearch,
		matchStage,
	} = require('tasks/task-matching');

	/**
	 * @class TasksDashboardFilter
	 */
	class TasksDashboardFilter extends BaseListFilter
	{
		static get presetType()
		{
			return {
				none: 'none',
				default: 'filter_tasks_in_progress',
				originator: 'filter_tasks_role_originator',
			};
		}

		/**
		 * The roles and the counters of a task list, spelled the way the screens of this filter read
		 * them. The values themselves belong to `tasks/task-matching`: the unified filter narrows the
		 * same lists by the same roles, and two dictionaries would let them drift apart.
		 */
		static get roleType()
		{
			return {
				all: RoleValue.ALL,
				responsible: RoleValue.RESPONSIBLE,
				accomplice: RoleValue.ACCOMPLICE,
				originator: RoleValue.ORIGINATOR,
				auditor: RoleValue.AUDITOR,
			};
		}

		static get counterType()
		{
			return {
				none: CounterValue.NONE,
				expired: CounterValue.EXPIRED,
				newComments: CounterValue.NEW_COMMENTS,
			};
		}

		static get allowedPresetField()
		{
			return {
				ID: 'ID',
				TITLE: 'TITLE',
				STATUS: 'STATUS',
				ROLEID: 'ROLEID',
				GROUP_ID: 'GROUP_ID',
				// PRIORITY: 'PRIORITY',
				// MARK: 'MARK',
				// TAG: 'TAG',
				PROBLEM: 'PROBLEM',

				ALLOW_TIME_TRACKING: 'ALLOW_TIME_TRACKING',

				// DEADLINE: 'DEADLINE',
				// CREATED_DATE: 'CREATED_DATE',
				// CLOSED_DATE: 'CLOSED_DATE',
				// DATE_START: 'DATE_START',
				// START_DATE_PLAN: 'START_DATE_PLAN',
				// END_DATE_PLAN: 'END_DATE_PLAN',
				// ACTIVITY_DATE: 'ACTIVITY_DATE',
				// ACTIVE: 'ACTIVE',

				CREATED_BY: 'CREATED_BY',
				RESPONSIBLE_ID: 'RESPONSIBLE_ID',
				ACCOMPLICE: 'ACCOMPLICE',
				AUDITOR: 'AUDITOR',
			};
		}

		/**
		 * @param currentUserId
		 * @param ownerId
		 * @param projectId
		 * @param isTabsMode
		 * @param tabsGuid
		 * @param presetId
		 * @param role
		 * @param isRootComponent
		 * @param siteId
		 * @param presets
		 */
		constructor(
			currentUserId,
			ownerId,
			projectId,
			isTabsMode,
			tabsGuid,
			presetId,
			role,
			isRootComponent,
			siteId,
			presets = [],
		) {
			super(presetId ?? TasksDashboardFilter.presetType.default, '', false);

			this.currentUserId = Number(currentUserId);
			this.ownerId = Number(ownerId);
			this.projectId = Number(projectId ?? 0);
			this.isTabsMode = isTabsMode;
			this.tabsGuid = tabsGuid;

			this.counterType = TasksDashboardFilter.counterType.none;
			this.role = role ?? TasksDashboardFilter.roleType.all;
			this.counterValue = 0;

			if (presets && presets.length > 0)
			{
				this.setPresets(presets);
			}
			else
			{
				setTimeout(() => this.fillPresets(this.getFillPresetParams()), 1000);
			}

			if (isRootComponent && this.isMyList())
			{
				this.setInitialDownMenuTasksCounter(siteId);

				EntityReady.wait('chat')
					.then(() => setTimeout(() => this.setInitialDownMenuTasksCounter(siteId), 1000))
					.catch(console.error)
				;
			}
			this.clearCounters();
		}

		setInitialDownMenuTasksCounter(siteId)
		{
			const taskListCache = new StorageCache('tasksTaskList', 'filterCounters_0');
			let counterValue = 0;

			const cachedCounters = Application.sharedStorage().get('userCounters');
			if (cachedCounters)
			{
				try
				{
					const counters = JSON.parse(cachedCounters)[siteId];
					counterValue = (counters.tasks_total || 0);
					taskListCache.set({ counterValue });
				}
				catch
				{
					// do nothing
				}
			}
			else
			{
				const taskListCounter = taskListCache.get();
				if (taskListCounter)
				{
					counterValue = (taskListCounter.counterValue || 0);
				}
			}

			Application.setBadges({ tasks: counterValue });
		}

		/**
		 * @public
		 */
		getRole()
		{
			return this.role;
		}

		/**
		 * @private
		 */
		setRole(role)
		{
			this.role = role;
		}

		/**
		 * @public
		 * @return {String} presetId
		 */
		getDefaultPreset()
		{
			return this.presets.find((preset) => preset.default)?.id;
		}

		getFillPresetParams()
		{
			return {
				action: 'tasksmobile.Filter.getTaskListPresets',
				options: { groupId: this.projectId },
			};
		}

		/**
		 * @public
		 * @return {boolean}
		 */
		isDefault()
		{
			return (
				this.isSearchStringEmpty()
				&& this.isEmptyCounter()
				&& this.isRoleForAll()
				&& this.isDefaultPreset()
			);
		}

		/**
		 * @public
		 * @return {boolean}
		 */
		isEmpty()
		{
			return (
				this.isSearchStringEmpty()
				&& this.isEmptyCounter()
				&& this.isRoleForAll()
				&& this.isEmptyPreset()
			);
		}

		/**
		 * @private
		 */
		clearCounters()
		{
			this.counters = {};

			Object.values(TasksDashboardFilter.roleType).forEach((role) => {
				this.counters[role] = {
					[TasksDashboardFilter.counterType.expired]: 0,
					[TasksDashboardFilter.counterType.newComments]: 0,
				};
			});
		}

		/**
		 * @private
		 * @returns {boolean}
		 */
		isMyList()
		{
			return (!this.isAnotherUserList() && !this.isProjectList());
		}

		/**
		 * @private
		 * @returns {boolean}
		 */
		isAnotherUserList()
		{
			return (this.currentUserId !== this.ownerId);
		}

		/**
		 * @private
		 * @returns {boolean}
		 */
		isProjectList()
		{
			return (this.projectId > 0);
		}

		/**
		 * @public
		 * @param data
		 * @returns {Promise}
		 */
		updateCountersFromPullEvent(data)
		{
			return new Promise((resolve) => {
				if (Number(this.currentUserId) !== Number(data.userId) || this.isAnotherUserList())
				{
					resolve();

					return;
				}

				this.clearCounters();
				this.counterValue = 0;

				Object.values(TasksDashboardFilter.roleType).forEach((role) => {
					const counter = data?.[this.projectId]?.[role];
					if (counter)
					{
						this.counters[role] = {
							[TasksDashboardFilter.counterType.expired]: (
								Number(counter[TasksDashboardFilter.counterType.expired])
							),
							[TasksDashboardFilter.counterType.newComments]: (
								Number(counter[TasksDashboardFilter.counterType.newComments])
							),
						};
					}
				});

				const onPullValue = Object.values(this.counters[TasksDashboardFilter.roleType.all])
					.reduce((a, b) => a + b, 0);
				const potentialValue = onPullValue + FieldChangeRegistry.getCounter();

				if (potentialValue === 0)
				{
					this.counters[TasksDashboardFilter.roleType.all] = {
						[TasksDashboardFilter.counterType.expired]: 0,
						[TasksDashboardFilter.counterType.newComments]: 0,
					};
				}
				this.updateCounterValue(potentialValue);

				resolve();
			});
		}

		/**
		 * @public
		 * @returns {Promise}
		 */
		updateCounters()
		{
			return new Promise((resolve) => {
				if (this.isAnotherUserList())
				{
					resolve();

					return;
				}

				const batchOperations = {};

				Object.values(TasksDashboardFilter.roleType).forEach((role) => {
					batchOperations[role] = [
						'tasksmobile.Task.Counter.getByRole',
						{
							role,
							userId: this.ownerId,
							groupId: this.projectId,
						},
					];
				});

				BX.rest.callBatch(batchOperations, (result) => {
					if (!result[TasksDashboardFilter.roleType.all].answer.result)
					{
						return;
					}

					this.clearCounters();
					this.counterValue = 0;

					Object.values(TasksDashboardFilter.roleType).forEach((role) => {
						const roleCounters = result[role].answer.result;
						this.counters[role] = {
							[TasksDashboardFilter.counterType.expired]: Number(roleCounters[TasksDashboardFilter.counterType.expired].counter),
							[TasksDashboardFilter.counterType.newComments]: Number(roleCounters[TasksDashboardFilter.counterType.newComments].counter),
						};
					});
					this.updateCounterValue(
						Object.values(this.counters[TasksDashboardFilter.roleType.all]).reduce((a, b) => a + b, 0),
					);

					resolve();
				});
			});
		}

		/**
		 * @public
		 * @returns {number}
		 */
		getCounterValue()
		{
			return this.counterValue;
		}

		/**
		 * @public
		 * @param value
		 */
		updateCounterValue(value)
		{
			this.counterValue = Number(value > 0 ? value : 0);

			this.setDownMenuTasksCounter();
			this.setTasksTabCounter();
		}

		/**
		 * @private
		 */
		setDownMenuTasksCounter()
		{
			if (this.isMyList())
			{
				Application.setBadges({ tasks: this.counterValue });
			}
		}

		/**
		 * @private
		 */
		setTasksTabCounter()
		{
			if (!this.isTabsMode)
			{
				return;
			}

			if (this.isMyList())
			{
				BX.postComponentEvent('tasks.list:setVisualCounter', [{ value: this.counterValue }], 'tasks.tabs');
			}
			else if (this.isProjectList())
			{
				BX.postComponentEvent('tasks.list:setVisualCounter', [
					{
						value: this.counterValue,
						guid: this.tabsGuid,
					},
				]);
			}
		}

		/**
		 * @public
		 * @returns {string}
		 */
		getCounterType()
		{
			return this.counterType;
		}

		/**
		 * @public
		 * @returns {boolean}
		 */
		isEmptyCounter()
		{
			return this.counterType === TasksDashboardFilter.counterType.none;
		}

		/**
		 * @public
		 * @param type
		 */
		setCounterType(type)
		{
			if (Object.values(TasksDashboardFilter.counterType).includes(type))
			{
				this.counterType = type;
			}
		}

		/**
		 * @public
		 * @param {string|null} presetId
		 */
		setPresetId(presetId)
		{
			this.presetId = presetId;
			this.setRole(this.getRoleByPreset(presetId) || TasksDashboardFilter.roleType.all);
		}

		/**
		 * @public
		 * @returns {boolean}
		 */
		isRoleForAll()
		{
			return this.role === TasksDashboardFilter.roleType.all;
		}

		/**
		 * @public
		 * @param {string} role
		 * @returns {*}
		 */
		getCountersByRole(role = this.getRole())
		{
			return this.counters[role];
		}

		/**
		 * @public
		 * @param presetId
		 * @returns {*|null}
		 */
		getRoleByPreset(presetId)
		{
			if (!Type.isArray(this.presets) || Object.keys(this.presets).length === 0)
			{
				return null;
			}

			const preset = this.getPresetById(presetId);
			if (
				!preset
				|| (Type.isArray(preset.fields) && preset.fields.length === 0)
			)
			{
				return null;
			}

			const has = Object.prototype.hasOwnProperty;
			if (has.call(preset.fields, TasksDashboardFilter.allowedPresetField.ROLEID))
			{
				return preset.fields[TasksDashboardFilter.allowedPresetField.ROLEID];
			}

			return null;
		}

		/**
		 * @param {TaskReduxModel} task
		 * @param {number|null} groupId
		 * @param {number|null} stageId
		 * @param {string} view
		 */
		isTaskSuitDashboard(task, groupId, stageId, view)
		{
			const isTaskSuitSearch = this.isTaskSuitSearch(task, this.searchString);
			const isTaskSuitGroup = this.isTaskSuitGroup(task, groupId);
			const isTaskSuitStage = this.isTaskSuitStage(task, stageId, view, this.ownerId);
			const isTaskSuitRoleCounter = this.isTaskSuitRoleCounter(task, this.role, this.counterType);
			const isTaskSuitPreset = this.isTaskSuitPreset(task, this.getPresetId());

			return (
				isTaskSuitSearch
				&& isTaskSuitGroup
				&& isTaskSuitStage
				&& isTaskSuitRoleCounter
				&& isTaskSuitPreset
			);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {string} presetId
		 * @return {boolean}
		 */
		isTaskSuitPreset(task, presetId)
		{
			if (!this.loaded)
			{
				return false;
			}

			const preset = this.presets.find((item) => item.id === presetId);
			if (!preset)
			{
				return false;
			}

			const { fields } = preset;
			if (Type.isArray(fields) && fields.length === 0)
			{
				return true;
			}

			if (!this.isPresetContainAllowedFieldsOnly(fields))
			{
				return false;
			}

			return this.isTaskSuitPresetFields(task, fields);
		}

		/**
		 * @private
		 * @param {object} presetFields
		 */
		isPresetContainAllowedFieldsOnly(presetFields)
		{
			const fields = Object.keys(presetFields).map((field) => field.replaceAll(/_[a-z]+/g, ''));
			const allowedFields = Object.values(TasksDashboardFilter.allowedPresetField);

			return fields.every((field) => allowedFields.includes(field));
		}

		/**
		 * @private
		 * @param {TaskReduxModel} task
		 * @param {object} fields
		 * @return {boolean}
		 */
		isTaskSuitPresetFields(task, fields)
		{
			const has = Object.prototype.hasOwnProperty;

			return Object.values(TasksDashboardFilter.allowedPresetField).every((field) => {
				if (field === TasksDashboardFilter.allowedPresetField.ID)
				{
					return this.isTaskSuitPresetId(task, fields);
				}

				if (!has.call(fields, field))
				{
					return true;
				}

				// the value of a preset is keyed and shaped the way the drawer holds it, so one matcher
				// answers for both filters; a field with no matcher cannot be honoured on the client
				return Boolean(FieldMatcher[field]?.(task, fields[field]));
			});
		}

		/**
		 * The id of a task is the one condition the two filters spell differently: a preset keeps the
		 * boundaries of the web (`ID_from`/`ID_to`/`ID_numsel`), the drawer keeps one value with an
		 * operator. Only both boundaries are honoured, as this filter has always done.
		 *
		 * @private
		 * @param {TaskReduxModel} task
		 * @param {object} fields
		 * @return {boolean}
		 */
		isTaskSuitPresetId(task, fields)
		{
			const has = Object.prototype.hasOwnProperty;
			if (!has.call(fields, 'ID_from') || !has.call(fields, 'ID_to'))
			{
				return true;
			}

			const from = Number(fields.ID_from);
			const to = Number(fields.ID_to);
			const taskId = Number(task.id);

			if (from && to && from === to)
			{
				return taskId === from;
			}

			const isInclusive = (has.call(fields, 'ID_numsel') && fields.ID_numsel === 'range');
			let result = true;

			if (from)
			{
				result = (result && (isInclusive ? (taskId >= from) : (taskId > from)));
			}

			if (to)
			{
				result = (result && (isInclusive ? (taskId <= to) : (taskId < to)));
			}

			return result;
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {string} role
		 * @param {string} counter
		 * @return {boolean}
		 */
		isTaskSuitRoleCounter(task, role, counter)
		{
			return matchRoleCounter(task, role, counter);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {number} groupId
		 * @return {boolean}
		 */
		isTaskSuitGroup(task, groupId)
		{
			return matchGroup(task, groupId);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {number} stageId
		 * @param {string} view
		 * @param {number} ownerId
		 * @param {object} taskStage
		 */
		isTaskSuitStage(task, stageId, view, ownerId, taskStage = null)
		{
			return matchStage(task, stageId, view, ownerId, taskStage);
		}

		/**
		 * @public
		 * @param {TaskReduxModel} task
		 * @param {string} searchText
		 * @return {boolean}
		 */
		isTaskSuitSearch(task, searchText)
		{
			return matchSearch(task, searchText);
		}
	}

	module.exports = { TasksDashboardFilter };
});
