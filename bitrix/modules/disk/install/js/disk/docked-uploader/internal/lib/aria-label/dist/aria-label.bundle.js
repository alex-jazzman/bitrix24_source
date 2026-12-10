/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	function setButtonAriaLabel(buttonRef, label) {
		buttonRef?.button?.setProps({
			'aria-label': label
		});
	}
	function setButtonAriaExpanded(buttonRef, expanded) {
		buttonRef?.button?.setProps({
			'aria-expanded': String(expanded)
		});
	}

	exports.setButtonAriaExpanded = setButtonAriaExpanded;
	exports.setButtonAriaLabel = setButtonAriaLabel;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {});
//# sourceMappingURL=aria-label.bundle.js.map
