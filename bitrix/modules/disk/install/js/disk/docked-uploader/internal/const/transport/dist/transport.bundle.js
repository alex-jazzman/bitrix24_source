/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	const Thresholds = Object.freeze({
		offlineEscalationThreshold: 60000,
		autoHideCompletedMs: 10000,
		commitJoinWindow: 4500,
		commitBatchSize: 25,
		initialAdmission: 8,
		onlineResumeJitter: 30000,
		coreLoadTimeout: 30000,
		rateLimitRetryDelay: 5000,
		rateLimitRetryMaxDelay: 60000
	});

	const IgnoredFileNames = Object.freeze(['.ds_store', 'thumbs.db', 'desktop.ini']);
	function isIgnoredFileName(name) {
		return IgnoredFileNames.includes(name.toLowerCase());
	}

	exports.IgnoredFileNames = IgnoredFileNames;
	exports.Thresholds = Thresholds;
	exports.isIgnoredFileName = isIgnoredFileName;

})(this.BX.Disk.DockedUploaderInternal.Const = this.BX.Disk.DockedUploaderInternal.Const || {});
//# sourceMappingURL=transport.bundle.js.map
