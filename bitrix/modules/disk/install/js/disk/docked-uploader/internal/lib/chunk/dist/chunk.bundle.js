/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	function chunkList(list, size) {
		if (size < 1) {
			return [list];
		}
		const chunks = [];
		for (let offset = 0; offset < list.length; offset += size) {
			chunks.push(list.slice(offset, offset + size));
		}
		return chunks;
	}

	exports.chunkList = chunkList;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {});
//# sourceMappingURL=chunk.bundle.js.map
