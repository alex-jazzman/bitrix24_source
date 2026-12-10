/* eslint-disable */
type ClientStatusValue = typeof BX.Disk.DockedUploaderInternal.Const.ClientStatus[keyof typeof BX.Disk.DockedUploaderInternal.Const.ClientStatus];

type DisplayStatusValue = typeof BX.Disk.DockedUploaderInternal.Const.DisplayStatus[keyof typeof BX.Disk.DockedUploaderInternal.Const.DisplayStatus];

type QueueDisplayStatusValue = typeof BX.Disk.DockedUploaderInternal.Const.QueueDisplayStatus[keyof typeof BX.Disk.DockedUploaderInternal.Const.QueueDisplayStatus];

declare namespace BX.Disk.DockedUploaderInternal.Const {
	const ClientStatus: Readonly<{
		Analyzing: "analyzing";
	}>;

	const DisplayStatus: Readonly<{
		Queued: "queued";
		Uploading: "uploading";
		Success: "success";
		Cancelled: "cancelled";
		InterruptedNeedsFile: "interrupted_needs_file";
		DuplicateConflict: "duplicate_conflict";
		Blocked: "blocked";
		Error: "error";
		ErrorConnection: "error_connection";
		ErrorQuotaCloud: "error_quota_cloud";
		ErrorQuotaBox: "error_quota_box";
		ErrorPermission: "error_permission";
		ErrorSize: "error_size";
		ErrorEmpty: "error_empty";
		ErrorBlocked: "error_blocked";
		ErrorRestriction: "error_restriction";
		ErrorBizprocParams: "error_bizproc_params";
		ErrorFormat: "error_format";
	}>;

	const QueueDisplayStatus: Readonly<{
		Pending: "pending";
		Active: "active";
		StoppedByQuota: "stopped_by_quota";
		RequiresAction: "requires_action";
		Completed: "completed";
		Dismissed: "dismissed";
	}>;
}
