/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, vibecodeconnector_embed) {
	'use strict';

	const COWORK_ADMIN_VIEW = 'cowork-admin';
	const COWORK_ADMIN_SLIDER_ID = `vibecodeconnector-embed-${COWORK_ADMIN_VIEW}`;
	const COWORK_ADMIN_ICON_CLASS = 'vibecodeconnector-cowork-admin-icon';
	function openCoworkAdmin() {
		return vibecodeconnector_embed.openEmbedSlider({
			view: COWORK_ADMIN_VIEW,
			sliderId: COWORK_ADMIN_SLIDER_ID,
			title: main_core.Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_TITLE'),
			loadErrorMessage: main_core.Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_LOAD_ERROR')
		});
	}

	exports.COWORK_ADMIN_ICON_CLASS = COWORK_ADMIN_ICON_CLASS;
	exports.openCoworkAdmin = openCoworkAdmin;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.Vibecodeconnector.Embed);
//# sourceMappingURL=cowork-admin.bundle.js.map
