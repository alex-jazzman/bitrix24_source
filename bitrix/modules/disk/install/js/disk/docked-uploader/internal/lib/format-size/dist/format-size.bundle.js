/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core) {
	'use strict';

	const BASE = 1024;
	const FALLBACK_UNITS = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
	let unitsCache = null;
	function getUnits() {
		if (unitsCache !== null) {
			return unitsCache;
		}
		const raw = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_SIZE_UNITS');
		unitsCache = main_core.Type.isStringFilled(raw) ? raw.split('|') : FALLBACK_UNITS;
		return unitsCache;
	}
	function formatSize(size) {
		const units = getUnits();
		let value = Math.max(0, size);
		let index = 0;
		while (value >= BASE && units[index + 1] !== undefined) {
			value /= BASE;
			index += 1;
		}
		const isWhole = main_core.Type.isInteger(value);
		const formatted = isWhole ? String(value) : value.toFixed(1);
		return `${formatted} ${units[index]}`;
	}

	exports.formatSize = formatSize;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {}, BX);
//# sourceMappingURL=format-size.bundle.js.map
