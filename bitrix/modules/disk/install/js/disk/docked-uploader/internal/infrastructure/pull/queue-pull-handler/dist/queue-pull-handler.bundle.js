/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
this.BX.Disk.DockedUploaderInternal.Infrastructure = this.BX.Disk.DockedUploaderInternal.Infrastructure || {};
(function (exports, main_core, disk_dockedUploader_internal_feature_applyFromPull) {
	'use strict';

	const MODULE_ID = 'disk';
	const COMMAND = 'diskDockedUploadQueueCommand';
	class QueuePullHandler {
		getModuleId() {
			return MODULE_ID;
		}
		getMap() {
			return {
				[COMMAND]: this.#handleQueueEvent
			};
		}
		#handleQueueEvent = params => {
			if (!main_core.Type.isPlainObject(params)) {
				return;
			}
			const payload = params;
			if (!main_core.Type.isStringFilled(payload.queueId)) {
				return;
			}
			disk_dockedUploader_internal_feature_applyFromPull.ApplyFromPull.apply(payload);
		};
	}
	function subscribe() {
		const pull = main_core.Reflection.getClass('BX.PULL');
		if (pull !== null && main_core.Type.isFunction(pull.subscribe)) {
			pull.subscribe(new QueuePullHandler());
		}
	}
	subscribe();

	exports.QueuePullHandler = QueuePullHandler;

})(this.BX.Disk.DockedUploaderInternal.Infrastructure.Pull = this.BX.Disk.DockedUploaderInternal.Infrastructure.Pull || {}, BX, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=queue-pull-handler.bundle.js.map
