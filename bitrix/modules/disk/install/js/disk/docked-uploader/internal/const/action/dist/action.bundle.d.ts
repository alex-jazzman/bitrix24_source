/* eslint-disable */
type ItemActionValue = typeof BX.Disk.DockedUploaderInternal.Const.ItemAction[keyof typeof BX.Disk.DockedUploaderInternal.Const.ItemAction];

type QueueActionValue = typeof BX.Disk.DockedUploaderInternal.Const.QueueAction[keyof typeof BX.Disk.DockedUploaderInternal.Const.QueueAction];

declare namespace BX.Disk.DockedUploaderInternal.Const {
	const ItemAction: Readonly<{
		Retry: "retry";
		Cancel: "cancel";
		Replace: "replace";
		SelectFile: "selectFile";
	}>;

	const QueueAction: Readonly<{
		CancelAll: "cancelAll";
		RetryFailed: "retryFailed";
		Resume: "resume";
	}>;
}
