/**
 * @module tasks/dashboard/src/sorting
 */
jn.define('tasks/dashboard/src/sorting', (require, exports, module) => {
	const { Type } = require('type');
	const { Views } = require('tasks/statemanager/redux/types');
	const { BaseListSorting } = require('layout/ui/list/base-sorting');

	/**
	 * Orders a task list can be shown in, as the list action names them. Not every list offers every
	 * one of them - the two sets below say which - and the direction of each is fixed, so the type is
	 * the whole answer about the order.
	 *
	 * @type {Readonly<Record<string, string>>}
	 */
	const TaskSortType = Object.freeze({
		ACTIVITY: 'ACTIVITY',
		CREATED_DATE: 'CREATED_DATE',
		DEADLINE: 'DEADLINE',
		NAME: 'NAME',
		PRIORITY: 'PRIORITY',
	});

	/** Types of the legacy "---" menu. */
	const LEGACY_TYPES = Object.freeze({
		ACTIVITY: TaskSortType.ACTIVITY,
		DEADLINE: TaskSortType.DEADLINE,
		NAME: TaskSortType.NAME,
	});

	/** Types of the unified filter drawer, in the order they are shown there. */
	const UNIFIED_TYPES = Object.freeze({
		ACTIVITY: TaskSortType.ACTIVITY,
		CREATED_DATE: TaskSortType.CREATED_DATE,
		DEADLINE: TaskSortType.DEADLINE,
		PRIORITY: TaskSortType.PRIORITY,
	});

	/** The orders that read from the newest down; the rest read from the earliest up. */
	const DESCENDING_TYPES = new Set([
		TaskSortType.ACTIVITY,
		TaskSortType.CREATED_DATE,
		TaskSortType.PRIORITY,
	]);

	/**
	 * @extends BaseListSorting
	 */
	class TasksDashboardSorting extends BaseListSorting
	{
		/**
		 * @public
		 * @static
		 * @returns {Object}
		 */
		static get types()
		{
			return LEGACY_TYPES;
		}

		/**
		 * Sorting by name has no row of its own here.
		 *
		 * @public
		 * @static
		 * @returns {Object}
		 */
		static get unifiedTypes()
		{
			return UNIFIED_TYPES;
		}

		/**
		 * Direction is not offered to the user: every type has the single order that makes
		 * sense for it, so it is derived from the type instead of being kept independently.
		 *
		 * @public
		 * @static
		 * @param {string} type
		 * @returns {boolean}
		 */
		static isASCByDefault(type)
		{
			return !DESCENDING_TYPES.has(type);
		}

		/**
		 * @param {Object} data
		 */
		constructor(data = {})
		{
			super({
				types: (data.isUnifiedFilters === true ? UNIFIED_TYPES : LEGACY_TYPES),
				type: data.type,
				noPropertyValue: data.noPropertyValue ?? Infinity,
			});

			this.setIsASC(TasksDashboardSorting.isASCByDefault(this.getType()));

			this.view = data.view;
			this.isProject = data.isProject ?? false;
			this.ownerId = Number(data.ownerId ?? env.userId);
		}

		/**
		 * @public
		 * @param {string} type
		 */
		setType(type)
		{
			super.setType(type);

			this.setIsASC(TasksDashboardSorting.isASCByDefault(this.getType()));
		}

		/**
		 * @public
		 * @param {string} view
		 */
		setView(view)
		{
			this.view = view;
		}

		/**
		 * @public
		 * @returns {string}
		 */
		toggle()
		{
			this.type = (this.type === this.types.ACTIVITY ? this.types.DEADLINE : this.types.ACTIVITY);

			return this.type;
		}

		/**
		 * @public
		 * @return {null|string}
		 */
		getConvertedType()
		{
			switch (this.type)
			{
				case TaskSortType.ACTIVITY:
					return 'activityDate';
				case TaskSortType.DEADLINE:
					return 'deadline';
				case TaskSortType.NAME:
					return 'name';
				case TaskSortType.CREATED_DATE:
					return 'createdDate';
				case TaskSortType.PRIORITY:
					return 'priority';
				default:
					return null;
			}
		}

		/**
		 * @private
		 * @param {object} item
		 * @return {number}
		 */
		getPropertyValue = (item) => {
			const value = item[this.getConvertedType()];

			if (this.getType() === TaskSortType.NAME)
			{
				return String(value ?? '').toLowerCase();
			}

			if (this.getType() === TaskSortType.PRIORITY)
			{
				return (Type.isNil(value) ? undefined : Number(value));
			}

			return value === null ? undefined : (new Date(value)).getTime();
		};

		/**
		 * @private
		 * @param {Object} item
		 * @return {number}
		 */
		getSortingSection = (item) => {
			if (this.view === Views.LIST)
			{
				if (item.isCreationErrorExist)
				{
					return 0;
				}

				const isPinned = this.ownerId === Number(env.userId)
					&& (this.isProject ? item.isPinnedInGroup : item.isPinned);

				if (isPinned)
				{
					return 1;
				}

				return 2;
			}

			if (item.isCreationErrorExist)
			{
				return 0;
			}

			return 1;
		};

		getSortItemsCallback = () => (a, b) => {
			const compareByName = () => {
				const aName = String(a.name ?? '').toLowerCase();
				const bName = String(b.name ?? '').toLowerCase();

				return aName.localeCompare(bName, 'en', { numeric: true });
			};

			const compareById = () => {
				const sortDirection = this.isASC ? 1 : -1;
				const aId = Number(a.id);
				const bId = Number(b.id);

				if (!Number.isNaN(aId) && !Number.isNaN(bId) && aId !== bId)
				{
					return (aId < bId ? -1 : 1) * sortDirection;
				}

				return String(a.id ?? '').localeCompare(String(b.id ?? ''), 'en', { numeric: true }) * sortDirection;
			};

			const aSection = this.getSortingSection(a) ?? 0;
			const bSection = this.getSortingSection(b) ?? 0;

			if (aSection !== bSection)
			{
				return Math.sign(aSection - bSection);
			}

			const aSortProperty = this.getPropertyValue(a, this.getType()) ?? this.noPropertyValue;
			const bSortProperty = this.getPropertyValue(b, this.getType()) ?? this.noPropertyValue;

			if (aSortProperty !== bSortProperty)
			{
				if (this.getType() === TaskSortType.DEADLINE)
				{
					if (aSortProperty === this.noPropertyValue && bSortProperty !== this.noPropertyValue)
					{
						return 1;
					}

					if (bSortProperty === this.noPropertyValue && aSortProperty !== this.noPropertyValue)
					{
						return -1;
					}
				}

				if (this.getType() === TaskSortType.NAME)
				{
					return aSortProperty.localeCompare(bSortProperty, 'en', { numeric: true }) * (this.isASC ? 1 : -1);
				}

				return (aSortProperty < bSortProperty ? -1 : 1) * (this.isASC ? 1 : -1);
			}

			if (this.getType() !== TaskSortType.NAME)
			{
				const nameComparison = compareByName();

				return nameComparison === 0 ? compareById() : nameComparison;
			}

			return compareById();
		};
	}

	module.exports = { TasksDashboardSorting };
});
