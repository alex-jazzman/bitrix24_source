/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	const OwnershipThresholds = Object.freeze({
		heartbeatInterval: 3000,
		serverKeepaliveInterval: 30000,
		ownerDeadThreshold: 90000,
		serverOwnerStaleSeconds: 120,
		serverBatchSize: 200
	});

	exports.OwnershipThresholds = OwnershipThresholds;

})(this.BX.Disk.DockedUploaderInternal.Const = this.BX.Disk.DockedUploaderInternal.Const || {});
//# sourceMappingURL=ownership.bundle.js.map
