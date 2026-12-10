/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	const ItemAction = Object.freeze({
		Retry: 'retry',
		Cancel: 'cancel',
		Replace: 'replace',
		SelectFile: 'selectFile'
	});
	const QueueAction = Object.freeze({
		CancelAll: 'cancelAll',
		RetryFailed: 'retryFailed',
		Resume: 'resume'
	});

	exports.ItemAction = ItemAction;
	exports.QueueAction = QueueAction;

})(this.BX.Disk.DockedUploaderInternal.Const = this.BX.Disk.DockedUploaderInternal.Const || {});
//# sourceMappingURL=action.bundle.js.map
