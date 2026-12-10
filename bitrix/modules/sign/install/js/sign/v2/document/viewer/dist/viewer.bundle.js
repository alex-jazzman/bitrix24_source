/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core) {
	'use strict';

	async function openDocument(options) {
		const {
			viewUrl,
			title,
			actions
		} = options;
		if (!main_core.Type.isStringFilled(viewUrl)) {
			return;
		}
		const node = main_core.Dom.create('span', {
			attrs: {
				'data-viewer': '',
				'data-viewer-type': 'document',
				'data-src': viewUrl,
				'data-title': title ?? '',
				'data-actions': JSON.stringify(main_core.Type.isArray(actions) ? actions : [])
			}
		});
		const {
			BX: topBX
		} = top;
		await topBX.Runtime.loadExtension('ui.viewer');
		topBX.UI.Viewer.Instance.openByNode(node);
	}

	exports.openDocument = openDocument;

})(this.BX.Sign.V2.Document = this.BX.Sign.V2.Document || {}, BX);
//# sourceMappingURL=viewer.bundle.js.map
