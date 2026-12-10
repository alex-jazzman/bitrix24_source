/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core) {
	'use strict';

	const DeadlineType = Object.freeze({
		CreationDay: 'creation_day'
	});
	function getEffectiveDeadlineOffset(replicateParams) {
		const deadlineOffset = replicateParams?.deadlineOffset;
		if (main_core.Type.isNumber(deadlineOffset) && deadlineOffset > 0) {
			return deadlineOffset;
		}
		if (replicateParams?.deadlineType === DeadlineType.CreationDay) {
			return 0;
		}
		return null;
	}
	function withDeadlineOffset(replicateParams, offsetSec) {
		return {
			...replicateParams,
			deadlineOffset: offsetSec,
			deadlineType: offsetSec === 0 ? DeadlineType.CreationDay : null
		};
	}

	exports.DeadlineType = DeadlineType;
	exports.getEffectiveDeadlineOffset = getEffectiveDeadlineOffset;
	exports.withDeadlineOffset = withDeadlineOffset;

})(this.BX.Tasks.V2.Lib = this.BX.Tasks.V2.Lib || {}, BX);
//# sourceMappingURL=deadline-offset.bundle.js.map
