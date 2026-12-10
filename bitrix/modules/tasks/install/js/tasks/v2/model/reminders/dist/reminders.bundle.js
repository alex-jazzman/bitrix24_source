/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, ui_vue3_vuex, tasks_v2_const) {
	'use strict';

	function compareReminders(left, right) {
		const leftTimestamp = left.series?.nextOccurrence?.effectiveTs ?? left.nextRemindTs;
		const rightTimestamp = right.series?.nextOccurrence?.effectiveTs ?? right.nextRemindTs;
		const hasLeftTimestamp = Number.isFinite(leftTimestamp);
		const hasRightTimestamp = Number.isFinite(rightTimestamp);
		if (hasLeftTimestamp !== hasRightTimestamp) {
			return hasLeftTimestamp ? -1 : 1;
		}
		if (hasLeftTimestamp && leftTimestamp !== rightTimestamp) {
			return Number(rightTimestamp) - Number(leftTimestamp);
		}
		const hasLeftServerId = isServerId(left.id);
		const hasRightServerId = isServerId(right.id);
		if (hasLeftServerId !== hasRightServerId) {
			return hasLeftServerId ? -1 : 1;
		}
		if (!hasLeftServerId) {
			return 0;
		}
		return Number(right.id) - Number(left.id);
	}
	function isServerId(id) {
		return Number.isInteger(id) && Number(id) > 0;
	}
	class Reminders extends ui_vue3_vuex.BuilderEntityModel {
		getName() {
			return tasks_v2_const.Model.Reminders;
		}
		getGetters() {
			return {
				/** @function reminders/getAll */
				getAll: state => Object.values(state.collection).sort(compareReminders),
				/** @function reminders/getIds */
				getIds: (state, {
					getAll
				}) => (taskId, userId) => getAll.filter(item => item.taskId === taskId && item.userId === userId).map(item => item.id)
			};
		}
	}

	exports.Reminders = Reminders;

})(this.BX.Tasks.V2.Model = this.BX.Tasks.V2.Model || {}, BX.Vue3.Vuex, BX.Tasks.V2.Const);
//# sourceMappingURL=reminders.bundle.js.map
