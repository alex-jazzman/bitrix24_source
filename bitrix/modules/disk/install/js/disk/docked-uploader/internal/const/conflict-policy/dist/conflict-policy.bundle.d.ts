/* eslint-disable */
type ConflictPolicyValue = typeof BX.Disk.DockedUploaderInternal.Const.ConflictPolicy[keyof typeof BX.Disk.DockedUploaderInternal.Const.ConflictPolicy];

declare namespace BX.Disk.DockedUploaderInternal.Const {
	const ConflictPolicy: Readonly<{
		Skip: "skip";
		ReplaceAll: "replace_all";
	}>;
}
