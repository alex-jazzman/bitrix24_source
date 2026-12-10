/**
 * @module tasks/layout/dashboard
 */
jn.define('tasks/layout/dashboard', (require, exports, module) => {
	const { KanbanAdapter } = require('tasks/layout/dashboard/kanban-adapter');
	const { ListAdapter } = require('tasks/layout/dashboard/list-adapter');
	const { TaskOfflineMatcher } = require('tasks/layout/dashboard/offline-matcher');
	const { DashboardPresetFilterMode } = require('tasks/layout/dashboard/filter-mode/preset');
	const { DashboardUnifiedFilterMode } = require('tasks/layout/dashboard/filter-mode/unified');
	const { EmptyListCase } = require('tasks/layout/dashboard/filter-mode/empty-list-case');

	module.exports = {
		KanbanAdapter,
		ListAdapter,
		TaskOfflineMatcher,
		DashboardPresetFilterMode,
		DashboardUnifiedFilterMode,
		EmptyListCase,
	};
});
