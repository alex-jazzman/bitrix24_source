/**
 * @module tasks/layout/dashboard/filter-mode/unified
 */
jn.define('tasks/layout/dashboard/filter-mode/unified', (require, exports, module) => {
	const { ListFilterEntry } = require('layout/ui/field-filter/entry');
	const { RoleValue } = require('tasks/task-matching');
	const { getUnifiedFilterConfig } = require('tasks/dashboard');
	const { TaskOfflineMatcher } = require('tasks/layout/dashboard/offline-matcher');
	const { EmptyListCase } = require('tasks/layout/dashboard/filter-mode/empty-list-case');

	/**
	 * Mode of the unified drawer. Starts with the stand-in of the filter, so the graph of the drawer
	 * is loaded when the user first opens it.
	 *
	 * @implements {DashboardFilterMode}
	 */
	class DashboardUnifiedFilterMode
	{
		/**
		 * @param {DashboardUnifiedFilterModeParams} params
		 */
		constructor({ layout, projectId, ownerId, onApply, onResolve, handlers, getSorting, onboardingCase })
		{
			this.layoutRef = layout;
			this.ownerId = ownerId;
			this.handlers = handlers;
			this.getSorting = getSorting;
			this.onboardingCase = onboardingCase;
			/** @type {ListFilterInstance} */
			this.filter = new ListFilterEntry(getUnifiedFilterConfig({
				groupId: projectId ?? 0,
				onApply,
				onResolve: (filter) => {
					this.filter = filter;
					onResolve?.(filter);
				},
			}));
			/** @type {{ values: object, search: string, counter: string, matcher: TaskOfflineMatcher }|null} */
			this.matching = null;
		}

		/**
		 * The magnifier is search only: presets moved into the filter drawer.
		 */
		getSearchProps()
		{
			return {
				layout: this.layoutRef,
				id: 'my_tasks',
				cacheId: `my_tasks_${env.userId}`,
				badgeCode: 'tasks_search',
				disablePresets: true,
				useCache: {
					onSearch: false,
					onCancel: true,
				},
				onSearch: this.handlers.onSearch,
				onCancel: this.handlers.onSearch,
				onCheckRestrictions: this.handlers.onCheckRestrictions,
			};
		}

		/**
		 * The magnifier changes one field, not the whole filter (LBS #4).
		 */
		applySearch({ text })
		{
			this.filter.setSearch(text);
		}

		getRequestParams()
		{
			return { filter: this.filter.getData() };
		}

		getRequestSearchString(searchParams)
		{
			return searchParams?.filter?.search;
		}

		getMenuButtons()
		{
			return [this.filter.getMenuButton(() => this.open())];
		}

		/**
		 * The order of the list is picked in the drawer, so it is handed over when the drawer opens.
		 */
		open()
		{
			const sorting = this.getSorting?.() ?? null;
			if (sorting !== null)
			{
				this.filter.setSorting(sorting);
			}

			void this.filter.open(this.layoutRef);
		}

		/**
		 * The matcher is asked about every task of a batch, and the conditions it is built from change
		 * only when the filter does - so it is built once per state of the filter and not per task.
		 */
		matchTask(task, { projectId, stageId, view, counter })
		{
			const values = this.filter.getValues();
			const search = this.filter.getSearch();

			if (
				this.matching?.values !== values
				|| this.matching?.search !== search
				|| this.matching?.counter !== counter
			)
			{
				this.matching = {
					values,
					search,
					counter,
					matcher: new TaskOfflineMatcher({
						descriptors: this.filter.getDescriptors(),
						values,
						search,
						counter,
						ownerId: this.ownerId,
					}),
				};
			}

			return this.matching.matcher.isTaskSuitDashboard(task, projectId, stageId, view);
		}

		/**
		 * Reads the state of the list into the filter, so that what the screen asks it next is answered
		 * out of the conditions the list is under and not out of an empty form. The filter keeps what
		 * it read, so this costs one request per screen at most - see ListFilterEntry::readState().
		 *
		 * Answers whether the state is there: the screen acts on that answer, because a request drawn
		 * from an unread filter names the role of the whole dashboard.
		 *
		 * @return {Promise<boolean>}
		 */
		readState()
		{
			return this.filter.readState();
		}

		/**
		 * The role comes from the ROLEID field of the form, which is empty while the filter has read no
		 * state of the list: ask for the state first where the answer decides what a request does
		 * (readState()).
		 */
		getActiveRole()
		{
			const role = this.filter.getValues().ROLEID;

			return (Object.values(RoleValue).includes(role) ? role : RoleValue.ALL);
		}

		hasDrawerSorting()
		{
			return true;
		}

		isActive()
		{
			return this.filter.isActive();
		}

		getOnboardingCases()
		{
			return [this.onboardingCase];
		}

		getEmptyListCase()
		{
			const reason = (this.isActive() ? EmptyListCase.NOTHING_FOUND : EmptyListCase.NOT_NARROWED);

			return { id: reason.getValue() };
		}
	}

	module.exports = { DashboardUnifiedFilterMode };
});
