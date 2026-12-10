/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	function computePercent(progress) {
		if (progress.total <= 0) {
			return 0;
		}
		return Math.max(0, Math.min(100, Math.round(progress.uploaded / progress.total * 100)));
	}
	function holdUntilConfirmed(percent, isConfirmed) {
		return percent >= 100 && !isConfirmed ? 99 : percent;
	}
	function sumProgress(parts) {
		return parts.reduce((acc, part) => ({
			uploaded: acc.uploaded + part.uploaded,
			total: acc.total + part.total
		}), {
			uploaded: 0,
			total: 0
		});
	}

	exports.computePercent = computePercent;
	exports.holdUntilConfirmed = holdUntilConfirmed;
	exports.sumProgress = sumProgress;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {});
//# sourceMappingURL=progress.bundle.js.map
