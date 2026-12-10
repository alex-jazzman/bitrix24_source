/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports) {
	'use strict';

	class OnlyOfficeItem extends BX.UI.Viewer.Item {
		constructor(options) {
			options = options || {};
			super(options);
			this.objectId = options.objectId;
			this.attachedObjectId = options.attachedObjectId;
			this.versionId = options.versionId;
			this.openEditInsteadPreview = options.openEditInsteadPreview;
			this.viewerServiceCode = options.viewerServiceCode;
		}
		setController(controller) {
			super.setController(controller);
			this.controller.preload = 0;
		}
		enableEditInsteadPreview() {
			this.openEditInsteadPreview = true;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.objectId = node.dataset.objectId;
			this.attachedObjectId = node.dataset.attachedObjectId;
			this.versionId = node.dataset.versionId;
			this.openEditInsteadPreview = node.dataset.openEditInsteadPreview;
			this.viewerServiceCode = node.dataset.viewerServiceCode;
		}
		loadData() {
			const uid = BX.util.getRandomString(16);
			BX.SidePanel.Instance.open(BX.util.add_url_param('/bitrix/services/main/ajax.php', this.getSliderQueryParameters()), {
				width: '100%',
				cacheable: false,
				customLeftBoundary: 30,
				allowChangeHistory: false,
				data: {
					documentEditor: true,
					uid: uid
				}
			});
			return new BX.Promise();
		}
		getSliderQueryParameters() {
			let action = 'disk.api.documentService.goToPreview';
			if (this.openEditInsteadPreview && BX.Disk.isOfficeEditorCode(BX.Disk.getDocumentService())) {
				action = 'disk.api.documentService.goToEditOrPreview';
			}
			return {
				action: action,
				serviceCode: this.viewerServiceCode || 'onlyoffice',
				objectId: this.objectId || 0,
				attachedObjectId: this.attachedObjectId || 0,
				versionId: this.versionId || 0
			};
		}
	}

	class OnlyofficeExternalLinkItem extends BX.UI.Viewer.Item {
		constructor(options) {
			options = options || {};
			super(options);
			this.documentViewUrl = options.documentViewUrl;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.documentViewUrl = node.dataset.documentViewUrl;
		}
		getDocumentViewUrl() {
			return this.documentViewUrl;
		}
		setController(controller) {
			super.setController(controller);
			this.controller.maxParallelLoads = 1;
		}
		loadData() {
			const uid = BX.util.getRandomString(16);
			BX.SidePanel.Instance.open(this.getDocumentViewUrl(), {
				width: '100%',
				cacheable: false,
				customLeftBoundary: 30,
				allowChangeHistory: false,
				data: {
					documentEditor: true,
					uid: uid
				}
			});
			return new BX.Promise();
		}
	}

	exports.OnlyOfficeItem = OnlyOfficeItem;
	exports.OnlyofficeExternalLinkItem = OnlyofficeExternalLinkItem;

})(this.BX.Disk.Viewer = this.BX.Disk.Viewer || {});
//# sourceMappingURL=disk.onlyoffice-item.bundle.js.map
