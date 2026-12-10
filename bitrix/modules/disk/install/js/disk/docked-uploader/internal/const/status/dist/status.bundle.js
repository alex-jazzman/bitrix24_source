/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	const DisplayStatus = Object.freeze({
		Queued: 'queued',
		Uploading: 'uploading',
		Success: 'success',
		Cancelled: 'cancelled',
		InterruptedNeedsFile: 'interrupted_needs_file',
		DuplicateConflict: 'duplicate_conflict',
		Blocked: 'blocked',
		Error: 'error',
		ErrorConnection: 'error_connection',
		ErrorQuotaCloud: 'error_quota_cloud',
		ErrorQuotaBox: 'error_quota_box',
		ErrorPermission: 'error_permission',
		ErrorSize: 'error_size',
		ErrorEmpty: 'error_empty',
		ErrorBlocked: 'error_blocked',
		ErrorRestriction: 'error_restriction',
		ErrorBizprocParams: 'error_bizproc_params',
		ErrorFormat: 'error_format'
	});
	const ClientStatus = Object.freeze({
		Analyzing: 'analyzing'
	});
	const QueueDisplayStatus = Object.freeze({
		Pending: 'pending',
		Active: 'active',
		StoppedByQuota: 'stopped_by_quota',
		RequiresAction: 'requires_action',
		Completed: 'completed',
		Dismissed: 'dismissed'
	});

	exports.ClientStatus = ClientStatus;
	exports.DisplayStatus = DisplayStatus;
	exports.QueueDisplayStatus = QueueDisplayStatus;

})(this.BX.Disk.DockedUploaderInternal.Const = this.BX.Disk.DockedUploaderInternal.Const || {});
//# sourceMappingURL=status.bundle.js.map
