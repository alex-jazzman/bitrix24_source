/* eslint-disable */
this.BX = this.BX || {};
this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {};
(function (exports, main_core, vibecodeconnector_embed) {
	'use strict';

	const EMBED_CREATE_SLIDER_ID_PREFIX = 'vibecodeconnector-embed-create-';
	const EMBED_CREATE_LOAD_ERROR = 'VIBECODECONNECTOR_CATALOG_EMBED_CREATE_LOAD_ERROR';
	const EmbedCreateTarget = Object.freeze({
		Hub: 'create',
		Application: 'applications-create',
		Agent: 'agents-create'
	});
	const EMBED_CREATE_TITLES = Object.freeze({
		[EmbedCreateTarget.Hub]: 'VIBECODECONNECTOR_CATALOG_CREATE_TITLE',
		[EmbedCreateTarget.Application]: 'VIBECODECONNECTOR_CATALOG_CREATE_APPLICATION',
		[EmbedCreateTarget.Agent]: 'VIBECODECONNECTOR_CATALOG_CREATE_AGENT'
	});
	function resolveOrigin(url) {
		try {
			return new URL(url).origin;
		} catch {
			return null;
		}
	}
	function openVibecodeCreate(view, options) {
		const titleCode = EMBED_CREATE_TITLES[view];
		if (titleCode === undefined) {
			return false;
		}
		return vibecodeconnector_embed.openEmbedSlider({
			view,
			sliderId: `${EMBED_CREATE_SLIDER_ID_PREFIX}${view}`,
			title: main_core.Loc.getMessage(titleCode),
			loadErrorMessage: main_core.Loc.getMessage(EMBED_CREATE_LOAD_ERROR),
			allowedOrigin: resolveOrigin(options.vibecodeUrl),
			initialPrompt: options.initialPrompt,
			onClose: options.onClose
		});
	}

	exports.EmbedCreateTarget = EmbedCreateTarget;
	exports.openVibecodeCreate = openVibecodeCreate;

})(this.BX.Vibecodeconnector.EmbedCreate = this.BX.Vibecodeconnector.EmbedCreate || {}, BX, BX.Vibecodeconnector.Embed);
//# sourceMappingURL=embed-create.bundle.js.map
