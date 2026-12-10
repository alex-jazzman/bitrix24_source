/**
 * @module assets/icons
 */
jn.define('assets/icons', (require, exports, module) => {
	const { BaseIcon } = require('assets/icons/src/base');
	const outline = require('assets/icons/src/outline');
	const { Icon } = require('assets/icons/src/main');
	const { FileType, resolveFileTypeByMediaType } = require('assets/icons/src/file-type');
	const { GratitudeIcon } = require('assets/icons/src/gratitude');

	module.exports = {
		BaseIcon,
		Icon,
		outline,
		resolveFileTypeByMediaType,
		FileType,
		GratitudeIcon,
	};
});
