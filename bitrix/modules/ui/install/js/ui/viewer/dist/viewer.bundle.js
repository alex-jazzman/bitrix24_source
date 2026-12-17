/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, ui_iconSet_actions, ui_iconSet_main, ui_iconSet_outline, ui_designTokens, ui_fonts_opensans, main_loader, main_popup, ui_a11y, ui_iconSet_api_core, ui_icons_generator, main_core_events) {
	'use strict';

	let Item = function () {
		function Item(rawOptions) {
			babelHelpers.classCallCheck(this, Item);
			const options = rawOptions || {};
			this.controller = null;
			this.title = options.title;
			this.src = options.src;
			this.nakedActions = main_core.Type.isArrayFilled(options.nakedActions) ? options.nakedActions : [];
			this.actions = main_core.Type.isArrayFilled(options.actions) ? options.actions : [];
			this.contentType = options.contentType;
			this.isLoaded = false;
			this.isLoading = false;
			this.isTransforming = false;
			this.isTransformationError = false;
			this.sourceNode = null;
			this.transformationTimeoutId = null;
			this.longPollingTimeoutId = null;
			this.viewerGroupBy = null;
			this.previewUrl = null;
			this.linkUrl = null;
			this.downloadUrl = null;
			this.downloadDisabled = options.downloadDisabled === true;
			this.isSeparate = false;
			this.transformationTimeout = options.transformationTimeout || 22000;
			this.layout = {
				container: null
			};
			this.onTransformationComplete = this.handleTransformationComplete.bind(this);
			this.options = options;
			this.init();
		}
		return babelHelpers.createClass(Item, [{
			key: "setController",
			value: function setController(controller) {
				if (!(controller instanceof BX.UI.Viewer.Controller)) {
					throw new TypeError("BX.UI.Viewer.Item: 'controller' has to be instance of BX.UI.Viewer.Controller.");
				}
				this.controller = controller;
			}
		}, {
			key: "setPropertiesByNode",
			value: function setPropertiesByNode(node) {
				this.title = node.dataset.title || node.title || node.alt;
				this.src = node.dataset.src;
				this.viewerGroupBy = node.dataset.viewerGroupBy;
				this.isSeparate = node.dataset.viewerSeparateItem || false;
				this.nakedActions = node.dataset.actions ? JSON.parse(node.dataset.actions) : [];
				let previewUrl = null;
				if (main_core.Type.isStringFilled(node.dataset.viewerPreview)) {
					previewUrl = node.dataset.viewerPreview;
				} else if (main_core.Type.isStringFilled(node.dataset.bxPreview)) {
					previewUrl = node.dataset.bxPreview;
				} else if (main_core.Type.isStringFilled(node.dataset.thumbSrc)) {
					previewUrl = node.dataset.thumbSrc;
				} else {
					previewUrl = this.getSourcePreviewUrl(node);
				}
				this.previewUrl = previewUrl === null || previewUrl.startsWith('data:image') ? null : previewUrl;
				this.linkUrl = node.dataset.unifiedLink ?? null;
				this.downloadDisabled = node.dataset.viewerDownloadDisabled === 'true';
			}
		}, {
			key: "getSourcePreviewUrl",
			value: function getSourcePreviewUrl(node) {
				return null;
			}
		}, {
			key: "bindSourceNode",
			value: function bindSourceNode(node) {
				this.sourceNode = node;
			}
		}, {
			key: "applyReloadOptions",
			value: function applyReloadOptions(options) {}
		}, {
			key: "isSeparateItem",
			value: function isSeparateItem() {
				return this.isSeparate;
			}
		}, {
			key: "isPullConnected",
			value: function isPullConnected() {
				const pull = main_core.Page.getRootWindow().BX?.PULL;
				if (pull) {
					if (main_core.Type.isFunction(pull.isConnected)) {
						return pull.isConnected();
					}
					const debugInfo = pull.getDebugInfoArray();
					return debugInfo.connected;
				}
				return false;
			}
		}, {
			key: "registerTransformationHandler",
			value: function registerTransformationHandler(pullTag) {
				if (this.isLoaded) {
					return;
				}
				if (this.controller.getCurrentItem() === this) {
					this.controller.setTextOnLoading(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_IN_PROGRESS'));
				}
				if (this.isPullConnected()) {
					main_core_events.EventEmitter.subscribe('onPullEvent-main', this.onTransformationComplete);
					BX.PULL.extendWatch(pullTag);
				} else {
					this.resetLongPollingTimeout();
					this.longPollingTimeoutId = setTimeout(() => {
						void main_core.ajax.promise({
							url: main_core.Uri.addParam(String(this.src), {
								ts: 'bxviewer'
							}),
							method: 'GET',
							dataType: 'json',
							headers: [{
								name: 'BX-Viewer-check-transformation',
								value: null
							}]
						}).then(response => {
							if (!response.data || !response.data.transformation) {
								this.registerTransformationHandler();
							} else {
								this.controller.reload(this, {
									forceTransformation: true
								});
							}
						});
					}, 5000);
				}
				if (this.transformationTimeoutId === null && this.isTransformationError === false) {
					this.transformationTimeoutId = setTimeout(() => {
						if (this.isLoading && this.rejectLoading) {
							this.rejectLoading({
								status: 'timeout',
								message: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
									'#DOWNLOAD_LINK#': main_core.Text.encode(String(this.getSrc()))
								}),
								item: this
							});
							this.isLoading = false;
							this.isTransformationError = true;
						}
					}, this.transformationTimeout);
				}
			}
		}, {
			key: "handleTransformationComplete",
			value: function handleTransformationComplete(event) {
				const [command] = event.getCompatData();
				if (command === 'transformationComplete' && this.isTransforming) {
					this.controller.reload(this, {
						forceTransformation: true
					});
				}
			}
		}, {
			key: "resetTransformationTimeout",
			value: function resetTransformationTimeout() {
				if (this.transformationTimeoutId) {
					clearTimeout(this.transformationTimeoutId);
				}
				this.transformationTimeoutId = null;
			}
		}, {
			key: "resetLongPollingTimeout",
			value: function resetLongPollingTimeout() {
				if (this.longPollingTimeoutId) {
					clearTimeout(this.longPollingTimeoutId);
				}
				this.longPollingTimeoutId = null;
			}
		}, {
			key: "init",
			value: function init() {}
		}, {
			key: "load",
			value: function load() {
				if (this.isLoaded) {
					return Promise.resolve(this);
				}
				if (this.isTransformationError) {
					return Promise.reject({
						item: this
					});
				}
				if (this.isLoading) {
					if (this.isTransforming && this.controller.getCurrentItem() === this) {
						this.controller.setTextOnLoading(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_IN_PROGRESS'));
					}
					return this._loadPromise;
				}
				this.isLoading = true;
				const loading = new Promise(resolve => {
					resolve(this.loadData());
				}).then(item => {
					this.isLoaded = true;
					this.isLoading = false;
					this.isTransforming = false;
					return item;
				}).catch(inputReason => {
					const reason = main_core.Type.isObject(inputReason) ? inputReason : {
						type: 'error'
					};
					this.isLoaded = false;
					this.isLoading = false;
					this.isTransforming = false;
					if (!reason.item) {
						reason.item = this;
					}
					throw reason;
				});
				this._loadPromise = new Promise((resolve, reject) => {
					this.rejectLoading = reject;
					loading.then(resolve).catch(reject);
				});
				return this._loadPromise;
			}
		}, {
			key: "listContainerModifiers",
			value: function listContainerModifiers() {
				return [];
			}
		}, {
			key: "getSrc",
			value: function getSrc() {
				return this.src;
			}
		}, {
			key: "hashCode",
			value: function hashCode(source) {
				const string = source;
				let h = 0;
				const l = Number(string.length);
				let i = 0;
				if (l > 0) {
					while (i < l) {
						h = Math.imul((h << 5) - h + string[i++].codePointAt(0), 1);
					}
				}
				return h;
			}
		}, {
			key: "generateUniqueId",
			value: function generateUniqueId() {
				return this.hashCode(this.getSrc() || '') + Math.floor(Math.random() * Math.floor(10000));
			}
		}, {
			key: "getTitle",
			value: function getTitle() {
				return this.title;
			}
		}, {
			key: "getPreviewUrl",
			value: function getPreviewUrl() {
				return this.previewUrl;
			}
		}, {
			key: "getLinkUrl",
			value: function getLinkUrl() {
				return this.linkUrl;
			}
		}, {
			key: "getCopyableText",
			value: function getCopyableText() {
				return null;
			}
		}, {
			key: "getDownloadUrl",
			value: function getDownloadUrl() {
				return this.downloadUrl === null ? this.src : this.downloadUrl;
			}
		}, {
			key: "isDownloadDisabled",
			value: function isDownloadDisabled() {
				return this.downloadDisabled;
			}
		}, {
			key: "setDownloadUrl",
			value: function setDownloadUrl(url) {
				if (main_core.Type.isStringFilled(url) || url === null) {
					this.downloadUrl = url;
				}
			}
		}, {
			key: "getGroupBy",
			value: function getGroupBy() {
				return this.viewerGroupBy;
			}
		}, {
			key: "getNakedActions",
			value: function getNakedActions() {
				return this.nakedActions;
			}
		}, {
			key: "setActions",
			value: function setActions(actions) {
				this.actions = actions;
			}
		}, {
			key: "getActions",
			value: function getActions() {
				return this.actions;
			}
		}, {
			key: "loadData",
			value: function loadData() {
				return Promise.resolve(this);
			}
		}, {
			key: "prepareToShow",
			value: function prepareToShow() {
				return Promise.resolve();
			}
		}, {
			key: "render",
			value: function render(options) {}
		}, {
			key: "renderExtraActions",
			value: function renderExtraActions() {}
		}, {
			key: "getMoreMenuItems",
			value: function getMoreMenuItems() {
				return [];
			}
		}, {
			key: "getContentWidth",
			value: function getContentWidth() {}
		}, {
			key: "handleKeyPress",
			value: function handleKeyPress(event) {}
		}, {
			key: "isSwipeTakenByTarget",
			value: function isSwipeTakenByTarget(target) {
				return false;
			}
		}, {
			key: "handleClickOnItemContainer",
			value: function handleClickOnItemContainer(event) {}
		}, {
			key: "handleResize",
			value: function handleResize() {}
		}, {
			key: "asFirstToShow",
			value: function asFirstToShow() {}
		}, {
			key: "afterRender",
			value: function afterRender() {}
		}, {
			key: "beforeHide",
			value: function beforeHide() {}
		}, {
			key: "destroy",
			value: function destroy() {
				this.resetTransformationTimeout();
				this.resetLongPollingTimeout();
				main_core_events.EventEmitter.unsubscribe('onPullEvent-main', this.onTransformationComplete);
			}
		}, {
			key: "abort",
			value: function abort() {
				return false;
			}
		}]);
	}();

	const IMAGE_MIN_SCALE = 1;
	const IMAGE_MAX_SCALE = 4;
	const IMAGE_MIN_SCALE_SNAP = 1.01;
	class Image extends Item {
		constructor(rawOptions) {
			const options = rawOptions || {};
			super(rawOptions);
			this.resizedSrc = options.resizedSrc;
			this.width = options.width;
			this.height = options.height;
			this.scale = 1;
			this.rotation = 0;
			this.translate = {
				x: 0,
				y: 0
			};
			this.panning = false;
			this.imageNode = null;
			this.layout = {
				container: null,
				actions: null
			};
			this.xhr = null;
			this.onPointerDownHandler = null;
			this.onPointerMoveHandler = null;
			this.onPointerUpHandler = null;
			this.pointerDocument = null;
			this.pointerPosition = null;
			this.pointerId = null;
			this.directGestureTimeoutId = null;
			this.pendingGesture = null;
			this.pendingGestureFrameId = null;
			this.gestureScale = null;
			this.isControlsSizeOutdated = false;
			this.gestureLayout = null;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.src = node.dataset.src || node.src;
			this.width = node.dataset.width;
			this.height = node.dataset.height;
			if (!main_core.Type.isUndefined(node.dataset.viewerResized)) {
				this.resizedSrc = this.src;
			}
		}
		getSourcePreviewUrl(node) {
			return main_core.Type.isStringFilled(node.src) ? node.src : null;
		}
		applyReloadOptions(options) {
			this.controller.unsetCachedData(this.src);
		}
		tryToExportResizedSrcFromSourceNode() {
			const paddingHeight = 210;
			if (!(this.sourceNode instanceof window.Image)) {
				return;
			}
			if (!this.sourceNode.naturalWidth || this.sourceNode.src.startsWith('data:image')) {
				return;
			}
			if (this.sourceNode.src === this.src) {
				this.resizedSrc = this.src;
			} else if (!this.sourceNode.src.endsWith('.gif') && !this.sourceNode.src.endsWith('.webp')) {
				const offsetHeight = this.controller.getItemContainer().offsetHeight;
				const offsetWidth = this.controller.getItemContainer().offsetWidth;
				const scale = offsetHeight / offsetWidth;
				const realMaxHeight = offsetHeight - paddingHeight;
				const realMaxWidth = realMaxHeight / scale;
				if (this.sourceNode.naturalWidth >= realMaxWidth || this.sourceNode.naturalHeight >= realMaxHeight) {
					this.resizedSrc = this.sourceNode.src;
				}
			}
		}
		loadData() {
			return new Promise((resolve, reject) => {
				const handleImageError = () => {
					reject({
						item: this,
						type: 'error'
					});
				};
				if (!main_core.Type.isStringFilled(this.resizedSrc)) {
					if (this.shouldRunLocalResize()) {
						this.tryToExportResizedSrcFromSourceNode();
						const cachedData = this.controller.getCachedData(this.src);
						if (cachedData) {
							this.resizedSrc = cachedData.resizedSrc;
						}
					} else {
						this.resizedSrc = this.src;
					}
				}
				if (this.resizedSrc) {
					this.imageNode = new window.Image();
					this.imageNode.className = 'ui-viewer-image';
					this.imageNode.draggable = false;
					this.imageNode.onload = () => {
						resolve(this);
					};
					this.imageNode.onabort = handleImageError;
					this.imageNode.onerror = handleImageError;
					this.imageNode.src = this.resizedSrc;
				} else {
					const xhr = new XMLHttpRequest();
					this.xhr = xhr;
					xhr.onreadystatechange = () => {
						if (xhr.readyState !== XMLHttpRequest.DONE) {
							return;
						}
						if ((xhr.status === 200 || xhr.status === 0) && main_core.Type.isBlob(xhr.response) && /^image\/[\d.a-z-]+$/i.test(xhr.response.type)) {
							const blobUrl = URL.createObjectURL(xhr.response);
							this.resizedSrc = blobUrl;
							this.imageNode = new window.Image();
							this.imageNode.className = 'ui-viewer-image';
							this.imageNode.draggable = false;
							this.imageNode.onload = () => {
								resolve(this);
							};
							const handleDecodeError = () => {
								URL.revokeObjectURL(blobUrl);
								this.resizedSrc = undefined;
								this.controller.unsetCachedData(this.src);
								handleImageError();
							};
							this.imageNode.onabort = handleDecodeError;
							this.imageNode.onerror = handleDecodeError;
							this.imageNode.src = blobUrl;
							this.controller.setCachedData(this.src, {
								resizedSrc: this.resizedSrc
							});
						} else {
							handleImageError();
						}
					};
					xhr.open('GET', main_core.Uri.addParam(String(this.src), {
						ts: 'bxviewer'
					}), true);
					xhr.responseType = 'blob';
					xhr.setRequestHeader('BX-Viewer-image', 'x');
					xhr.send();
				}
			});
		}
		abort() {
			if (this.xhr !== null && !this.isLoaded) {
				this.xhr.abort();
				this.xhr = null;
				return true;
			}
			return false;
		}
		shouldRunLocalResize() {
			return !this.controller.isExternalLink(this.src);
		}
		render() {
			const item = document.createDocumentFragment();
			item.append(this.imageNode);
			this.imageNode.alt = this.title ?? '';
			return item;
		}
		getMoreMenuItems() {
			if (this.title) {
				return [{
					text: main_core.Loc.getMessage('JS_UI_VIEWER_IMAGE_VIEW_FULL_SIZE_MSGVER_1'),
					href: main_core.Uri.addParam(String(this.src), {
						ts: 'bxviewer',
						ibxShowImage: 1
					}),
					target: '_blank',
					onclick: () => {
						this.controller.moreMenu?.close();
					}
				}];
			}
			return [];
		}
		renderExtraActions() {
			if (this.layout.actions === null) {
				this.layout.actions = main_core.Tag.render`
				<div class="ui-viewer-image-extra-actions">
					<div
						class="ui-viewer-action-btn"
						onclick="${this.handleZoomOut.bind(this)}"
						title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_OUT'))}"
					>
						<div class="ui-icon-set --zoom-out ui-viewer-action-btn-icon"></div>
					</div>
					<div
						class="ui-viewer-action-btn"
						onclick="${this.handleZoomIn.bind(this)}"
						title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_IN'))}"
					>
						<div class="ui-icon-set --zoom-in ui-viewer-action-btn-icon"></div>
					</div>
					<div
						class="ui-viewer-action-btn"
						onclick="${this.handleRotate.bind(this)}"
						title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_ROTATE'))}"
					>
						<div class="ui-icon-set --image-rotate-left ui-viewer-action-btn-icon"></div>
					</div>
				</div>
			`;
			}
			return this.layout.actions;
		}
		getContentWidth() {
			return Promise.resolve(this.imageNode.offsetWidth * this.scale);
		}
		afterRender() {
			this.applyTransform();
		}
		enablePanning() {
			if (this.panning) {
				return;
			}
			this.onPointerDownHandler = this.handlePointerDown.bind(this);
			if (this.imageNode) {
				main_core.Event.bind(this.imageNode, 'pointerdown', this.onPointerDownHandler);
			}
			this.panning = true;
		}
		disablePanning() {
			this.handlePointerUp();
			if (!this.panning) {
				return;
			}
			if (this.imageNode && this.onPointerDownHandler) {
				main_core.Event.unbind(this.imageNode, 'pointerdown', this.onPointerDownHandler);
			}
			this.onPointerDownHandler = null;
			this.panning = false;
		}
		handleKeyPress(event) {
			if (!this.isLoaded) {
				return false;
			}
			if (event.code === 'Equal') {
				event.preventDefault();
				event.stopPropagation();
				this.zoomIn();
				return true;
			}
			if (event.code === 'Minus') {
				event.preventDefault();
				event.stopPropagation();
				this.zoomOut();
				return true;
			}
			return false;
		}
		handleClickOnItemContainer(event) {
			if (!this.panning) {
				this.controller.close();
			}
		}
		handlePointerDown(event) {
			if (event.button !== 0 || this.pointerId !== null && event.pointerId !== this.pointerId) {
				return;
			}
			this.endDirectGesture();
			this.handlePointerUp();
			this.pointerId = event.pointerId;
			this.pointerPosition = {
				x: event.clientX,
				y: event.clientY
			};
			this.onPointerMoveHandler = this.handlePointerMove.bind(this);
			this.onPointerUpHandler = this.handlePointerUp.bind(this);
			this.pointerDocument = this.imageNode.ownerDocument;
			main_core.Event.bind(this.pointerDocument, 'pointermove', this.onPointerMoveHandler);
			main_core.Event.bind(this.pointerDocument, 'pointerup', this.onPointerUpHandler);
			main_core.Event.bind(this.pointerDocument, 'pointercancel', this.onPointerUpHandler);
		}
		handlePointerMove(event) {
			if (!this.pointerPosition || event.pointerId !== this.pointerId) {
				return;
			}
			if ((event.buttons & 1) === 0) {
				this.handlePointerUp();
				return;
			}
			const dx = event.clientX - this.pointerPosition.x;
			const dy = event.clientY - this.pointerPosition.y;
			this.pointerPosition = {
				x: event.clientX,
				y: event.clientY
			};
			this.beginDirectGesture();
			this.queuePan(dx, dy);
		}
		handlePointerUp(event) {
			if (event && event.pointerId !== this.pointerId) {
				return;
			}
			if (this.pointerPosition) {
				this.flushPendingGesture();
			}
			if (this.pointerDocument && this.onPointerMoveHandler && this.onPointerUpHandler) {
				main_core.Event.unbind(this.pointerDocument, 'pointermove', this.onPointerMoveHandler);
				main_core.Event.unbind(this.pointerDocument, 'pointerup', this.onPointerUpHandler);
				main_core.Event.unbind(this.pointerDocument, 'pointercancel', this.onPointerUpHandler);
			}
			this.pointerDocument = null;
			this.pointerPosition = null;
			this.pointerId = null;
			this.onPointerMoveHandler = null;
			this.onPointerUpHandler = null;
		}
		beginDirectGesture() {
			const view = this.getView();
			if (!this.isLoaded || !view) {
				return;
			}
			view.clearTimeout(this.directGestureTimeoutId);
			if (!main_core.Dom.hasClass(this.imageNode, '--direct-gesture')) {
				this.finishTransformAnimations();
				main_core.Dom.addClass(this.imageNode, '--direct-gesture');
				this.applyTransform();
			}
			if (!this.gestureLayout) {
				const rect = this.imageNode.getBoundingClientRect();
				this.gestureLayout = {
					width: this.imageNode.offsetWidth,
					height: this.imageNode.offsetHeight,
					centerX: rect.left + rect.width / 2 - this.translate.x,
					centerY: rect.top + rect.height / 2 - this.translate.y,
					viewport: this.controller.getImageViewportSize(view)
				};
			}
			this.directGestureTimeoutId = view.setTimeout(() => this.endDirectGesture(), 150);
		}
		finishTransformAnimations() {
			this.imageNode.getAnimations().forEach(animation => {
				if (animation.effect.getComputedTiming().endTime !== Infinity) {
					animation.finish();
				}
			});
		}
		queueZoom(factor, clientX, clientY) {
			if (!Number.isFinite(factor) || factor <= 0) {
				return;
			}
			const pending = this.getPendingGesture();
			if (pending) {
				pending.zoom *= factor;
				pending.clientX = clientX;
				pending.clientY = clientY;
			}
		}
		queuePan(dx, dy) {
			const pending = this.getPendingGesture();
			if (pending) {
				pending.dx += dx;
				pending.dy += dy;
			}
		}
		getPendingGesture() {
			const view = this.getView();
			if (!this.pendingGesture && view) {
				this.pendingGesture = {
					zoom: 1,
					clientX: 0,
					clientY: 0,
					dx: 0,
					dy: 0
				};
				this.pendingGestureFrameId = view.requestAnimationFrame(() => this.flushPendingGesture());
			}
			return this.pendingGesture;
		}
		flushPendingGesture() {
			const pending = this.pendingGesture;
			this.cancelPendingGesture();
			if (!pending) {
				return;
			}
			if (pending.zoom !== 1) {
				this.gestureScale = this.limitScale((this.gestureScale ?? this.scale) * pending.zoom);
				this.zoomAt(this.gestureScale, pending.clientX, pending.clientY);
			}
			if (pending.dx !== 0 || pending.dy !== 0) {
				this.panBy(pending.dx, pending.dy);
			}
		}
		cancelPendingGesture() {
			this.getView()?.cancelAnimationFrame(this.pendingGestureFrameId);
			this.pendingGestureFrameId = null;
			this.pendingGesture = null;
		}
		endDirectGesture() {
			this.flushPendingGesture();
			const view = this.getView();
			if (view) {
				view.clearTimeout(this.directGestureTimeoutId);
			}
			this.directGestureTimeoutId = null;
			this.gestureLayout = null;
			this.gestureScale = null;
			if (this.imageNode && main_core.Dom.hasClass(this.imageNode, '--direct-gesture')) {
				this.imageNode.getBoundingClientRect();
				main_core.Dom.removeClass(this.imageNode, '--direct-gesture');
				this.imageNode.getBoundingClientRect();
			}
			if (this.isControlsSizeOutdated) {
				this.isControlsSizeOutdated = false;
				this.controller.adjustControlsSize(this.getContentWidth());
			}
		}
		abortDirectGesture() {
			this.cancelPendingGesture();
			this.isControlsSizeOutdated = false;
			this.endDirectGesture();
		}
		beforeHide() {
			this.abortDirectGesture();
			this.handlePointerUp();
		}
		destroy() {
			this.abortDirectGesture();
			this.disablePanning();
			super.destroy();
		}
		getView() {
			return this.imageNode?.ownerDocument.defaultView ?? null;
		}
		clampTranslate() {
			this.scale = Number.isFinite(this.scale) ? this.limitScale(this.scale) : IMAGE_MIN_SCALE;
			this.rotation = Number.isFinite(this.rotation) ? this.rotation : 0;
			const view = this.getView();
			if (!this.isLoaded || !view) {
				this.resetTranslate();
				return;
			}
			const viewport = this.gestureLayout?.viewport ?? this.controller.getImageViewportSize(view);
			let imageWidth = this.gestureLayout?.width ?? this.imageNode.offsetWidth;
			let imageHeight = this.gestureLayout?.height ?? this.imageNode.offsetHeight;
			if (imageWidth <= 0 || imageHeight <= 0 || viewport.width <= 0 || viewport.height <= 0) {
				this.resetTranslate();
				return;
			}
			if (this.getNormalizedRotation() % 180 !== 0) {
				[imageWidth, imageHeight] = [imageHeight, imageWidth];
			}
			const maxX = Math.max(0, (imageWidth * this.scale - viewport.width) / 2);
			const maxY = Math.max(0, (imageHeight * this.scale - viewport.height) / 2);
			this.translate.x = Number.isFinite(this.translate.x) ? Math.min(maxX, Math.max(-maxX, this.translate.x)) : 0;
			this.translate.y = Number.isFinite(this.translate.y) ? Math.min(maxY, Math.max(-maxY, this.translate.y)) : 0;
		}
		zoomAt(scale, clientX, clientY) {
			if (!this.isLoaded || !this.getView() || !Number.isFinite(scale) || !Number.isFinite(clientX) || !Number.isFinite(clientY) || (this.gestureLayout?.width ?? this.imageNode.offsetWidth) <= 0 || (this.gestureLayout?.height ?? this.imageNode.offsetHeight) <= 0) {
				return;
			}
			let centerX = this.gestureLayout?.centerX;
			let centerY = this.gestureLayout?.centerY;
			if (this.gestureLayout) {
				this.clampTranslate();
			} else {
				this.finishTransformAnimations();
				this.applyTransform();
				const rect = this.imageNode.getBoundingClientRect();
				centerX = rect.left + rect.width / 2 - this.translate.x;
				centerY = rect.top + rect.height / 2 - this.translate.y;
			}
			const x = clientX - centerX;
			const y = clientY - centerY;
			let nextScale = this.limitScale(scale);
			if (nextScale < IMAGE_MIN_SCALE_SNAP) {
				nextScale = IMAGE_MIN_SCALE;
			}
			const ratio = nextScale / this.scale;
			this.translate.x = x - (x - this.translate.x) * ratio;
			this.translate.y = y - (y - this.translate.y) * ratio;
			this.scale = nextScale;
			if (this.scale === IMAGE_MIN_SCALE) {
				this.resetTranslate();
			}
			this.applyTransform();
			this.togglePanning();
			if (main_core.Dom.hasClass(this.imageNode, '--direct-gesture')) {
				this.isControlsSizeOutdated = true;
			} else {
				this.controller.adjustControlsSize(this.getContentWidth());
			}
		}
		panBy(dx, dy) {
			if (!this.isLoaded || !this.imageNode || !Number.isFinite(dx) || !Number.isFinite(dy)) {
				return;
			}
			this.translate.x += dx;
			this.translate.y += dy;
			this.applyTransform();
		}
		handleResize() {
			this.gestureLayout = null;
			this.applyTransform();
		}
		applyTransform() {
			this.clampTranslate();
			if (!this.isLoaded || !this.imageNode) {
				return;
			}
			main_core.Dom.style(this.imageNode, 'translate', `${this.translate.x}px ${this.translate.y}px`);
			main_core.Dom.style(this.imageNode, 'scale', this.scale);
			main_core.Dom.style(this.imageNode, 'rotate', `${this.rotation}deg`);
		}
		isZoomed() {
			return this.scale > IMAGE_MIN_SCALE;
		}
		limitScale(scale) {
			return Math.min(IMAGE_MAX_SCALE, Math.max(IMAGE_MIN_SCALE, scale));
		}
		resetTranslate() {
			this.translate.x = 0;
			this.translate.y = 0;
		}
		getNormalizedRotation() {
			return (this.rotation % 360 + 360) % 360;
		}
		togglePanning() {
			if (this.isZoomed() || this.getNormalizedRotation() !== 0) {
				this.enablePanning();
			} else {
				this.disablePanning();
			}
		}
		zoomIn() {
			this.endDirectGesture();
			this.scale = this.limitScale(this.scale + 1);
			this.applyTransform();
			this.togglePanning();
			this.controller.adjustControlsSize(this.getContentWidth());
		}
		zoomOut() {
			this.endDirectGesture();
			this.scale = this.limitScale(this.scale - 1);
			this.resetTranslate();
			this.applyTransform();
			this.togglePanning();
			this.controller.adjustControlsSize(this.getContentWidth());
		}
		rotate() {
			this.endDirectGesture();
			this.rotation -= 90;
			this.resetTranslate();
			this.applyTransform();
			this.togglePanning();
		}
		handleZoomOut() {
			this.zoomOut();
		}
		handleZoomIn() {
			this.zoomIn();
		}
		handleRotate() {
			this.rotate();
		}
	}

	const imageGestureEvents = ['wheel', 'gesturestart', 'gesturechange', 'gestureend'];
	const SAFARI_GESTURE_TIMEOUT = 1000;
	const WHEEL_PINCH_DELTA_PER_E = 100;
	const WHEEL_PINCH_MIN_FACTOR = 0.75;
	const WHEEL_PINCH_MAX_FACTOR = 1.25;
	let Controller = function () {
		function Controller(options) {
			babelHelpers.classCallCheck(this, Controller);
			this.items = [];
			this.currentIndex = null;
			this.handlers = {
				handleCarouselItemError: this.handleCarouselItemError.bind(this)
			};
			this.baseContainer = options.baseContainer || document.body;
			this.setItems(options.items || []);
			this.isBodyPaddingAdded = null;
			this.isScrollLocked = false;
			this.bodyOverflowBeforeLock = null;
			this.cycleMode = Object.prototype.hasOwnProperty.call(options, 'cycleMode') ? options.cycleMode : true;
			this.stretch = Object.prototype.hasOwnProperty.call(options, 'stretch') ? options.stretch : false;
			this.cachedData = {};
			this.optionsByGroup = {};
			this.layout = {
				container: null,
				content: null,
				inner: null,
				title: null,
				itemContainer: null,
				next: null,
				prev: null,
				close: null,
				copyLinkIcon: null,
				copyLinkButton: null,
				copyLinkHint: null,
				copyTextIcon: null,
				copyTextButton: null,
				copyTextHint: null,
				downloadBtn: null,
				moreBtn: null,
				error: null,
				loader: null,
				loaderContainer: null,
				loaderText: null,
				defaultActions: null,
				extraActions: null,
				carouselItems: null,
				carouselContainer: null,
				carouselScrollable: null
			};
			this.actionPanel = {
				getItemById: () => {}
			};
			this.maxParallelLoads = 3;
			this.loadingItems = new Set();
			this.moreMenu = null;
			this.eventsAlreadyBinded = false;
			this.pinchZoomHandler = null;
			this.pageZoomGuardHandler = null;
			this.pageZoomGuardTarget = null;
			this.imageGesturesTarget = null;
			this.imageGesturesItem = null;
			this.safariGestureScale = null;
			this.safariGestureTime = 0;
			this.showGeneration = 0;
			this.copyHintTimers = {};
			this.closeCleanupHandler = null;
			this.init();
		}
		return babelHelpers.createClass(Controller, [{
			key: "buildItemListByNode",
			value: function buildItemListByNode(node) {
				let nodes = [];
				if (this.isSeparateItem(node)) {
					nodes = [node];
				} else if (node.dataset.viewerGroupBy) {
					const groupSelector = `[data-viewer][data-viewer-group-by="${CSS.escape(node.dataset.viewerGroupBy)}"]`;
					nodes = [].slice.call(node.ownerDocument.querySelectorAll(groupSelector));
				} else {
					nodes = [node];
				}
				return this.loadExtensions(this.collectExtensionsForItems(nodes)).then(() => {
					return nodes.map(node => {
						return BX.UI.Viewer.buildItemByNode(node);
					});
				});
			}
		}, {
			key: "isSeparateItem",
			value: function isSeparateItem(node) {
				return node.dataset.viewerSeparateItem;
			}
		}, {
			key: "shouldProcessSeparateMode",
			value: function shouldProcessSeparateMode(items) {
				return items.length === 1 && items[0].isSeparateItem();
			}
		}, {
			key: "shouldRunViewer",
			value: function shouldRunViewer(node) {
				if (!main_core.Type.isDomNode(node) || !node.dataset) {
					return false;
				}
				return Object.prototype.hasOwnProperty.call(node.dataset, 'viewer');
			}
		}, {
			key: "collectExtensionsForItems",
			value: function collectExtensionsForItems(nodes) {
				const extensionSet = new Set();
				nodes.forEach(node => {
					if (main_core.Type.isString(node.dataset.viewerExtension)) {
						extensionSet.add(node.dataset.viewerExtension);
					}
				});
				const extensions = [];
				extensionSet.forEach(ext => {
					if (shouldLoadExtensions(ext)) {
						extensions.push(ext);
					}
				});
				return extensions;
			}
		}, {
			key: "extractTargetFromEvent",
			value: function extractTargetFromEvent(event) {
				let target = main_core.getEventTarget(event);
				let shouldRunViewer = false;
				let maxDepth = 8;
				do {
					if (this.shouldRunViewer(target)) {
						shouldRunViewer = true;
						break;
					}
					target = target.parentNode;
					maxDepth--;
				} while (maxDepth > 0 && target);
				return shouldRunViewer ? target : null;
			}
		}, {
			key: "handleDocumentClick",
			value: function handleDocumentClick(event) {
				const target = this.extractTargetFromEvent(event);
				if (!target) {
					return undefined;
				}
				if (target.tagName !== 'A' && target.closest('a[target="_blank"]')) {
					return false;
				}
				event.preventDefault();
				try {
					if (!ui_a11y.InteractivityChecker.isFocusable(target)) {
						target.setAttribute('tabindex', '-1');
					}
					target.focus({
						preventScroll: true
					});
				} catch {
				}
				void this.buildItemListByNode(target).then(items => {
					if (items.length === 0) {
						return;
					}
					if (this.shouldProcessSeparateMode(items)) {
						void this.setItems(items).then(() => {
							this.openSeparate(0);
						});
						return;
					}
					if (main_core.Browser.isMac() && event.metaKey || event.ctrlKey) {
						this.runActionByNode(target, 'download');
					} else {
						void this.setItems(items).then(() => {
							this.open(this.getIndexByNode(target));
						});
					}
				});
				return undefined;
			}
		}, {
			key: "bindEvents",
			value: function bindEvents() {
				if (this.eventsAlreadyBinded) {
					return;
				}
				this.eventsAlreadyBinded = true;
				this.handlers.keyPress = this.handleKeyPress.bind(this);
				this.handlers.touchStart = this.handleTouchStart.bind(this);
				this.handlers.touchEnd = this.handleTouchEnd.bind(this);
				this.handlers.resize = this.handleWindowResize.bind(this);
				this.handlers.showNext = this.showNext.bind(this);
				this.handlers.showPrev = this.showPrev.bind(this);
				this.handlers.close = this.close.bind(this);
				this.handlers.copyLink = this.copyLink.bind(this);
				this.handlers.copyText = this.copyText.bind(this);
				this.handlers.handleClickOnItemContainer = this.handleClickOnItemContainer.bind(this);
				this.handlers.handleSliderCloseByEsc = this.handleSliderCloseByEsc.bind(this);
				main_core.Event.bind(document, 'keydown', this.handlers.keyPress);
				main_core.Event.bind(window, 'resize', this.handlers.resize);
				main_core.Event.bind(this.getItemContainer(), 'touchstart', this.handlers.touchStart, {
					passive: true
				});
				main_core.Event.bind(this.getItemContainer(), 'touchend', this.handlers.touchEnd);
				main_core.Event.bind(this.getItemContainer(), 'click', this.handlers.handleClickOnItemContainer);
				main_core.Event.bind(this.getNextButton(), 'click', this.handlers.showNext);
				main_core.Event.bind(this.getPrevButton(), 'click', this.handlers.showPrev);
				main_core.Event.bind(this.getCloseButton(), 'click', this.handlers.close);
				main_core.Event.bind(this.getCopyLinkButton(), 'click', this.handlers.copyLink);
				main_core.Event.bind(this.getCopyTextButton(), 'click', this.handlers.copyText);
				main_core.addCustomEvent(window, 'SidePanel.Slider:onCloseByEsc', this.handlers.handleSliderCloseByEsc);
			}
		}, {
			key: "handleVisibleControls",
			value: function handleVisibleControls(ev) {
				if (main_core.Browser.isMobile() || main_core.Dom.hasClass(document.documentElement, 'bx-touch')) {
					return;
				}
				if (this._timerIdReadingMode) {
					clearTimeout(this._timerIdReadingMode);
				}
				if (!this.cursorInPerimeter(ev) || main_core.findParent(ev.target, {
					className: 'ui-viewer-next'
				}) || main_core.findParent(ev.target, {
					className: 'ui-viewer-prev'
				})) {
					this.disableReadingMode();
				} else {
					this._timerIdReadingMode = setTimeout(() => {
						this.enableReadingMode();
					}, 2800);
				}
			}
		}, {
			key: "handleMoreBtnClick",
			value: function handleMoreBtnClick() {
				if (this.moreMenu === null) {
					const item = this.getCurrentItem();
					const menuItems = [...item.getMoreMenuItems(), ...this.createMoreMenuItems(item)];
					if (menuItems.length === 0) {
						return;
					}
					this.moreMenu = new main_popup.Menu({
						angle: true,
						minWidth: 150,
						bindElement: this.getMoreButton(),
						offsetLeft: 30,
						offsetTop: -20,
						items: menuItems,
						cacheable: false,
						events: {
							onDestroy: () => {
								this.moreMenu = null;
							}
						}
					});
				}
				this.moreMenu.show();
			}
		}, {
			key: "enableReadingMode",
			value: function enableReadingMode(withTimer) {
				if (main_core.Browser.isMobile() || !this.isOnTop()) {
					return;
				}
				if (withTimer) {
					this._timerIdReadingMode = setTimeout(() => {
						main_core.Dom.addClass(this.layout.container, 'ui-viewer-reading-mode');
					}, 5000);
					return;
				}
				main_core.Dom.addClass(this.layout.container, 'ui-viewer-reading-mode');
			}
		}, {
			key: "disableReadingMode",
			value: function disableReadingMode() {
				if (this._timerIdReadingMode) {
					clearTimeout(this._timerIdReadingMode);
				}
				main_core.Dom.removeClass(this.layout.container, 'ui-viewer-reading-mode');
			}
		}, {
			key: "cursorInPerimeter",
			value: function cursorInPerimeter(ev) {
				let offsetVertical = document.body.clientHeight / 100 * 30;
				let offsetHorizontal = document.body.clientWidth / 100 * 30;
				if (offsetHorizontal < 300) {
					offsetHorizontal = 300;
				}
				if (offsetVertical < 300) {
					offsetVertical = 300;
				}
				return !(ev.y < offsetVertical || ev.y > document.body.clientHeight - offsetVertical || ev.x < offsetHorizontal || ev.x > document.body.clientWidth - offsetHorizontal);
			}
		}, {
			key: "handleSliderCloseByEsc",
			value: function handleSliderCloseByEsc(event) {
				if (this.isOpen() && this.getZindex() > event.getSlider().getZindex()) {
					event.denyAction();
				}
			}
		}, {
			key: "adjustViewport",
			value: function adjustViewport() {
				const viewportNode = document.querySelector('[name="viewport"]');
				if (!viewportNode) {
					return;
				}
				this._viewportContent = viewportNode.getAttribute('content');
				viewportNode.setAttribute('content', 'width=device-width, user-scalable=no');
			}
		}, {
			key: "restoreViewport",
			value: function restoreViewport() {
				const viewportNode = document.querySelector('[name="viewport"]');
				if (!this._viewportContent || !viewportNode) {
					return;
				}
				viewportNode.setAttribute('content', this._viewportContent);
			}
		}, {
			key: "unbindEvents",
			value: function unbindEvents() {
				if (!this.eventsAlreadyBinded) {
					return;
				}
				this.eventsAlreadyBinded = false;
				const handlers = this.handlers;
				main_core.Event.unbind(document, 'keydown', handlers.keyPress);
				main_core.Event.unbind(window, 'resize', handlers.resize);
				main_core.Event.unbind(this.getItemContainer(), 'touchstart', handlers.touchStart);
				main_core.Event.unbind(this.getItemContainer(), 'touchend', handlers.touchEnd);
				main_core.Event.unbind(this.getItemContainer(), 'click', handlers.handleClickOnItemContainer);
				main_core.Event.unbind(this.getNextButton(), 'click', handlers.showNext);
				main_core.Event.unbind(this.getPrevButton(), 'click', handlers.showPrev);
				main_core.Event.unbind(this.getCloseButton(), 'click', handlers.close);
				main_core.Event.unbind(this.getCopyLinkButton(), 'click', handlers.copyLink);
				main_core.Event.unbind(this.getCopyTextButton(), 'click', handlers.copyText);
				main_core.removeCustomEvent(window, 'SidePanel.Slider:onCloseByEsc', handlers.handleSliderCloseByEsc);
			}
		}, {
			key: "init",
			value: function init() {}
		}, {
			key: "openByNode",
			value: function openByNode(node) {
				void this.buildItemListByNode(node).then(items => {
					if (items.length === 0) {
						return;
					}
					if (this.shouldProcessSeparateMode(items)) {
						void this.setItems(items).then(() => {
							this.openSeparate(0);
						});
						return;
					}
					void this.setItems(items).then(() => {
						this.open(this.getIndexByNode(node));
					});
				});
			}
		}, {
			key: "runActionByNode",
			value: function runActionByNode(node, actionId, additionalParams) {
				void this.buildItemListByNode(node).then(items => {
					if (items.length === 0) {
						return;
					}
					void this.setItems(items).then(() => {
						this.runAction(this.getIndexByNode(node), actionId, additionalParams);
					});
				});
			}
		}, {
			key: "runAction",
			value: function runAction(index, actionId, additionalParams) {
				const item = this.getItemByIndex(index);
				if (!item) {
					return;
				}
				if (actionId === 'download') {
					if (item.isDownloadDisabled()) {
						return;
					}
					window.open(item.getDownloadUrl(), this.isExternalLink(item.getDownloadUrl()) ? '_blank' : '_self');
					return;
				}
				const actionToRun = item.getActions().find(action => {
					return action.id === actionId;
				});
				if (!main_core.Type.isFunction(actionToRun?.action)) {
					return;
				}
				actionToRun.action.call(this, item, additionalParams);
			}
		}, {
			key: "getZindex",
			value: function getZindex() {
				const container = this.getViewerContainer();
				if (!container.parentNode) {
					return 0;
				}
				const component = main_core.ZIndexManager.getComponent(container);
				return component.getZIndex();
			}
		}, {
			key: "setItems",
			value: function setItems(items) {
				const hasValidItems = main_core.Type.isArray(items);
				if (!hasValidItems) {
					throw new Error("BX.UI.Viewer.Controller.setItems: 'items' has to be Array.");
				}
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onSetItems', [this, items]);
				if (this.items !== null) {
					this.items.forEach(item => {
						item.destroy();
					});
				}
				this.items = items;
				this.items.forEach(item => {
					item.setController(this);
				});
				return this.loadExtensions(this.collectExtensionsForAction(items));
			}
		}, {
			key: "loadExtensions",
			value: function loadExtensions(extensions) {
				return main_core.Runtime.loadExtension(extensions);
			}
		}, {
			key: "collectExtensionsForAction",
			value: function collectExtensionsForAction(items) {
				const extensionSet = new Set();
				items.forEach(item => {
					const actions = item.getActions() || [];
					actions.forEach(action => {
						if (!action.extension) {
							return;
						}
						if (!main_core.Type.isArray(action.extension)) {
							Object.assign(action, {
								extension: [action.extension]
							});
						}
						action.extension.forEach(ext => {
							extensionSet.add(ext);
						});
					});
				});
				const extensions = [];
				extensionSet.forEach(ext => {
					if (shouldLoadExtensions(ext)) {
						extensions.push(ext);
					}
				});
				return extensions;
			}
		}, {
			key: "appendItem",
			value: function appendItem(item) {
				if (!(item instanceof Item)) {
					throw new TypeError("BX.UI.Viewer.Controller.appendItem: 'item' has to be instance of BX.UI.Viewer.Item.");
				}
				item.setController(this);
				this.items.push(item);
			}
		}, {
			key: "reloadItem",
			value: function reloadItem(item, rawOptions) {
				const options = rawOptions || {};
				if (!(item instanceof Item)) {
					throw new TypeError("BX.UI.Viewer.Controller.reloadItem: 'item' has to be instance of BX.UI.Viewer.Item.");
				}
				const index = this.items.indexOf(item);
				if (index === -1) {
					throw new Error("BX.UI.Viewer.Controller.reloadItem: there is no 'item' in items to reload.");
				}
				let newItem = null;
				if (item.sourceNode) {
					newItem = BX.UI.Viewer.buildItemByNode(item.sourceNode);
				} else {
					newItem = new item.constructor(item.options);
				}
				item.destroy();
				newItem.setController(this);
				newItem.applyReloadOptions(options);
				this.items[index] = newItem;
				if (index === this.currentIndex) {
					this.updateCopyTextButton(newItem);
				}
			}
		}, {
			key: "show",
			value: function show(rawIndex, rawOptions) {
				let index = rawIndex;
				if (!this._isOpen) {
					return;
				}
				const options = rawOptions || {};
				if (main_core.Type.isUndefined(index)) {
					index = 0;
				}
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onBeforeShow', [this, index]);
				const item = this.getItemByIndex(index);
				if (!item) {
					return;
				}
				const generation = ++this.showGeneration;
				this.hideCopyResultHints();
				const isStale = () => !this._isOpen || generation !== this.showGeneration || this.getCurrentItem() !== item;
				this.unbindImageGestures();
				if (item instanceof Image) {
					this.listenImageGestures();
				}
				this.hideErrorBlock();
				this.hideCurrentItem();
				this.disableReadingMode();
				this.showLoading();
				const moveToStart = index === 0 && this.currentIndex === this.items.length - 1;
				const moveToEnd = this.currentIndex === 0 && index === this.items.length - 1;
				const direction = index < this.currentIndex && !moveToStart || moveToEnd ? 'backward' : 'forward';
				this.currentIndex = index;
				this.updateActions(this.getCurrentItem());
				this.observeItemLoading(item);
				const title = item.getTitle();
				this.setTitle(main_core.Type.isStringFilled(title) ? title : '');
				item.load().then(loadedItem => {
					this.unobserveItemLoading(item);
					if (isStale() || loadedItem !== item) {
						return null;
					}
					return new Promise(resolve => {
						resolve(loadedItem.prepareToShow());
					}).catch(inputReason => {
						const reason = main_core.Type.isObject(inputReason) ? inputReason : {
							type: 'error'
						};
						reason.item ??= loadedItem;
						throw reason;
					}).then(() => {
						if (isStale()) {
							return;
						}
						this.processShowItem(loadedItem, options);
						if (isStale()) {
							return;
						}
						if (options.asFirstToShow) {
							loadedItem.asFirstToShow();
						}
						this.bindImageGestures(loadedItem);
						this.processPreload(index, direction);
					});
				}).catch(reason => {
					this.unobserveItemLoading(item);
					if (isStale()) {
						return;
					}
					this.handleItemError(reason);
				});
				this.updateControls();
				if (this.shouldLockPageScroll()) {
					this.lockScroll();
				}
				this.adjustViewerHeight();
				const cycleMove = this.items.length > 20 && (moveToStart || moveToEnd);
				this.selectCarouselItem(this.currentIndex, options.asFirstToShow !== true && !cycleMove);
			}
		}, {
			key: "getPinchZoomHandler",
			value: function getPinchZoomHandler() {
				if (!this.pinchZoomHandler) {
					this.pinchZoomHandler = event => {
						const item = this.imageGesturesItem;
						const isPinch = event.type !== 'wheel' || event.ctrlKey || event.metaKey;
						if (
						!item || this.items?.[this.currentIndex] !== item || !item.isLoaded || !this.isImageGestureEvent(item, event)) {
							if (event.type !== 'wheel') {
								this.trackSafariGesture(event, false);
							}
							return;
						}
						if (!isPinch && !item.isZoomed() && this.isEmbedded()) {
							return;
						}
						event.preventDefault();
						event.stopImmediatePropagation();
						if (event.type === 'wheel') {
							this.handleImageWheel(item, event);
						} else {
							this.handleImageSafariGesture(item, event);
						}
					};
				}
				return this.pinchZoomHandler;
			}
		}, {
			key: "bindPageZoomGuard",
			value: function bindPageZoomGuard() {
				if (this.isEmbedded() || this.pageZoomGuardTarget) {
					return;
				}
				if (!this.pageZoomGuardHandler) {
					this.pageZoomGuardHandler = event => {
						if (event.type !== 'wheel' || event.ctrlKey || event.metaKey) {
							event.preventDefault();
						}
					};
				}
				this.pageZoomGuardTarget = this.getViewerContainer();
				imageGestureEvents.forEach(type => {
					main_core.Event.bind(this.pageZoomGuardTarget, type, this.pageZoomGuardHandler, {
						capture: true,
						passive: false
					});
				});
			}
		}, {
			key: "unbindPageZoomGuard",
			value: function unbindPageZoomGuard() {
				if (!this.pageZoomGuardTarget) {
					return;
				}
				imageGestureEvents.forEach(type => {
					main_core.Event.unbind(this.pageZoomGuardTarget, type, this.pageZoomGuardHandler, true);
				});
				this.pageZoomGuardTarget = null;
			}
		}, {
			key: "isEmbedded",
			value: function isEmbedded() {
				return false;
			}
		}, {
			key: "shouldLockPageScroll",
			value: function shouldLockPageScroll() {
				return !this.isEmbedded();
			}
		}, {
			key: "isImageGestureEvent",
			value: function isImageGestureEvent(item, event) {
				if (event.target === item.imageNode || this.isSafariGestureActive()) {
					return true;
				}
				const strips = [this.layout.prev, this.layout.next];
				if (!strips.some(strip => strip?.contains(event.target))) {
					return false;
				}
				const rect = item.imageNode.getBoundingClientRect();
				return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
			}
		}, {
			key: "isSafariGestureActive",
			value: function isSafariGestureActive() {
				return this.safariGestureScale !== null && performance.now() - this.safariGestureTime < SAFARI_GESTURE_TIMEOUT;
			}
		}, {
			key: "getImageViewportSize",
			value: function getImageViewportSize(view) {
				return {
					width: view.innerWidth,
					height: view.innerHeight
				};
			}
		}, {
			key: "handleImageWheel",
			value: function handleImageWheel(item, event) {
				if (this.isSafariGestureActive()) {
					return;
				}
				const view = item.getView();
				const unitX = event.deltaMode === 2 ? view.innerWidth : event.deltaMode === 1 ? 16 : 1;
				const unitY = event.deltaMode === 2 ? view.innerHeight : event.deltaMode === 1 ? 16 : 1;
				const deltaX = Number.isFinite(event.deltaX) ? event.deltaX * unitX : 0;
				const deltaY = Number.isFinite(event.deltaY) ? event.deltaY * unitY : 0;
				if (event.ctrlKey || event.metaKey) {
					const factor = Math.min(WHEEL_PINCH_MAX_FACTOR, Math.max(WHEEL_PINCH_MIN_FACTOR, Math.exp(-deltaY / WHEEL_PINCH_DELTA_PER_E)));
					item.beginDirectGesture();
					item.queueZoom(factor, event.clientX, event.clientY);
				} else if (item.isZoomed()) {
					item.beginDirectGesture();
					item.queuePan(-deltaX, -deltaY);
				}
			}
		}, {
			key: "handleImageSafariGesture",
			value: function handleImageSafariGesture(item, event) {
				const change = this.trackSafariGesture(event, true);
				if (!change || event.type === 'gesturestart' || change.scale === change.previousScale) {
					return;
				}
				const {
					scale,
					previousScale
				} = change;
				let {
					clientX,
					clientY
				} = event;
				if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) {
					const rect = item.imageNode.getBoundingClientRect();
					clientX = rect.left + rect.width / 2;
					clientY = rect.top + rect.height / 2;
				}
				item.beginDirectGesture();
				item.queueZoom(scale / previousScale, clientX, clientY);
			}
		}, {
			key: "trackSafariGesture",
			value: function trackSafariGesture(event, isOverImage) {
				if (event.type === 'gestureend' || !isOverImage && event.type === 'gesturestart') {
					this.safariGestureScale = null;
					return null;
				}
				if (!isOverImage && this.safariGestureScale === null) {
					return null;
				}
				const previousScale = this.safariGestureScale ?? 1;
				const scale = Number.isFinite(event.scale) && event.scale > 0 ? event.scale : previousScale;
				this.safariGestureScale = scale;
				if (isOverImage) {
					this.safariGestureTime = performance.now();
				}
				return {
					scale,
					previousScale
				};
			}
		}, {
			key: "listenImageGestures",
			value: function listenImageGestures() {
				if (this.imageGesturesTarget) {
					return;
				}
				this.imageGesturesTarget = this.getViewerContainer();
				imageGestureEvents.forEach(type => {
					main_core.Event.bind(this.imageGesturesTarget, type, this.getPinchZoomHandler(), {
						capture: true,
						passive: false
					});
				});
			}
		}, {
			key: "bindImageGestures",
			value: function bindImageGestures(item) {
				if (!(item instanceof Image) || !item.isLoaded || !item.imageNode) {
					return;
				}
				this.listenImageGestures();
				this.safariGestureScale = null;
				this.imageGesturesItem = item;
			}
		}, {
			key: "unbindImageGestures",
			value: function unbindImageGestures() {
				if (this.imageGesturesTarget && this.pinchZoomHandler) {
					imageGestureEvents.forEach(type => {
						main_core.Event.unbind(this.imageGesturesTarget, type, this.pinchZoomHandler, true);
					});
				}
				this.safariGestureScale = null;
				this.imageGesturesTarget = null;
				this.imageGesturesItem = null;
				this.pinchZoomHandler = null;
			}
		}, {
			key: "processPreload",
			value: function processPreload(fromIndex, direction) {
				if (this.maxParallelLoads < 1) {
					return;
				}
				const maxPreloads = this.maxParallelLoads - 1;
				let preloadIndex = direction === 'backward' ? fromIndex - 1 : fromIndex + 1;
				const shouldPreload = () => {
					if (direction === 'backward') {
						return preloadIndex > fromIndex - 1 - maxPreloads;
					}
					return preloadIndex < maxPreloads + fromIndex + 1;
				};
				while (shouldPreload()) {
					const itemByIndex = this.getItemByIndex(preloadIndex);
					if (!itemByIndex) {
						break;
					}
					this.observeItemLoading(itemByIndex);
					itemByIndex.load().then(() => {
						this.unobserveItemLoading(itemByIndex);
					}).catch(() => {
						this.unobserveItemLoading(itemByIndex);
					});
					if (direction === 'backward') {
						preloadIndex--;
					} else {
						preloadIndex++;
					}
				}
			}
		}, {
			key: "reload",
			value: function reload(item, options) {
				const isCurrentVisibleItem = this.isOpen() && this.getCurrentItem() === item;
				this.reloadItem(item, options);
				if (isCurrentVisibleItem) {
					this.show(this.currentIndex);
				}
			}
		}, {
			key: "reloadCurrentItem",
			value: function reloadCurrentItem(options) {
				this.reload(this.getCurrentItem(), options || {});
			}
		}, {
			key: "processShowItem",
			value: function processShowItem(item, options) {
				this.hideCurrentItem();
				this.hideLoading();
				this.unlockExtraActions();
				this.updateCopyTextButton(item);
				const contentWrapper = main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-inner-content-wrapper'
					}
				});
				const title = item.getTitle();
				this.setTitle(main_core.Type.isStringFilled(title) ? title : '');
				const fragment = document.createDocumentFragment();
				const content = item.render(options);
				if (main_core.Type.isDomNode(content)) {
					fragment.append(content);
				}
				contentWrapper.append(fragment);
				const modifierContainer = this.layout.container;
				const containerModifiers = item.listContainerModifiers();
				if (containerModifiers.length > 0) {
					main_core.Dom.addClass(modifierContainer, containerModifiers);
				}
				main_core.Dom.append(contentWrapper, this.layout.itemContainer);
				item.afterRender();
				this.adjustControlsSize(item.getContentWidth());
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onAfterShow', [this, item]);
			}
		}, {
			key: "adjustControlsSize",
			value: function adjustControlsSize(contentWidth) {
				main_core.Dom.style(this.getNextButton(), 'width', null);
				main_core.Dom.style(this.getPrevButton(), 'width', null);
				main_core.Dom.style(this.getNextButton(), 'maxWidth', null);
				main_core.Dom.style(this.getPrevButton(), 'maxWidth', null);
				if (contentWidth && main_core.Type.isFunction(contentWidth.then)) {
					void contentWidth.then(width => {
						let controlWidth = Math.floor((document.body.offsetWidth - Math.ceil(width)) / 2);
						controlWidth = Math.max(controlWidth, 70);
						main_core.Dom.style(this.getNextButton(), 'width', `${controlWidth}px`);
						main_core.Dom.style(this.getPrevButton(), 'width', `${controlWidth}px`);
						main_core.Dom.style(this.getNextButton(), 'maxWidth', 'none');
						main_core.Dom.style(this.getPrevButton(), 'maxWidth', 'none');
					});
				}
			}
		}, {
			key: "handleItemError",
			value: function handleItemError(reason) {
				const loadedItem = reason.item;
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onItemError', [this, reason, loadedItem]);
				if (this.getCurrentItem() === loadedItem) {
					this.processError(reason, loadedItem);
				}
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onAfterProcessItemError', [this, reason, loadedItem]);
			}
		}, {
			key: "processError",
			value: function processError(rawReason, item) {
				let reason = rawReason;
				this.unbindImageGestures();
				reason = reason || {};
				let message = reason.message || null;
				if (main_core.Type.isArray(reason.errors) && reason.errors.length > 0 && reason.errors[0].code === 1000 && !reason.message) {
					message = main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
						'#DOWNLOAD_LINK#': main_core.Text.encode(String(item.getSrc()))
					});
				}
				this.hideCurrentItem();
				this.hideLoading();
				this.cleanExtraActions();
				main_core.Dom.style(this.getCopyTextButton(), 'display', 'none');
				const contentWrapper = main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-inner-content-wrapper'
					}
				});
				const title = item.getTitle();
				this.setTitle(main_core.Type.isStringFilled(title) ? title : '');
				const options = {};
				if (message) {
					options.title = message;
				}
				if (reason.description) {
					options.description = reason.description;
				}
				main_core.Dom.append(this.getErrorBlock(options, item), contentWrapper);
				main_core.Dom.append(contentWrapper, this.layout.itemContainer);
			}
		}, {
			key: "hideErrorBlock",
			value: function hideErrorBlock() {
				if (this.layout.error) {
					main_core.Dom.remove(this.layout.error);
				}
			}
		}, {
			key: "getErrorBlock",
			value: function getErrorBlock(options, item) {
				this.hideErrorBlock();
				const viewType = main_core.prop.getString(options, 'viewType', 'info');
				const title = main_core.prop.getString(options, 'title', main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
					'#DOWNLOAD_LINK#': main_core.Text.encode(String(item.getSrc()))
				}));
				const description = main_core.prop.getString(options, 'description', main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_HINT'));
				this.layout.error = main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-error'
					},
					style: description ? {
						maxWidth: '440px'
					} : {},
					children: [main_core.Dom.create('div', {
						props: {
							className: `ui-viewer-${viewType}-title`
						},
						html: title
					}), main_core.Dom.create('div', {
						props: {
							className: `ui-viewer-${viewType}-text`
						},
						html: description
					})]
				});
				return this.layout.error;
			}
		}, {
			key: "isExternalLink",
			value: function isExternalLink(link) {
				const isAbsoluteLink = /^([a-z]+:\/\/|\/\/)/i;
				if (!isAbsoluteLink.test(link)) {
					return false;
				}
				if (!main_core.Reflection.getClass('URL')) {
					return !link.includes(location.hostname);
				}
				try {
					return new URL(link).hostname !== location.hostname;
				} catch {
				}
				return true;
			}
		}, {
			key: "createMoreMenuItems",
			value: function createMoreMenuItems(item) {
				return item.getActions().map(action => {
					const menuItem = {
						...action
					};
					if (!menuItem.href && main_core.Type.isFunction(menuItem.action)) {
						const fn = menuItem.action;
						menuItem.onclick = (event, menuItem) => {
							fn.call(this, item, {
								event,
								menuItem
							});
							this.moreMenu?.close();
						};
					}
					menuItem.disabled = menuItem.disableBeforeLoaded === true && item.isLoaded === false;
					if (main_core.Type.isArrayFilled(menuItem.items)) {
						menuItem.items = menuItem.items.map(subMenuItem => {
							const newMenuItem = {
								...subMenuItem
							};
							if (main_core.Type.isString(newMenuItem.onclick)) {
								const onclick = new Function('event', 'popupItem', newMenuItem.onclick);
								newMenuItem.onclick = (event, popupItem) => {
									onclick(event, popupItem);
									this.moreMenu?.close();
								};
							}
							return newMenuItem;
						});
					}
					return menuItem;
				});
			}
		}, {
			key: "refineItemActions",
			value: function refineItemActions(item) {
				const defaultActions = {
					download: {
						id: 'download',
						type: 'download',
						text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DOWNLOAD'),
						href: item.src,
						buttonIconClass: 'ui-btn-icon-download'
					},
					edit: {
						id: 'edit',
						type: 'edit',
						text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_EDIT'),
						buttonIconClass: 'ui-btn-icon-edit'
					},
					share: {
						id: 'share',
						type: 'share',
						text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_SHARE'),
						buttonIconClass: 'ui-btn-icon-share'
					},
					print: {
						id: 'print',
						type: 'print',
						text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_PRINT'),
						buttonIconClass: 'ui-btn-icon-print ui-btn-disabled',
						disableBeforeLoaded: true
					},
					info: {
						id: 'info',
						type: 'info',
						text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_INFO'),
						buttonIconClass: 'ui-btn-icon-info ui-action-panel-item-last'
					},
					delete: {
						id: 'delete',
						type: 'delete',
						text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DELETE'),
						buttonIconClass: 'ui-btn-icon-remove'
					}
				};
				const actions = [];
				for (const [, nakedAction] of item.getNakedActions().entries()) {
					const action = defaultActions[nakedAction.type] ? main_core.mergeEx(defaultActions[nakedAction.type], nakedAction) : nakedAction;
					if (!action.id) {
						action.id = action.type;
					}
					if (action.id === 'download' && main_core.Type.isStringFilled(action.href)) {
						if (!item.isDownloadDisabled()) {
							item.setDownloadUrl(action.href);
						}
						continue;
					}
					if (!action.action && action.href) {
						action.action = () => {
							window.open(action.href, this.isExternalLink(action.href) ? '_blank' : '_self');
						};
					}
					if (main_core.Type.isString(action.action)) {
						const params = action.params || {};
						const actionString = action.action;
						action.action = (item, additionalParams) => {
							try {
								const fn = eval(actionString);
								fn.call(this, item, params, additionalParams);
							} catch (e) {
								console.error(e);
							}
						};
					}
					actions.push(action);
				}
				return actions;
			}
		}, {
			key: "getLoader",
			value: function getLoader(options) {
				if (!this.layout.loader) {
					this.layout.loader = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer-loader'
						},
						style: {
							zIndex: -1
						},
						children: [this.layout.loaderContainer = main_core.Dom.create('div', {
							props: {
								className: 'ui-viewer-loader-container'
							}
						}), this.layout.loaderText = main_core.Dom.create('div', {
							props: {
								className: 'ui-viewer-loader-text'
							},
							text: ''
						})]
					});
					const loader = new main_loader.Loader({
						size: 130,
						target: this.layout.loaderContainer
					});
					void loader.show();
				}
				return this.layout.loader;
			}
		}, {
			key: "getPrevButton",
			value: function getPrevButton() {
				if (!this.layout.prev) {
					const prev = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer-prev'
						}
					});
					main_core.Event.bind(prev, 'wheel', event => {
						this.handleMouseWheelOnControlButton(prev, event);
					}, {
						passive: true
					});
					this.layout.prev = prev;
				}
				return this.layout.prev;
			}
		}, {
			key: "getNextButton",
			value: function getNextButton() {
				if (!this.layout.next) {
					const next = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer-next'
						}
					});
					main_core.Event.bind(next, 'wheel', event => {
						this.handleMouseWheelOnControlButton(next, event);
					}, {
						passive: true
					});
					this.layout.next = next;
				}
				return this.layout.next;
			}
		}, {
			key: "handleMouseWheelOnControlButton",
			value: function handleMouseWheelOnControlButton(controlNode, event) {
				if (this._timeoutIdMouseWheel) {
					clearTimeout(this._timeoutIdMouseWheel);
				}
				main_core.Dom.style(controlNode, 'pointerEvents', 'none');
				this._timeoutIdMouseWheel = setTimeout(() => {
					main_core.Dom.style(controlNode, 'pointerEvents', null);
				}, 50);
			}
		}, {
			key: "getCloseButton",
			value: function getCloseButton() {
				if (!this.layout.close) {
					this.layout.close = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer-close'
						},
						attrs: {
							'data-testid': 'ui-viewer-close-btn'
						},
						html: '<div class="ui-viewer-close-icon">' + '<div class="ui-icon-set --cross-40"></div>' + '</div>'
					});
				}
				return this.layout.close;
			}
		}, {
			key: "getCopyLinkIcon",
			value: function getCopyLinkIcon() {
				if (!this.layout.copyLinkIcon) {
					this.layout.copyLinkIcon = new ui_iconSet_api_core.Icon({
						icon: ui_iconSet_api_core.Outline.LINK
					}).render();
					main_core.Dom.addClass(this.layout.copyLinkIcon, 'ui-viewer-action-btn-icon');
				}
				return this.layout.copyLinkIcon;
			}
		}, {
			key: "getCopyLinkButton",
			value: function getCopyLinkButton() {
				if (!this.layout.copyLinkButton) {
					const copyLinkIconHtml = this.getCopyLinkIcon();
					this.layout.copyLinkButton = main_core.Tag.render`
				<button
					class="ui-viewer-action-btn"
					title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_LINK'))}"
				>
					${copyLinkIconHtml}
				</button>
			`;
				}
				return this.layout.copyLinkButton;
			}
		}, {
			key: "getCopyTextIcon",
			value: function getCopyTextIcon() {
				if (!this.layout.copyTextIcon) {
					this.layout.copyTextIcon = new ui_iconSet_api_core.Icon({
						icon: ui_iconSet_api_core.Outline.COPY
					}).render();
					main_core.Dom.addClass(this.layout.copyTextIcon, 'ui-viewer-action-btn-icon');
				}
				return this.layout.copyTextIcon;
			}
		}, {
			key: "getCopyTextButton",
			value: function getCopyTextButton() {
				if (!this.layout.copyTextButton) {
					const title = main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_TEXT'));
					this.layout.copyTextButton = main_core.Tag.render`
				<button class="ui-viewer-action-btn" title="${title}" aria-label="${title}">
					${this.getCopyTextIcon()}
				</button>
			`;
				}
				return this.layout.copyTextButton;
			}
		}, {
			key: "getCopyableText",
			value: function getCopyableText(item) {
				if (!item || item.isDownloadDisabled()) {
					return null;
				}
				return item.getCopyableText();
			}
		}, {
			key: "updateCopyTextButton",
			value: function updateCopyTextButton(item) {
				const isVisible = this.getCopyableText(item) !== null;
				main_core.Dom.style(this.getCopyTextButton(), 'display', isVisible ? 'flex' : 'none');
			}
		}, {
			key: "getDownloadButton",
			value: function getDownloadButton() {
				if (!this.layout.downloadBtn) {
					this.layout.downloadBtn = main_core.Tag.render`
				<a
					class="ui-viewer-download-btn"
					data-testid="ui-viewer-download-btn"
					target="_blank"
					title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DOWNLOAD'))}"
					aria-label="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_DOWNLOAD'))}"
					href=""
					download
				>
					<div class="ui-icon-set --download ui-viewer-download-btn-icon"></div>
				</a>
			`;
				}
				return this.layout.downloadBtn;
			}
		}, {
			key: "getMoreButton",
			value: function getMoreButton() {
				if (!this.layout.moreBtn) {
					this.layout.moreBtn = main_core.Tag.render`
				<div class="ui-viewer-more-btn" onclick="${this.handleMoreBtnClick.bind(this)}">
					<div class="ui-icon-set --more ui-viewer-more-btn-icon"></div>
				</div>
			`;
				}
				return this.layout.moreBtn;
			}
		}, {
			key: "isOpen",
			value: function isOpen() {
				return this._isOpen;
			}
		}, {
			key: "addBodyPadding",
			value: function addBodyPadding() {
				const padding = window.innerWidth - document.documentElement.clientWidth;
				if (main_core.Reflection.getClass('BXIM.messenger.popupMessenger') || padding === 0) {
					return;
				}
				main_core.Dom.style(document.body, 'paddingRight', `${padding}px`);
				const imBar = document.getElementById('bx-im-bar');
				if (imBar) {
					let borderColor = 'rgb(238, 242, 244)';
					if (main_core.Dom.hasClass(document.body, 'bitrix24-light-theme')) {
						borderColor = 'rgba(255, 255, 255, .1)';
					}
					if (main_core.Dom.hasClass(document.body, 'bitrix24-dark-theme')) {
						borderColor = 'rgba(82, 92, 105, .1)';
					}
					main_core.Dom.style(imBar, 'borderRight', `${padding}px solid ${borderColor}`);
				}
				this.isBodyPaddingAdded = true;
			}
		}, {
			key: "removeBodyPadding",
			value: function removeBodyPadding() {
				main_core.Dom.style(document.body, 'padding-right', null);
				const imBar = document.getElementById('bx-im-bar');
				if (imBar) {
					main_core.Dom.style(imBar, 'border-right', null);
				}
				this.isBodyPaddingAdded = false;
			}
		}, {
			key: "openSeparate",
			value: function openSeparate(index) {
				const item = this.getItemByIndex(index);
				if (!item) {
					return;
				}
				item.load().catch(reason => {
					this.handleItemError(reason);
				});
			}
		}, {
			key: "open",
			value: function open(index) {
				this.adjustViewport();
				this.addBodyPadding();
				const container = this.getViewerContainer();
				this.cancelCloseCleanup();
				main_core.Dom.removeClass(container, 'ui-viewer-hide');
				const baseContainer = this.baseContainer || document.body;
				main_core.Dom.append(container, baseContainer);
				try {
					if (!this.isEmbedded()) {
						container.ownerDocument.defaultView?.focus();
					}
					container.focus({
						preventScroll: true
					});
				} catch {
				}
				const component = main_core.ZIndexManager.getComponent(container);
				if (!component) {
					main_core.ZIndexManager.register(container);
				}
				main_core.ZIndexManager.bringToFront(container);
				this.createCarouselItems(index);
				this._isOpen = true;
				this.bindPageZoomGuard();
				this.show(index, {
					asFirstToShow: true
				});
				this.bindEvents();
			}
		}, {
			key: "setTitle",
			value: function setTitle(title) {
				if (main_core.Type.isStringFilled(title)) {
					this.getTitleContainer().textContent = title;
				}
			}
		}, {
			key: "getTitleContainer",
			value: function getTitleContainer() {
				if (!this.layout.title) {
					this.layout.title = main_core.Tag.render`
				<span class="ui-viewer-title-text"></span>
			`;
				}
				return this.layout.title;
			}
		}, {
			key: "getExtraActions",
			value: function getExtraActions() {
				if (!this.layout.extraActions) {
					this.layout.extraActions = main_core.Tag.render`
				<div class="ui-viewer-extra-actions"></div>
			`;
				}
				return this.layout.extraActions;
			}
		}, {
			key: "getDefaultActions",
			value: function getDefaultActions() {
				if (!this.layout.defaultActions) {
					this.layout.defaultActions = main_core.Tag.render`
				<div class="ui-viewer-default-actions">
					${this.getCopyTextButton()}
					${this.getCopyLinkButton()}
					${this.getDownloadButton()}
					${this.getMoreButton()}
				</div>
			`;
				}
				return this.layout.defaultActions;
			}
		}, {
			key: "observeItemLoading",
			value: function observeItemLoading(item) {
				const supportAbort = Object.hasOwn(Object.getPrototypeOf(item), 'abort');
				if (item.isLoaded === true || !supportAbort) {
					return;
				}
				this.loadingItems.add(item);
				if (this.loadingItems.size > this.maxParallelLoads) {
					for (const queueItem of this.loadingItems) {
						if (queueItem === item || queueItem === this.getCurrentItem()) {
							continue;
						}
						const success = queueItem.abort();
						if (success === true) {
							this.loadingItems.delete(queueItem);
							break;
						}
					}
				}
			}
		}, {
			key: "unobserveItemLoading",
			value: function unobserveItemLoading(item) {
				this.loadingItems.delete(item);
			}
		}, {
			key: "updateActions",
			value: function updateActions(item) {
				const downloadButton = this.getDownloadButton();
				if (item.isDownloadDisabled()) {
					downloadButton.removeAttribute('href');
					main_core.Dom.style(downloadButton, 'display', 'none');
				} else {
					downloadButton.setAttribute('href', item.getDownloadUrl());
					main_core.Dom.style(downloadButton, 'display', '');
				}
				const hasMoreMenuItems = item.getActions().length > 0 || item.getMoreMenuItems().length > 0;
				if (hasMoreMenuItems) {
					main_core.Dom.removeClass(this.getMoreButton(), '--hidden');
				} else {
					main_core.Dom.addClass(this.getMoreButton(), '--hidden');
				}
				this.renderExtraActions(item);
				if (!item.isLoaded) {
					this.lockExtraActions();
				}
				const copyLinkButton = this.getCopyLinkButton();
				const linkUrl = item.getLinkUrl();
				if (main_core.Type.isStringFilled(linkUrl)) {
					main_core.Dom.style(copyLinkButton, 'display', 'flex');
					copyLinkButton.dataset.url = linkUrl;
				} else {
					main_core.Dom.style(copyLinkButton, 'display', 'none');
					delete copyLinkButton.dataset.url;
				}
				this.updateCopyTextButton(item);
			}
		}, {
			key: "getCarouselContainer",
			value: function getCarouselContainer() {
				if (!this.layout.carouselContainer) {
					this.layout.carouselContainer = main_core.Tag.render`
				<div class="ui-viewer-carousel">
					${this.getCarouselScrollable()}
				</div>
			`;
				}
				return this.layout.carouselContainer;
			}
		}, {
			key: "getCarouselScrollable",
			value: function getCarouselScrollable() {
				if (!this.layout.carouselScrollable) {
					this.layout.carouselScrollable = main_core.Tag.render`
				<div
					class="ui-viewer-carousel-scrollable"
					onscroll="${main_core.Runtime.debounce(this.handleCarouselScroll, 200, this)}"
				>
					${this.getCarouselItems()}
				</div>
			`;
				}
				return this.layout.carouselScrollable;
			}
		}, {
			key: "getCarouselItems",
			value: function getCarouselItems() {
				if (!this.layout.carouselItems) {
					this.layout.carouselItems = main_core.Tag.render`
				<div class="ui-viewer-carousel-items" onclick="${this.handleCarouselClick.bind(this)}"></div>
			`;
				}
				return this.layout.carouselItems;
			}
		}, {
			key: "getCarouselItemWidth",
			value: function getCarouselItemWidth(selected = false) {
				const margin = 4 * 2;
				return selected ? 72 + margin : 46 + margin;
			}
		}, {
			key: "createCarouselItems",
			value: function createCarouselItems(selectedIndex) {
				const itemsContainer = this.getCarouselItems();
				main_core.Dom.clean(itemsContainer);
				main_core.Dom.style(itemsContainer, 'paddingLeft', null);
				main_core.Dom.style(itemsContainer, 'paddingRight', null);
				main_core.Dom.style(this.getCarouselContainer(), 'width', null);
				main_core.Dom.remove(this.getCarouselContainer());
				if (!this.isCarouselEnabled()) {
					return;
				}
				for (const [index, item] of this.items.entries()) {
					const container = main_core.Tag.render`
				<div class="ui-viewer-carousel-item" data-index="${index}"></div>
			`;
					if (index === selectedIndex) {
						main_core.Dom.addClass(container, '--selected');
					}
					if (item.getPreviewUrl() === null) {
						const icon = this.createItemIcon(item);
						icon.renderTo(container);
					} else {
						const img = document.createElement('img');
						img.className = 'ui-viewer-carousel-item-preview-img';
						img.onerror = this.handlers.handleCarouselItemError;
						if (index <= 10 || item.getPreviewUrl().startsWith('blob:')) {
							img.src = item.getPreviewUrl();
						} else {
							img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
							container.dataset.lazyloadSrc = item.getPreviewUrl();
						}
						main_core.Dom.append(img, container);
					}
					main_core.Dom.append(container, this.getCarouselItems());
				}
				main_core.Dom.append(this.getCarouselContainer(), this.getViewerContainer());
				const maxViewportWidth = this.getCarouselItemWidth() * 6 + this.getCarouselItemWidth(true);
				const minViewportWidth = ((this.getItemsCount() - 1) * this.getCarouselItemWidth() + this.getCarouselItemWidth(true) / 2) * 2;
				const viewportWidth = Math.max(this.getCarouselContainer().offsetWidth, Math.min(minViewportWidth, maxViewportWidth));
				const offset = viewportWidth / 2 - this.getCarouselItemWidth(true) / 2;
				main_core.Dom.style(this.getCarouselContainer(), {
					width: `${viewportWidth}px`
				});
				main_core.Dom.style(itemsContainer, {
					paddingLeft: `${offset}px`,
					paddingRight: `${offset}px`
				});
			}
		}, {
			key: "loadCarouselPreviews",
			value: function loadCarouselPreviews() {
				const itemWidth = this.getCarouselItemWidth();
				const scrollContainer = this.getCarouselItems().parentNode;
				const windowWidth = scrollContainer.parentNode.offsetWidth;
				const itemsInWindow = Math.round(windowWidth / itemWidth);
				const scrollLeft = scrollContainer.scrollLeft;
				const middleItemIndex = Math.ceil(scrollLeft / itemWidth);
				const leftItemIndex = Math.max(middleItemIndex - itemsInWindow, 0);
				const rightItemIndex = Math.min(middleItemIndex + itemsInWindow * 1.5, this.items.length - 1);
				for (let index = leftItemIndex; index <= rightItemIndex; index++) {
					const carouselItem = this.getCarouselItems().children[index];
					if (carouselItem.dataset.lazyloadSrc) {
						const img = carouselItem.firstElementChild;
						img.src = carouselItem.dataset.lazyloadSrc;
						main_core.Dom.attr(carouselItem, 'data-lazyload-src', null);
					}
				}
			}
		}, {
			key: "getFileExtension",
			value: function getFileExtension(filename) {
				const position = main_core.Type.isStringFilled(filename) ? filename.lastIndexOf('.') : -1;
				return position > 0 ? filename.slice(Math.max(0, position + 1)) : '';
			}
		}, {
			key: "handleCarouselClick",
			value: function handleCarouselClick(event) {
				const container = event.target.closest('.ui-viewer-carousel-item');
				if (!container) {
					return;
				}
				const index = Number(container.dataset.index);
				this.show(index);
			}
		}, {
			key: "handleCarouselScroll",
			value: function handleCarouselScroll(event) {
				this.loadCarouselPreviews();
			}
		}, {
			key: "handleCarouselItemError",
			value: function handleCarouselItemError(event) {
				const container = event.target.closest('.ui-viewer-carousel-item');
				const index = container.dataset.index;
				const item = this.getItemByIndex(index);
				main_core.Dom.clean(container);
				const icon = this.createItemIcon(item);
				icon.renderTo(container);
			}
		}, {
			key: "createItemIcon",
			value: function createItemIcon(item) {
				return new ui_icons_generator.FileIcon({
					name: this.getFileExtension(item.getTitle()) || '...',
					size: 18,
					mini: false
				});
			}
		}, {
			key: "isCarouselEnabled",
			value: function isCarouselEnabled() {
				if (this.items.length < 2) {
					return false;
				}
				return this.items.some(item => {
					return item.getPreviewUrl() !== null;
				});
			}
		}, {
			key: "selectCarouselItem",
			value: function selectCarouselItem(index, smooth = true) {
				if (!this.isCarouselEnabled()) {
					return;
				}
				const currentSelected = this.getCarouselItems().querySelector('.ui-viewer-carousel-item.--selected');
				if (currentSelected) {
					main_core.Dom.removeClass(currentSelected, '--selected');
				}
				const newSelected = this.getCarouselItems().querySelector(`.ui-viewer-carousel-item[data-index="${index}"]`);
				main_core.Dom.addClass(newSelected, '--selected');
				this.adjustCarouselPosition(this.currentIndex, smooth);
				this.loadCarouselPreviews();
			}
		}, {
			key: "adjustCarouselPosition",
			value: function adjustCarouselPosition(index, smooth = true) {
				if (!this.isCarouselEnabled()) {
					return false;
				}
				const scrollContainer = this.getCarouselItems().parentNode;
				const carouselItem = this.getCarouselItems().querySelector(`.ui-viewer-carousel-item[data-index="${index}"]`);
				if (carouselItem === null) {
					return false;
				}
				const scrollLeft = this.getCarouselItemWidth() * index;
				if (scrollContainer.scrollLeft !== scrollLeft) {
					scrollContainer.scrollTo({
						left: scrollLeft,
						behavior: smooth ? 'smooth' : 'instant'
					});
					return true;
				}
				return false;
			}
		}, {
			key: "hideCurrentItem",
			value: function hideCurrentItem() {
				if (this.getCurrentItem()) {
					const modifierContainer = this.layout.container;
					const containerModifiers = this.getCurrentItem().listContainerModifiers();
					if (containerModifiers.length > 0) {
						main_core.Dom.removeClass(modifierContainer, containerModifiers);
					}
					this.getCurrentItem().beforeHide();
				}
				this.moreMenu?.close();
				main_core.Dom.clean(this.layout.itemContainer);
			}
		}, {
			key: "updateControls",
			value: function updateControls() {
				if (!this.allowToUseCycleMode() && this.currentIndex + 1 >= this.items.length) {
					main_core.Dom.addClass(this.getNextButton(), 'ui-viewer-navigation-hide');
				} else {
					main_core.Dom.removeClass(this.getNextButton(), 'ui-viewer-navigation-hide');
				}
				if (!this.allowToUseCycleMode() && this.currentIndex === 0) {
					main_core.Dom.addClass(this.getPrevButton(), 'ui-viewer-navigation-hide');
				} else {
					main_core.Dom.removeClass(this.getPrevButton(), 'ui-viewer-navigation-hide');
				}
			}
		}, {
			key: "getCurrentItem",
			value: function getCurrentItem() {
				return this.getItemByIndex(this.currentIndex);
			}
		}, {
			key: "getIndexByNode",
			value: function getIndexByNode(node) {
				let nodeIndex = null;
				this.items.forEach((item, index) => {
					if (item.sourceNode === node) {
						nodeIndex = index;
					}
				});
				return nodeIndex;
			}
		}, {
			key: "getItemByIndex",
			value: function getItemByIndex(rawIndex) {
				let index = rawIndex;
				index = parseInt(index, 10);
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onGetItemByIndex', [this, index]);
				if (index < 0 || index - 1 > this.items.length) {
					return null;
				}
				return this.items[index];
			}
		}, {
			key: "getItemsCount",
			value: function getItemsCount() {
				return this.items.length;
			}
		}, {
			key: "handleClickOnItemContainer",
			value: function handleClickOnItemContainer(event) {
				this.getCurrentItem().handleClickOnItemContainer(event);
			}
		}, {
			key: "allowToUseCycleMode",
			value: function allowToUseCycleMode() {
				let cycleMode = this.cycleMode;
				const groupBy = this.getCurrentItem().getGroupBy();
				if (this.optionsByGroup[groupBy] && Object.prototype.hasOwnProperty.call(this.optionsByGroup[groupBy], 'cycleMode')) {
					cycleMode = this.optionsByGroup[groupBy].cycleMode;
				}
				return this.items.length > 1 && cycleMode;
			}
		}, {
			key: "showNext",
			value: function showNext() {
				let index = this.currentIndex + 1;
				if (this.allowToUseCycleMode() && index >= this.items.length) {
					index = 0;
				}
				this.show(index);
			}
		}, {
			key: "showPrev",
			value: function showPrev() {
				let index = this.currentIndex - 1;
				if (this.allowToUseCycleMode() && index === -1) {
					index = this.items.length - 1;
				}
				this.show(index);
			}
		}, {
			key: "close",
			value: function close() {
				this._isOpen = false;
				this.showGeneration++;
				this.hideCopyResultHints();
				this.unbindImageGestures();
				this.unbindPageZoomGuard();
				main_core.onCustomEvent('BX.UI.Viewer.Controller:onClose', [this]);
				main_core.Dom.addClass(this.layout.container, 'ui-viewer-hide');
				this.restoreViewport();
				this.hideCurrentItem();
				if (this.shouldLockPageScroll()) {
					this.unLockScroll();
				}
				if (this.isBodyPaddingAdded) {
					this.removeBodyPadding();
				}
				this.cancelCloseCleanup();
				this.closeCleanupHandler = () => {
					this.closeCleanupHandler = null;
					main_core.ZIndexManager.unregister(this.layout.container);
					main_core.Dom.remove(this.layout.container);
					main_core.Dom.removeClass(this.layout.container, 'ui-viewer-hide');
					main_core.Event.unbindAll(this.layout.container);
					this.unbindEvents();
					this.disableReadingMode();
				};
				if (this.layout.container) {
					main_core.Event.bind(this.layout.container, 'transitionend', this.closeCleanupHandler);
				}
			}
		}, {
			key: "cancelCloseCleanup",
			value: function cancelCloseCleanup() {
				if (this.closeCleanupHandler) {
					if (this.layout.container) {
						main_core.Event.unbind(this.layout.container, 'transitionend', this.closeCleanupHandler);
					}
					this.closeCleanupHandler = null;
				}
			}
		}, {
			key: "copyLink",
			value: async function copyLink() {
				const url = this.getCopyLinkButton().dataset.url;
				if (!main_core.Type.isStringFilled(url)) {
					return;
				}
				const generation = this.showGeneration;
				let isSuccess = false;
				if (navigator.clipboard && window.isSecureContext) {
					try {
						await navigator.clipboard.writeText(url);
						isSuccess = true;
					} catch {
					}
				}
				if (!isSuccess) {
					if (!BX.clipboard) {
						await main_core.Runtime.loadExtension('clipboard').catch(() => null);
					}
					isSuccess = Boolean(BX.clipboard?.copy(url));
				}
				const hintText = isSuccess ? main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_LINK_SUCCESS') : main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_LINK_ERROR');
				await this.showCopyResultHint('copyLinkHint', this.getCopyLinkIcon(), hintText, generation);
			}
		}, {
			key: "copyText",
			value: async function copyText() {
				const text = this.getCopyableText(this.getCurrentItem());
				if (text === null) {
					return;
				}
				const generation = this.showGeneration;
				const isSuccess = await this.writeTextToClipboard(text);
				const hintText = isSuccess ? main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_TEXT_SUCCESS') : main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_COPY_TEXT_ERROR');
				await this.showCopyResultHint('copyTextHint', this.getCopyTextIcon(), hintText, generation);
			}
		}, {
			key: "writeTextToClipboard",
			value: async function writeTextToClipboard(text) {
				if (navigator.clipboard && window.isSecureContext) {
					try {
						await navigator.clipboard.writeText(text);
						return true;
					} catch {
					}
				}
				return this.copyWithTextarea(text);
			}
		}, {
			key: "copyWithTextarea",
			value: function copyWithTextarea(text) {
				const activeElement = document.activeElement;
				const selection = window.getSelection();
				const ranges = [];
				for (let index = 0; index < (selection?.rangeCount ?? 0); index++) {
					ranges.push(selection.getRangeAt(index));
				}
				const textarea = main_core.Dom.create('textarea', {
					attrs: {
						readonly: 'readonly',
						'aria-hidden': 'true'
					},
					style: {
						position: 'fixed',
						top: '-1000px',
						left: '-1000px',
						opacity: '0',
						fontSize: '16px'
					}
				});
				textarea.value = text;
				const putOriginalText = event => {
					if (event.clipboardData) {
						event.clipboardData.setData('text/plain', text);
						event.preventDefault();
					}
				};
				main_core.Event.bind(textarea, 'copy', putOriginalText);
				main_core.Dom.append(textarea, document.body);
				textarea.select();
				textarea.setSelectionRange(0, textarea.value.length);
				let isSuccess = false;
				try {
					isSuccess = document.execCommand('copy');
				} catch {
					isSuccess = false;
				}
				main_core.Event.unbind(textarea, 'copy', putOriginalText);
				main_core.Dom.remove(textarea);
				if (activeElement instanceof HTMLElement) {
					activeElement.focus({
						preventScroll: true
					});
				}
				if (selection) {
					selection.removeAllRanges();
					ranges.forEach(range => selection.addRange(range));
				}
				return isSuccess;
			}
		}, {
			key: "showCopyResultHint",
			value: async function showCopyResultHint(hintKey, target, text, generation) {
				ui_a11y.LiveAnnouncer.announce(text, 'polite');
				const hintExports = await main_core.Runtime.loadExtension('ui.hint').catch(() => null);
				if (!hintExports) {
					return;
				}
				const {
					Hint
				} = hintExports;
				if (!this.layout[hintKey]) {
					this.layout[hintKey] = Hint.createInstance();
				}
				if (generation !== this.showGeneration || target.getClientRects().length === 0) {
					return;
				}
				const hint = this.layout[hintKey];
				hint.show(target, text);
				clearTimeout(this.copyHintTimers[hintKey]);
				this.copyHintTimers[hintKey] = setTimeout(() => hint.hide(target), 500);
			}
		}, {
			key: "hideCopyResultHints",
			value: function hideCopyResultHints() {
				const targets = {
					copyLinkHint: this.layout.copyLinkIcon,
					copyTextHint: this.layout.copyTextIcon
				};
				Object.entries(targets).forEach(([hintKey, target]) => {
					const key = hintKey;
					const hint = this.layout[key];
					if (!hint || !target) {
						return;
					}
					clearTimeout(this.copyHintTimers[key]);
					delete this.copyHintTimers[key];
					hint.hide(target);
				});
			}
		}, {
			key: "showLoading",
			value: function showLoading(rawOptions) {
				const options = rawOptions || {};
				options.zIndex = main_core.Type.isNumber(options.zIndex) ? options.zIndex : -1;
				main_core.Dom.append(this.getLoader(), this.layout.inner);
				this.setTextOnLoading(options.text || '');
				main_core.Dom.style(this.layout.loader, 'zIndex', options.zIndex);
			}
		}, {
			key: "setTextOnLoading",
			value: function setTextOnLoading(text) {
				this.layout.loaderText.textContent = text;
			}
		}, {
			key: "hideLoading",
			value: function hideLoading() {
				main_core.Dom.remove(this.layout.loader);
			}
		}, {
			key: "lockScroll",
			value: function lockScroll() {
				if (this.isScrollLocked) {
					return;
				}
				const bodyStyle = document.body.style;
				this.bodyOverflowBeforeLock = ['overflow-x', 'overflow-y'].map(property => ({
					property,
					value: bodyStyle.getPropertyValue(property),
					priority: bodyStyle.getPropertyPriority(property)
				}));
				main_core.Dom.addClass(document.body, 'ui-viewer-lock-body');
				bodyStyle.setProperty('overflow', 'hidden', 'important');
				this.isScrollLocked = true;
			}
		}, {
			key: "unLockScroll",
			value: function unLockScroll() {
				main_core.Dom.removeClass(document.body, 'ui-viewer-lock-body');
				if (!this.isScrollLocked) {
					return;
				}
				const bodyStyle = document.body.style;
				bodyStyle.removeProperty('overflow');
				(this.bodyOverflowBeforeLock || []).forEach(({
					property,
					value,
					priority
				}) => {
					if (value !== '') {
						bodyStyle.setProperty(property, value, priority);
					}
				});
				this.bodyOverflowBeforeLock = null;
				this.isScrollLocked = false;
			}
		}, {
			key: "renderExtraActions",
			value: function renderExtraActions(item) {
				this.cleanExtraActions();
				main_core.Dom.append(item.renderExtraActions(), this.getExtraActions());
			}
		}, {
			key: "cleanExtraActions",
			value: function cleanExtraActions() {
				main_core.Dom.clean(this.getExtraActions());
			}
		}, {
			key: "lockExtraActions",
			value: function lockExtraActions() {
				main_core.Dom.addClass(this.getExtraActions(), '--locked');
			}
		}, {
			key: "unlockExtraActions",
			value: function unlockExtraActions() {
				main_core.Dom.removeClass(this.getExtraActions(), '--locked');
			}
		}, {
			key: "handleWindowResize",
			value: function handleWindowResize() {
				this.adjustViewerHeight();
				const item = this.getCurrentItem();
				if (item) {
					item.handleResize();
				}
			}
		}, {
			key: "adjustViewerHeight",
			value: function adjustViewerHeight() {
				if (!this.layout.container || main_core.Browser.isMobile()) {
					return;
				}
				main_core.Dom.style(this.layout.container, 'height', `${document.documentElement.clientHeight}px`);
			}
		}, {
			key: "getViewerContainer",
			value: function getViewerContainer() {
				if (!this.layout.container) {
					this.layout.container = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer',
							tabIndex: 22_081_990
						},
						attrs: {
							'data-testid': 'ui-viewer'
						},
						style: {
							height: `${window.clientHeight}px`
						},
						children: [main_core.Tag.render`
						<div class="ui-viewer-header">
							<div class="ui-viewer-author"></div>
							<div class="ui-viewer-title">
								${this.getTitleContainer()}
							</div>
							<div class="ui-viewer-actions">
								${this.getExtraActions()}
								${this.getDefaultActions()}
								${this.getCloseButton()}
							</div>
						</div>
					`, this.layout.inner = main_core.Dom.create('div', {
							props: {
								className: 'ui-viewer-inner'
							},
							children: [this.getItemContainer()]
						}), this.getPrevButton(), this.getNextButton()]
					});
				}
				return this.layout.container;
			}
		}, {
			key: "getItemContainer",
			value: function getItemContainer() {
				if (!this.layout.itemContainer) {
					this.layout.itemContainer = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer-inner-content'
						}
					});
				}
				return this.layout.itemContainer;
			}
		}, {
			key: "handleTouchStart",
			value: function handleTouchStart(event) {
				const touchObject = event.changedTouches[0];
				this.swipeDirection = null;
				this.startX = touchObject.pageX;
				this.startY = touchObject.pageY;
				this.startTime = Date.now();
				this.isSwipeTaken = this.getCurrentItem()?.isSwipeTakenByTarget(event.target) === true;
			}
		}, {
			key: "handleTouchEnd",
			value: function handleTouchEnd(event) {
				const touchObject = event.changedTouches[0];
				const allowedTime = 300;
				const threshold = 80;
				const restraint = 100;
				const distanceX = touchObject.pageX - this.startX;
				const distanceY = touchObject.pageY - this.startY;
				const elapsedTime = Date.now() - this.startTime;
				if (!this.isSwipeTaken && elapsedTime <= allowedTime && Math.abs(distanceX) >= threshold && Math.abs(distanceY) <= restraint) {
					this.swipeDirection = distanceX < 0 ? 'left' : 'right';
				}
				switch (this.swipeDirection) {
					case 'left':
						this.showPrev();
						break;
					case 'right':
						this.showNext();
						break;
				}
			}
		}, {
			key: "isOnTop",
			value: function isOnTop() {
				if (!this.isOpen()) {
					return false;
				}
				if (main_core.Reflection.getClass('BXIM.messenger') && BXIM.messenger.popupMessenger) {
					return true;
				}
				const sidePanel = main_core.Reflection.getClass('BX.SidePanel.Instance');
				const topSlider = sidePanel?.getTopSlider();
				if (!topSlider) {
					return true;
				}
				return this.getZindex() > topSlider.getZindex();
			}
		}, {
			key: "handleKeyPress",
			value: function handleKeyPress(event) {
				if (!this.isOnTop()) {
					return;
				}
				if (event.metaKey) {
					return;
				}
				const handled = this.getCurrentItem().handleKeyPress(event);
				if (handled === true) {
					return;
				}
				if (event.code === 'Space' && event.target instanceof Element && this.layout.container?.contains(event.target) && event.target.closest('button, [role="button"]')) {
					return;
				}
				switch (event.code) {
					case 'Space':
					case 'ArrowRight':
						this.showNext();
						event.preventDefault();
						event.stopPropagation();
						break;
					case 'ArrowLeft':
						this.showPrev();
						event.preventDefault();
						event.stopPropagation();
						break;
					case 'Escape':
						this.close();
						event.preventDefault();
						event.stopPropagation();
						break;
				}
			}
		}, {
			key: "setOptionsByGroup",
			value: function setOptionsByGroup(groupBy, options) {
				this.optionsByGroup[groupBy] = options;
				return this;
			}
		}, {
			key: "getCachedData",
			value: function getCachedData(id) {
				return this.cachedData[String(id)];
			}
		}, {
			key: "setCachedData",
			value: function setCachedData(id, data) {
				this.cachedData[String(id)] = data;
			}
		}, {
			key: "unsetCachedData",
			value: function unsetCachedData(id) {
				this.cachedData[String(id)] = null;
			}
		}, {
			key: "addType",
			value: function addType(type, className) {
				BX.UI.Viewer.addType(type, className);
			}
		}]);
	}();
	let instance = null;
	function getInstance() {
		const rootWindow = main_core.Page.getRootWindow();
		if (rootWindow !== window && rootWindow.BX?.UI?.Viewer?.Instance) {
			return rootWindow.BX.UI.Viewer.Instance;
		}
		if (instance === null) {
			instance = new Controller({});
		}
		return instance;
	}
	const buildItemByTypeAndNode = function (ItemType, node) {
		const item = new ItemType();
		if (!(item instanceof Item)) {
			throw new TypeError("BX.UI.Viewer.buildItemByTypeAndNode: 'item' has to be instance of BX.UI.Viewer.Item.");
		}
		item.bindSourceNode(node);
		item.setPropertiesByNode(node);
		item.setActions(getInstance().refineItemActions(item));
		return item;
	};
	const buildItemByNode = function (node) {
		if (!main_core.Type.isDomNode(node)) {
			throw new Error("BX.UI.Viewer.buildItemByNode: 'node' has to be DomNode.");
		}
		let typeCode = node.dataset.viewerType;
		if (!typeCode && node.tagName.toLowerCase() === 'img') {
			typeCode = 'image';
		}
		BX.UI.Viewer.triggerEventToFindTypeClass(typeCode);
		const isSeparateMarkdown = typeCode === 'markdown' && Boolean(node.dataset.viewerSeparateItem) && Boolean(node.dataset.viewerTypeClass);
		const className = isSeparateMarkdown ? undefined : types[typeCode];
		if (className) {
			return BX.UI.Viewer.buildItemByTypeAndNode(main_core.Reflection.getClass(className), node);
		}
		if (node.dataset.viewerTypeClass) {
			if (!main_core.Reflection.getClass(node.dataset.viewerTypeClass)) {
				throw new Error(`BX.UI.Viewer.buildItemByNode: could not find class ${node.dataset.viewerTypeClass}`);
			}
			const typeClass = main_core.Reflection.getClass(node.dataset.viewerTypeClass);
			return BX.UI.Viewer.buildItemByTypeAndNode(typeClass, node);
		}
		console.warn(`BX.UI.Viewer.buildItemByNode: could not find class to build type {${typeCode}}`);
		return BX.UI.Viewer.buildItemByTypeAndNode(main_core.Reflection.getClass(types.unknown), node);
	};
	const types = {
		image: 'BX.UI.Viewer.Image',
		plainText: 'BX.UI.Viewer.PlainText',
		unknown: 'BX.UI.Viewer.Unknown',
		video: 'BX.UI.Viewer.Video',
		audio: 'BX.UI.Viewer.Audio',
		document: 'BX.UI.Viewer.Document',
		code: 'BX.UI.Viewer.HightlightCode',
		markdown: 'BX.UI.Viewer.Markdown'
	};
	const addType = function (type, className) {
		types[type] = className;
	};
	const triggerEventToFindTypeClass = function (type) {
		main_core.onCustomEvent('BX.UI.Viewer.Controller:onFindType', [getInstance(), type]);
	};
	const bind = function (container, rawFilter) {
		let filter = rawFilter;
		if (!main_core.Type.isDomNode(container)) {
			throw new Error("BX.UI.Viewer.bind: 'container' has to be DomNode.");
		}
		if (!main_core.Type.isPlainObject(filter) && !main_core.Type.isFunction(filter)) {
			filter = function (node) {
				return main_core.Type.isElementNode(node) && Object.prototype.hasOwnProperty.call(node.dataset, 'viewer');
			};
		}
		main_core.bindDelegate(container, 'click', filter, event => {
			const nodes = main_core.findChildren(container, filter, true);
			let indexToShow = 0;
			const targetNode = main_core.getEventTarget(event);
			if (targetNode.tagName !== 'A' && targetNode.closest('a[target="_blank"]')) {
				return false;
			}
			const rootWindow = main_core.Page.getRootWindow();
			const openViewer = () => {
				const items = nodes.map((node, index) => {
					if (node === targetNode) {
						indexToShow = index;
					}
					return rootWindow.BX.UI.Viewer.buildItemByNode(node);
				});
				rootWindow.BX.UI.Viewer.Instance.setItems(items).then(() => {
					rootWindow.BX.UI.Viewer.Instance.open(indexToShow);
				}).catch(() => {
				});
			};
			if (rootWindow !== window && !rootWindow.BX?.UI?.Viewer?.Instance) {
				rootWindow.BX.loadExt('ui.viewer').then(() => {
					openViewer();
				}).catch(() => {
				});
			} else {
				openViewer();
			}
			return event.preventDefault();
		});
	};
	const shouldLoadExtensions = function (extension) {
		if (extension === 'disk.viewer.actions' && main_core.Reflection.getClass('BX.Disk.Viewer.Actions')) {
			return false;
		}
		return !(extension === 'disk.viewer.document-item' && main_core.Reflection.getClass('BX.Disk.Viewer.DocumentItem'));
	};

	function registerApi(namespace) {
		Object.defineProperty(namespace, 'Instance', {
			enumerable: false,
			get: getInstance
		});
	}
	function bootstrap() {
		main_core.Event.bind(window.document, 'click', event => {
			if (event.button !== 0) {
				return;
			}
			const rootWindow = main_core.Page.getRootWindow();
			if (rootWindow !== window && !rootWindow.BX?.UI?.Viewer?.Instance) {
				void rootWindow.BX.loadExt('ui.viewer').then(() => {
					rootWindow.BX.UI.Viewer.Instance.handleDocumentClick(event);
				});
			} else {
				rootWindow.BX.UI.Viewer.Instance.handleDocumentClick(event);
			}
		}, true);
		const rootWindow = main_core.Page.getRootWindow();
		if (rootWindow !== window && !rootWindow.BX?.UI?.Viewer?.Instance) {
			rootWindow.BX.loadExt('ui.viewer');
		}
	}
	function initializeViewer() {
		const namespace = main_core.Reflection.namespace('BX.UI.Viewer');
		if (Object.getOwnPropertyDescriptor(namespace, 'Instance')) {
			return;
		}
		registerApi(namespace);
		bootstrap();
	}

	class PlainText extends Item {
		constructor(rawOptions) {
			const options = rawOptions || {};
			super(rawOptions);
			this.content = options.content;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.content = node.dataset.content;
		}
		render() {
			const contentNode = main_core.Dom.create('span', {
				text: this.content
			});
			main_core.Dom.style(contentNode, 'font-size', '14px');
			main_core.Dom.style(contentNode, 'color', 'white');
			return contentNode;
		}
	}

	let videoPlayer = null;
	function loadVideoPlayer() {
		return main_core.Runtime.loadExtension('ui.video-player').then(exports => {
			videoPlayer = exports;
			return exports;
		});
	}
	function getVideoPlayer() {
		return videoPlayer ?? main_core.Reflection.getClass('BX.UI.VideoPlayer');
	}

	class Audio extends Item {
		constructor(rawOptions) {
			super(rawOptions);
			this.playerId = `audio-playerId_${this.generateUniqueId()}`;
			this.player = null;
			this.contentNode = null;
			this.errorNode = null;
			this.onPlayerError = this.handlePlayerError.bind(this);
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.playerId = `audio-playerId_${this.generateUniqueId()}`;
		}
		loadData() {
			return new Promise((resolve, reject) => {
				const rejectWithError = () => {
					reject({
						item: this,
						type: 'error'
					});
				};
				loadVideoPlayer().then(() => {
					const headers = [{
						name: 'BX-Viewer-src',
						value: this.src
					}, {
						name: 'BX-Viewer',
						value: 'audio'
					}];
					const ajaxPromise = main_core.ajax.promise({
						url: main_core.Uri.addParam(String(this.src), {
							ts: 'bxviewer'
						}),
						method: 'GET',
						dataType: 'json',
						headers
					});
					ajaxPromise.then(response => {
						if (!response || !response.data) {
							const errors = response ? response.errors : [];
							reject({
								item: this,
								type: 'error',
								errors: errors || []
							});
							return;
						}
						const data = response.data.data || {};
						if (main_core.Type.isStringFilled(data.contentType)) {
							this.contentType = data.contentType;
						}
						if (main_core.Type.isStringFilled(data.src)) {
							this.src = data.src;
						}
						resolve(this);
					}).catch(rejectWithError);
				}).catch(rejectWithError);
			});
		}
		getContentType() {
			if (main_core.Type.isStringFilled(this.contentType)) {
				return this.contentType;
			}
			return /\.wav(?:$|[#?])/i.test(this.src) ? 'audio/wav' : 'audio/mpeg';
		}
		isPlaybackSupported() {
			const audio = document.createElement('audio');
			return audio.canPlayType(this.getContentType()) !== '';
		}
		render() {
			if (this.contentNode !== null) {
				return this.contentNode;
			}
			this.contentNode = main_core.Dom.create('div', {
				props: {
					className: 'ui-viewer-audio'
				}
			});
			if (!this.isPlaybackSupported()) {
				this.showPlaybackError();
				return this.contentNode;
			}
			this.player = new (getVideoPlayer().Player)(this.playerId, {
				width: 320,
				height: 52,
				isAudio: true,
				skin: 'vjs-viewer-audio-player-skin',
				sources: [{
					src: this.src,
					type: this.getContentType()
				}]
			});
			main_core_events.EventEmitter.subscribe(this.player, 'Player:onError', this.onPlayerError);
			const playerElement = this.player.createElement();
			playerElement.setAttribute('aria-label', main_core.Loc.getMessage('JS_UI_VIEWER_AUDIO_PLAYER_LABEL'));
			main_core.Dom.append(playerElement, this.contentNode);
			return this.contentNode;
		}
		afterRender() {
			if (this.player !== null) {
				this.player.init();
			} else if (this.errorNode !== null) {
				this.focusError();
			}
		}
		handlePlayerError() {
			this.showPlaybackError();
			this.focusError();
		}
		showPlaybackError() {
			if (this.player !== null) {
				this.player.destroy();
				this.player = null;
			}
			this.errorNode = main_core.Dom.create('div', {
				props: {
					className: 'ui-viewer-audio-error'
				},
				attrs: {
					role: 'alert',
					'aria-live': 'assertive',
					tabindex: '-1'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-audio-error-message'
					},
					text: main_core.Loc.getMessage('JS_UI_VIEWER_AUDIO_PLAYBACK_ERROR')
				}), main_core.Dom.create('a', {
					props: {
						className: 'ui-viewer-audio-download',
						download: ''
					},
					attrs: {
						href: String(this.getDownloadUrl()),
						target: '_blank',
						'aria-label': main_core.Loc.getMessage('JS_UI_VIEWER_AUDIO_DOWNLOAD')
					},
					text: main_core.Loc.getMessage('JS_UI_VIEWER_AUDIO_DOWNLOAD')
				})]
			});
			main_core.Dom.clean(this.contentNode);
			main_core.Dom.append(this.errorNode, this.contentNode);
		}
		focusError() {
			setTimeout(() => {
				if (this.errorNode) {
					this.errorNode.focus();
				}
			}, 0);
		}
		beforeHide() {
			if (this.player !== null) {
				this.player.pause();
			}
		}
		destroy() {
			super.destroy();
			if (this.player !== null) {
				this.player.destroy();
				this.player = null;
			}
		}
	}

	class HightlightCode extends Item {
		constructor(rawOptions) {
			const options = rawOptions || {};
			super(rawOptions);
			this.content = options.content;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.content = node.dataset.content;
		}
		getCopyableText() {
			return this.isLoaded && main_core.Type.isStringFilled(this.content) ? this.content : null;
		}
		listContainerModifiers() {
			return ['ui-viewer-document', 'ui-viewer-document-hlcode'];
		}
		loadData() {
			return new Promise((resolve, reject) => {
				main_core.Runtime.loadExtension('ui.highlightjs').then(() => {
					if (this.content) {
						resolve(this);
					} else {
						const xhr = new XMLHttpRequest();
						xhr.onreadystatechange = function () {
							if (xhr.readyState !== XMLHttpRequest.DONE) {
								return;
							}
							if ((xhr.status === 200 || xhr.status === 0) && xhr.response) {
								this.content = xhr.response;
								this.controller.setCachedData(this.src, {
									content: this.content
								});
								resolve(this);
							} else {
								reject({
									item: this,
									type: 'error'
								});
							}
						}.bind(this);
						xhr.open('GET', main_core.Uri.addParam(String(this.src), {
							ts: 'bxviewerText'
						}), true);
						xhr.responseType = 'text';
						xhr.send();
					}
				}).catch(() => {
					reject({
						item: this,
						type: 'error'
					});
				});
			});
		}
		render() {
			const title = this.getTitle() ?? '';
			const ext = title.slice(Math.max(0, title.lastIndexOf('.') + 1));
			const rendered = main_core.Dom.create('div', {
				props: {
					tabIndex: 2208
				},
				attrs: {
					className: 'ui-viewer-item-document-content'
				},
				style: {
					width: '100%',
					height: '100%',
					paddingTop: '85px',
					background: 'rgba(0, 0, 0, 0.1)',
					overflow: 'auto'
				},
				children: [main_core.Dom.create('pre', {
					children: [this.codeNode = main_core.Dom.create('code', {
						props: {
							className: hljs.getLanguage(ext) ? ext : 'plaintext'
						},
						style: {
							fontSize: '14px',
							textAlign: 'left'
						},
						text: this.content
					})]
				})]
			});
			return rendered;
		}
		getContentWidth() {
			return Promise.resolve(this.codeNode.offsetWidth);
		}
		afterRender() {
			hljs.highlightBlock(this.codeNode);
		}
	}

	const WIDE_BLOCK_SELECTOR = '.ui-typography-code, .ui-typography-table-scroll';
	const SCROLLED_BLOCK_SELECTOR = `${WIDE_BLOCK_SELECTOR}, .ui-typography-diagram`;
	const TAB_STOP_ATTRIBUTE = 'data-viewer-tab-stop';
	const ARROW_SCROLL_STEP = 40;
	const blocksAwaitingBlur = new WeakSet();
	class Markdown extends Item {
		constructor(rawOptions) {
			const options = rawOptions || {};
			super(rawOptions);
			this.content = options.content;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.content = node.dataset.content;
		}
		getCopyableText() {
			return this.isLoaded && main_core.Type.isStringFilled(this.content) ? this.content : null;
		}
		isSeparateItem() {
			return false;
		}
		listContainerModifiers() {
			return ['ui-viewer-document', 'ui-viewer-document-markdown'];
		}
		loadData() {
			return new Promise((resolve, reject) => {
				const fail = () => {
					reject({
						item: this,
						type: 'error'
					});
				};
				let isCancelled = false;
				this.rejectRequest = () => {
					isCancelled = true;
					fail();
				};
				const loading = main_core.Runtime.loadExtension('ui.markdown.to-html');
				loading.then(exports => {
					if (isCancelled) {
						return;
					}
					if (!main_core.Type.isFunction(exports?.MarkdownToHtmlRenderer)) {
						this.rejectRequest = null;
						fail();
						return;
					}
					this.rendererClass = exports.MarkdownToHtmlRenderer;
					if (main_core.Type.isString(this.content)) {
						this.rejectRequest = null;
						resolve(this);
						return;
					}
					const xhr = new XMLHttpRequest();
					this.xhr = xhr;
					xhr.onreadystatechange = () => {
						if (xhr.readyState !== XMLHttpRequest.DONE) {
							return;
						}
						this.xhr = null;
						this.rejectRequest = null;
						const isSuccess = xhr.status >= 200 && xhr.status < 300 || Boolean(xhr.status === 0 && xhr.response);
						if (isSuccess) {
							this.content = main_core.Type.isString(xhr.response) ? xhr.response : '';
							resolve(this);
						} else {
							fail();
						}
					};
					xhr.open('GET', main_core.Uri.addParam(String(this.src), {
						ts: 'bxviewerText'
					}), true);
					xhr.responseType = 'text';
					xhr.send();
				}).catch(() => {
					if (!isCancelled) {
						this.xhr = null;
						this.rejectRequest = null;
						fail();
					}
				});
			});
		}
		prepareToShow() {
			if (this.contentNode && this.isSheetComplete) {
				return Promise.resolve();
			}
			const content = this.content ?? '';
			const signal = this.startRender();
			return this.renderDocumentInChunks(content, signal).then(result => {
				if (signal.aborted) {
					throw getAbortReason(signal);
				}
				this.buildSheet(content, result, signal);
				this.isSheetPending = true;
			});
		}
		render() {
			if (this.contentNode && (this.isSheetPending || this.isSheetComplete)) {
				this.isSheetPending = false;
				return this.contentNode;
			}
			const content = this.content ?? '';
			const signal = this.startRender();
			this.buildSheet(content, this.renderWholeDocument(content, signal), signal);
			return this.contentNode;
		}
		startRender() {
			this.abortController?.abort();
			this.abortController = new AbortController();
			this.isSheetComplete = false;
			this.isSheetPending = false;
			return this.abortController.signal;
		}
		buildSheet(content, result, signal) {
			this.sheetNode = main_core.Dom.create('div', {
				attrs: {
					className: 'ui-viewer-markdown__sheet ui-typography-container --ui-context-content-light'
				}
			});
			if (result?.status === 'rendered') {
				this.sheetNode.append(result.fragment);
				void result.diagramsReady.then(isFinal => {
					if (isFinal && !signal.aborted) {
						this.isSheetComplete = true;
					}
				});
			} else {
				this.isSheetComplete = true;
				main_core.Dom.append(this.createSourceNode(content), this.sheetNode);
			}
			const title = this.getTitle();
			const attrs = {
				className: 'ui-viewer-item-document-content ui-viewer-markdown',
				tabindex: '0'
			};
			if (main_core.Type.isStringFilled(title)) {
				attrs.role = 'region';
				attrs['aria-label'] = title;
			}
			this.contentNode = main_core.Dom.create('div', {
				attrs,
				children: [this.sheetNode]
			});
		}
		createSourceNode(text) {
			return main_core.Dom.create('pre', {
				attrs: {
					className: 'ui-viewer-markdown__source'
				},
				text
			});
		}
		async renderDocumentInChunks(content, signal) {
			const Renderer = this.rendererClass;
			try {
				const renderer = new Renderer({
					budget: 'document',
					smileys: false
				});
				return await renderer.renderDocument(content, {
					signal,
					renderRefused: text => this.createSourceNode(text),
					imageReferrerPolicy: 'no-referrer'
				});
			} catch (error) {
				if (signal.aborted) {
					throw getAbortReason(signal);
				}
				console.error('BX.UI.Viewer.Markdown: the document could not be rendered', error);
				return null;
			}
		}
		renderWholeDocument(content, signal) {
			const Renderer = this.rendererClass;
			try {
				const renderer = new Renderer({
					budget: 'document',
					smileys: false
				});
				const result = renderer.render(content, {
					signal
				});
				if (result.status === 'rendered') {
					for (const image of result.fragment.querySelectorAll('img')) {
						image.setAttribute('referrerpolicy', 'no-referrer');
					}
				}
				return result;
			} catch (error) {
				console.error('BX.UI.Viewer.Markdown: the document could not be rendered', error);
				return null;
			}
		}
		handleKeyPress(event) {
			const area = this.contentNode;
			if (!this.isLoaded || !area) {
				return false;
			}
			const isInside = event.target instanceof Node && area.contains(event.target);
			if (isInside && event.code === 'Space') {
				return true;
			}
			const wideBlock = isInside && ['ArrowLeft', 'ArrowRight'].includes(event.code) ? this.getWideBlock(event.target) : null;
			if (wideBlock) {
				event.preventDefault();
				wideBlock.scrollBy({
					left: event.code === 'ArrowRight' ? ARROW_SCROLL_STEP : -ARROW_SCROLL_STEP
				});
				return true;
			}
			if (!isInside && ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.code) && !this.isKeyTakenByTarget(event.target)) {
				area.focus({
					preventScroll: true
				});
			}
			return false;
		}
		isSwipeTakenByTarget(target) {
			return this.getWideBlock(target) !== null;
		}
		getWideBlock(target) {
			const block = target instanceof Element ? target.closest(SCROLLED_BLOCK_SELECTOR) : null;
			return block !== null && block.scrollWidth > block.clientWidth ? block : null;
		}
		isKeyTakenByTarget(target) {
			if (!(target instanceof Element)) {
				return false;
			}
			return target instanceof HTMLElement && target.isContentEditable || target.closest('input, textarea, select, [role="menu"], [role="listbox"], .popup-window') !== null;
		}
		abort() {
			const reject = this.rejectRequest;
			if (!reject || this.isLoaded) {
				return false;
			}
			const xhr = this.xhr;
			this.xhr = null;
			this.rejectRequest = null;
			if (xhr) {
				xhr.onreadystatechange = null;
				xhr.abort();
			}
			reject();
			return true;
		}
		afterRender() {
			this.watchWideBlocks();
		}
		watchWideBlocks() {
			this.unwatchWideBlocks();
			const sheet = this.sheetNode;
			if (!sheet) {
				return;
			}
			this.updateWideBlocks();
			if (!main_core.Type.isUndefined(window.ResizeObserver)) {
				this.resizeObserver = new ResizeObserver(() => this.updateWideBlocks());
				this.resizeObserver.observe(sheet);
			}
		}
		unwatchWideBlocks() {
			this.resizeObserver?.disconnect();
			this.resizeObserver = null;
		}
		updateWideBlocks() {
			const sheet = this.sheetNode;
			if (!sheet?.isConnected) {
				return;
			}
			for (const block of sheet.querySelectorAll(WIDE_BLOCK_SELECTOR)) {
				const isWide = block.scrollWidth > block.clientWidth;
				if (isWide && !block.hasAttribute('tabindex')) {
					main_core.Dom.attr(block, {
						tabindex: '0',
						[TAB_STOP_ATTRIBUTE]: 'true'
					});
				} else if (!isWide && block.hasAttribute(TAB_STOP_ATTRIBUTE)) {
					if (block.contains(document.activeElement)) {
						this.dropTabStopOnBlur(block);
					} else {
						main_core.Dom.attr(block, {
							tabindex: null,
							[TAB_STOP_ATTRIBUTE]: null
						});
					}
				}
			}
		}
		dropTabStopOnBlur(block) {
			if (blocksAwaitingBlur.has(block)) {
				return;
			}
			blocksAwaitingBlur.add(block);
			const handleFocusOut = event => {
				if (event.relatedTarget instanceof Node && block.contains(event.relatedTarget)) {
					return;
				}
				main_core.Event.unbind(block, 'focusout', handleFocusOut);
				blocksAwaitingBlur.delete(block);
				if (block.hasAttribute(TAB_STOP_ATTRIBUTE) && block.scrollWidth <= block.clientWidth) {
					main_core.Dom.attr(block, {
						tabindex: null,
						[TAB_STOP_ATTRIBUTE]: null
					});
				}
			};
			main_core.Event.bind(block, 'focusout', handleFocusOut);
		}
		beforeHide() {
			this.unwatchWideBlocks();
			if (!this.isSheetPending) {
				this.abortController?.abort();
			}
			super.beforeHide();
		}
		destroy() {
			this.abort();
			this.abortController?.abort();
			this.unwatchWideBlocks();
			super.destroy();
		}
		getContentWidth() {
			return Promise.resolve(this.sheetNode.offsetWidth);
		}
	}
	function getAbortReason(signal) {
		return main_core.Type.isUndefined(signal.reason) ? new DOMException('Aborted', 'AbortError') : signal.reason;
	}

	class Unknown extends Item {
		render() {
			return main_core.Dom.create('div', {
				props: {
					className: 'ui-viewer-unsupported'
				},
				children: [main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-unsupported-title'
					},
					text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_UNKNOWN_TITLE')
				}), main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-unsupported-text'
					},
					text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_UNKNOWN_NOTICE')
				}), main_core.Dom.create('a', {
					props: {
						className: 'ui-btn ui-btn-light-border ui-btn-themes',
						href: this.getSrc(),
						target: '_blank'
					},
					text: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_UNKNOWN_DOWNLOAD_ACTION')
				})]
			});
		}
	}

	class Video extends Item {
		constructor(rawOptions) {
			super(rawOptions);
			this.player = null;
			this.sources = [];
			this.contentNode = null;
			this.forceTransformation = false;
			this.videoWidth = null;
			this.playerId = `playerId_${this.generateUniqueId()}`;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.playerId = `playerId_${this.generateUniqueId()}`;
			if (main_core.Type.isStringFilled(node.dataset.sources)) {
				const sources = JSON.parse(node.dataset.sources);
				if (main_core.Type.isArray(sources)) {
					this.sources = sources.map(source => {
						if (source.type === 'video/quicktime') {
							const mp4 = {
								...source
							};
							mp4.type = 'video/mp4';
							return mp4;
						}
						return source;
					});
					if (main_core.Type.isStringFilled(node.dataset.viewerWidth) && main_core.Type.isStringFilled(node.dataset.viewerHeight)) {
						this.width = node.dataset.viewerWidth;
						this.height = node.dataset.viewerHeight;
					}
				}
			} else if (!main_core.Type.isUndefined(node.dataset.viewerResized)) {
				this.sources = [{
					src: node.dataset.src,
					type: node.dataset.type
				}, {
					src: node.dataset.src,
					type: 'video/mp4'
				}];
				this.width = node.dataset.width;
				this.height = node.dataset.height;
			}
		}
		applyReloadOptions(options) {
			if (options.forceTransformation) {
				this.forceTransformation = true;
			}
		}
		loadData() {
			return new Promise((resolve, reject) => {
				const rejectWithError = () => {
					reject({
						item: this,
						type: 'error'
					});
				};
				loadVideoPlayer().then(() => {
					if (this.sources.length > 0 && !this.forceTransformation) {
						resolve(this);
						return;
					}
					const headers = [{
						name: 'BX-Viewer-src',
						value: this.src
					}];
					headers.push({
						name: this.forceTransformation ? 'BX-Viewer-force-transformation' : 'BX-Viewer',
						value: 'video'
					});
					const ajaxPromise = main_core.ajax.promise({
						url: main_core.Uri.addParam(String(this.src), {
							ts: 'bxviewer'
						}),
						method: 'GET',
						dataType: 'json',
						headers
					});
					ajaxPromise.then(response => {
						if (!response || !response.data) {
							const errors = response ? response.errors : [];
							reject({
								item: this,
								type: 'error',
								errors: errors || []
							});
							return;
						}
						if (Object.prototype.hasOwnProperty.call(response.data, 'pullTag')) {
							if (!this.isTransforming) {
								this.registerTransformationHandler(response.data.pullTag);
							}
							this.isTransforming = true;
						} else {
							this.isTransforming = false;
							if (response.data.data) {
								this.width = response.data.data.width;
								this.height = response.data.data.height;
								this.sources = response.data.data.sources;
							}
							resolve(this);
						}
					}).catch(rejectWithError);
				}).catch(rejectWithError);
			});
		}
		handleAfterInit() {
			if (this.handleVideoError()) {
				return;
			}
			const {
				vjsPlayer
			} = this.player;
			if (vjsPlayer.videoWidth() > 0 && vjsPlayer.videoHeight() > 0) {
				this.adjustVideo();
			} else {
				main_core_events.EventEmitter.subscribeOnce(this.player, 'Player:onLoadedMetadata', () => {
					this.adjustVideo();
				});
			}
		}
		handleVideoError() {
			if (this.player.vjsPlayer.error() && !this.forceTransformation) {
				this.controller.reload(this, {
					forceTransformation: true
				});
				return true;
			}
			return false;
		}
		adjustVideo() {
			const container = this.contentNode;
			if (!container) {
				return;
			}
			if (!this.player.vjsPlayer) {
				return;
			}
			this.adjustVideoWidth(this.player.width, this.player.height, this.player.vjsPlayer.videoWidth(), this.player.vjsPlayer.videoHeight());
			main_core.Dom.addClass(container, 'player-loaded');
			main_core.Dom.style(container, 'opacity', 1);
			this.controller.hideLoading();
		}
		adjustVideoWidth(maxWidth, maxHeight, videoWidth, videoHeight) {
			if (!maxWidth || !maxHeight || !videoWidth || !videoHeight) {
				return false;
			}
			const boundedHeight = Math.min(maxHeight, window.innerHeight - 250);
			let width = Math.max(videoWidth, 400);
			let height = Math.max(videoHeight, 130);
			if (videoHeight > boundedHeight || videoWidth > maxWidth) {
				const resultRelativeSize = maxWidth / boundedHeight;
				const videoRelativeSize = videoWidth / videoHeight;
				let reduceRatio = 1;
				if (resultRelativeSize > videoRelativeSize) {
					reduceRatio = boundedHeight / videoHeight;
				} else {
					reduceRatio = maxWidth / videoWidth;
				}
				width = Math.max(videoWidth * reduceRatio, 400);
				height = Math.max(videoHeight * reduceRatio, 130);
			}
			this.player.vjsPlayer.fluid(false);
			main_core.Dom.style(this.contentNode, 'width', `${width}px`);
			main_core.Dom.style(this.contentNode, 'height', `${height}px`);
			this.player.vjsPlayer.width('auto');
			this.player.vjsPlayer.height('auto');
			main_core.Dom.style(this.player.vjsPlayer.el(), 'width', '100%');
			main_core.Dom.style(this.player.vjsPlayer.el(), 'min-width', '300px');
			main_core.Dom.style(this.player.vjsPlayer.el(), 'aspect-ratio', `${width} / ${height}`);
			main_core.Dom.style(this.player.vjsPlayer.el(), 'height', 'auto');
			this.videoWidth = width;
			this.resolveContentWidth?.(this.videoWidth);
			return true;
		}
		getContentWidth() {
			return new Promise(resolve => {
				this.resolveContentWidth = resolve;
				if (this.videoWidth) {
					resolve(this.videoWidth);
				}
			});
		}
		render(options) {
			if (this.player === null) {
				this.player = new (getVideoPlayer().Player)(this.playerId, {
					autoplay: options?.asFirstToShow === true,
					width: this.width,
					height: this.height,
					sources: this.sources,
					disablePictureInPicture: this.shouldDisablePictureInPicture()
				});
				this.controller.showLoading();
				main_core_events.EventEmitter.subscribe(this.player, 'Player:onAfterInit', this.handleAfterInit.bind(this));
				main_core_events.EventEmitter.subscribe(this.player, 'Player:onError', this.handleVideoError.bind(this));
				main_core_events.EventEmitter.subscribe(this.player, 'Player:onEnterPictureInPicture', () => {
					this.controller.close();
				});
				main_core_events.EventEmitter.subscribe(this.player, 'Player:onLeavePictureInPicture', () => {
					if (this.player) {
						this.player.pause();
						if (!this.controller.isOpen()) {
							this.player.destroy();
							this.player = null;
						}
					}
				});
				this.contentNode = main_core.Dom.create('div', {
					attrs: {
						className: 'ui-viewer-video'
					},
					style: {
						opacity: 0
					},
					children: [this.player.createElement()]
				});
			} else {
				this.adjustVideo();
			}
			return this.contentNode;
		}
		shouldDisablePictureInPicture() {
			return main_core.Browser.isFirefox() || navigator.userAgent.includes('YaBrowser');
		}
		asFirstToShow() {
			if (this.player) {
				this.player.vjsPlayer.one('canplay', () => {
					this.player.mute(false);
					this.player.play();
					this.player.focus();
				});
			}
		}
		afterRender() {
			const disablePictureInPicture = this.shouldDisablePictureInPicture() && !this.player.isInited();
			this.player.init();
			if (disablePictureInPicture) {
				const controlBar = this.player.vjsPlayer.controlBar;
				const removePlayerControl = controlBar.removeChild;
				removePlayerControl.call(controlBar, 'PictureInPictureToggle');
			}
		}
		destroy() {
			super.destroy();
			if (this.player !== null && this.player.vjsPlayer && !this.player.vjsPlayer.isInPictureInPicture()) {
				this.player.destroy();
				this.player = null;
			}
		}
		beforeHide() {
			if (this.player !== null && this.player.vjsPlayer && !this.player.vjsPlayer.isInPictureInPicture()) {
				this.player.pause();
			}
		}
		handleResize() {
			this.adjustVideo();
		}
	}

	class InlineController extends Controller {
		constructor(options) {
			super(options || {});
		}
		adjustViewport() {}
		addBodyPadding() {}
		adjustViewerHeight() {}
		renderItemByNode(node) {
			if (!node) {
				return;
			}
			void this.buildItemListByNode(node).then(items => {
				if (items.length === 0) {
					return;
				}
				void this.setItems(items).then(() => {
					this.open(0);
				});
			});
		}
		getViewerContainer() {
			if (!this.layout.container) {
				const container = main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-inner'
					},
					children: [this.getItemContainer()]
				});
				this.layout.inner = container;
				this.layout.container = container;
			}
			return this.layout.container;
		}
		handleClickOnItemContainer() {}
		handleKeyPress() {}
		isEmbedded() {
			return true;
		}
		getImageViewportSize() {
			const container = this.getItemContainer();
			return {
				width: container.clientWidth,
				height: container.clientHeight
			};
		}
	}

	const PRINT_SCALE = 1;
	class PrintService {
		#objectUrls = [];
		#destroyed = false;
		constructor(rawOptions) {
			const options = rawOptions || {};
			this.pdf = options.pdf;
			this.iframe = null;
			this.documentOverview = {};
		}
		init() {
			if (main_core.Type.isNumber(this.documentOverview.width)) {
				return Promise.resolve(this.documentOverview);
			}
			return this.pdf.getPage(1).then(page => {
				const viewport = page.getViewport({
					scale: PRINT_SCALE
				});
				this.documentOverview = {
					width: viewport.width,
					height: viewport.height,
					rotation: viewport.rotation
				};
				return this.documentOverview;
			});
		}
		prepare(rawOptions) {
			const options = rawOptions || {};
			const pageCount = this.pdf.numPages;
			let currentPage = -1;
			let onProgress = null;
			if (main_core.Type.isFunction(options.onProgress)) {
				onProgress = options.onProgress;
			}
			this.frame = this.createIframe();
			return new Promise((resolve, reject) => {
				const process = () => {
					if (!this.frame.contentWindow) {
						return;
					}
					if (++currentPage >= pageCount) {
						setTimeout(() => {
							resolve();
						}, 1000);
						return;
					}
					this.renderPage(currentPage + 1).then(() => {
						if (onProgress && this.frame.contentWindow) {
							onProgress(currentPage + 1, pageCount);
						}
						process();
					}).catch(reject);
				};
				process();
			});
		}
		renderPage(pageNumber) {
			return this.pdf.getPage(pageNumber).then(page => {
				const scratchCanvas = document.createElement('canvas');
				const viewport = page.getViewport({
					scale: PRINT_SCALE
				});
				const PRINT_RESOLUTION = 150;
				const PRINT_UNITS = PRINT_RESOLUTION / 72;
				scratchCanvas.width = Math.floor(viewport.width * PRINT_UNITS);
				scratchCanvas.height = Math.floor(viewport.height * PRINT_UNITS);
				const CSS_UNITS = 96 / 72;
				const width = `${Math.floor(viewport.width * CSS_UNITS)}px`;
				const height = `${Math.floor(viewport.height * CSS_UNITS)}px`;
				const ctx = scratchCanvas.getContext('2d');
				ctx.save();
				ctx.fillStyle = 'rgb(255, 255, 255)';
				ctx.fillRect(0, 0, scratchCanvas.width, scratchCanvas.height);
				ctx.restore();
				const renderContext = {
					canvasContext: ctx,
					transform: [PRINT_UNITS, 0, 0, PRINT_UNITS, 0, 0],
					viewport: page.getViewport({
						scale: PRINT_SCALE,
						rotation: viewport.rotation
					}),
					intent: 'print'
				};
				return page.render(renderContext).promise.then(() => {
					return {
						scratchCanvas,
						width,
						height
					};
				});
			}).then(printItem => {
				const frameWindow = this.frame?.contentWindow;
				if (!frameWindow) {
					return;
				}
				const img = document.createElement('img');
				main_core.Dom.style(img, 'width', printItem.width);
				main_core.Dom.style(img, 'height', printItem.height);
				const scratchCanvas = printItem.scratchCanvas;
				if ('toBlob' in scratchCanvas && !this.disableCreateObjectURL) {
					scratchCanvas.toBlob(blob => {
						if (this.#destroyed || !blob) {
							return;
						}
						img.src = URL.createObjectURL(blob);
						this.#objectUrls.push(img.src);
					});
				} else {
					img.src = scratchCanvas.toDataURL();
				}
				const wrapper = document.createElement('div');
				main_core.Dom.append(img, wrapper);
				main_core.Dom.append(wrapper, frameWindow.document.body);
			});
		}
		destroy() {
			this.#destroyed = true;
			if (this.frame) {
				main_core.Dom.remove(this.frame);
			}
			this.#objectUrls.forEach(url => URL.revokeObjectURL(url));
			this.#objectUrls = [];
		}
		createIframe() {
			const frame = document.createElement('iframe');
			frame.src = 'about:blank';
			frame.name = 'document-print-frame';
			main_core.Dom.style(frame, 'display', 'none');
			main_core.Dom.append(frame, document.body);
			const frameWindow = frame.contentWindow;
			const frameDoc = frameWindow.document;
			frameDoc.open();
			frameDoc.write('<html><head>');
			const pageSize = this.getDocumentOverview();
			let headTags = '<style>';
			headTags += 'html, body { background: #fff !important; height: 100%; }';
			headTags += '@supports ((size:A4) and (size:1pt 1pt)) {';
			headTags += `@page { size: ${pageSize.width}pt ${pageSize.height}pt;}}`;
			headTags += '#ad{ display:none;}';
			headTags += '#leftbar{ display:none;}';
			headTags += '</style>';
			frameDoc.write(headTags);
			frameDoc.write('</head><body>');
			frameDoc.write('</body></html>');
			frameDoc.close();
			return frame;
		}
		performPrint() {
			this.frame.contentWindow.focus();
			this.frame.contentWindow.print();
		}
		getDocumentOverview() {
			return this.documentOverview;
		}
	}

	function getPageLayerStyle(canvas, rotation) {
		const normalizedRotation = (rotation % 360 + 360) % 360;
		if (normalizedRotation % 180 === 0) {
			return {
				margin: `-${canvas.offsetHeight}px auto 0 auto`,
				height: `${canvas.height}px`,
				width: `${canvas.width}px`,
				transform: normalizedRotation === 180 ? 'rotate(180deg)' : null
			};
		}
		const layerWidth = canvas.height;
		const layerHeight = canvas.width;
		const verticalBorders = canvas.offsetHeight - canvas.height;
		const horizontalBorders = canvas.offsetWidth - canvas.width;
		const canvasLeft = `max(0px, 50% - ${canvas.offsetWidth / 2}px) + ${horizontalBorders / 2}px`;
		const marginLeft = `calc(${canvasLeft} + ${(canvas.width - layerWidth) / 2}px)`;
		return {
			margin: `-${layerHeight + verticalBorders}px 0 0 ${marginLeft}`,
			height: `${layerHeight}px`,
			width: `${layerWidth}px`,
			transform: `translateY(${(layerHeight - canvas.height) / 2}px) rotate(${normalizedRotation}deg)`
		};
	}

	const DEFAULT_SCALE = 1.4;
	const SCALE_MIN = 0.5;
	const SCALE_MAX = 3;
	const PAGES_TO_PRELOAD = 3;
	function isInvalidPdf(error) {
		return error?.name === 'InvalidPDFException';
	}
	function logError(error) {
		console.error(error);
	}
	class Document extends Item {
		static #loadingLibraryPromise = null;
		#pdfjs = null;
		#pageNumber = 1;
		#firstPageHeight = null;
		#loadingDocumentPromise = null;
		#updatingScalePromise = null;
		#pdfSrc;
		#controlsEvent = null;
		#controlsTimeoutId = null;
		#renderGeneration = 0;
		pdfPages = {};
		scale = DEFAULT_SCALE;
		pdfRenderedPages = {};
		lastRenderedPdfPage = 0;
		extraActions = null;
		disableAnnotationLayer = true;
		#isPrinting = false;
		constructor(rawOptions) {
			super(rawOptions);
			const options = rawOptions || {};
			this.scale = options.scale || DEFAULT_SCALE;
		}
		setPropertiesByNode(node) {
			super.setPropertiesByNode(node);
			this.disableAnnotationLayer = Object.prototype.hasOwnProperty.call(node.dataset, 'disableAnnotationLayer') ? true : this.disableAnnotationLayer;
		}
		applyReloadOptions(options) {
			this.controller.unsetCachedData(this.src);
		}
		listContainerModifiers() {
			const result = ['ui-viewer-document'];
			if (this.controller.stretch) {
				result.push('--stretch');
			}
			return result;
		}
		setSrc(src) {
			this.src = src;
			this.#pdfSrc = null;
			return this.#resetState();
		}
		setPdfSource(pdfSource) {
			this.#pdfSrc = pdfSource;
			return this.#resetState();
		}
		#resetState() {
			this.pdfRenderedPages = {};
			this.lastRenderedPdfPage = null;
			this.pdfDocument = null;
			this.#loadingDocumentPromise = null;
			this.pdfPages = {};
			this.#firstPageHeight = null;
			this.setPageNumber(1);
			this.#cancelPrint();
			return this;
		}
		#cancelPrint() {
			if (!this.printer) {
				return;
			}
			this.hidePrintProgress();
			this.printer.destroy();
			this.printer = undefined;
			this.#isPrinting = false;
		}
		loadLibrary() {
			if (Document.#loadingLibraryPromise !== null) {
				return Document.#loadingLibraryPromise;
			}
			Document.#loadingLibraryPromise = new Promise((resolve, reject) => {
				main_core.Runtime.loadExtension('ui.pdfjs').then(pdfjs => {
					if (!pdfjs.GlobalWorkerOptions.workerSrc) {
						pdfjs.GlobalWorkerOptions.workerSrc = '/bitrix/js/ui/pdfjs/dist/pdfjs.worker.bundle.js';
					}
					Document.#loadingLibraryPromise = null;
					resolve(pdfjs);
				}).catch(error => {
					Document.#loadingLibraryPromise = null;
					reject(error);
				});
			});
			return Document.#loadingLibraryPromise;
		}
		loadData() {
			return new Promise((resolve, reject) => {
				const rejectWithError = () => {
					reject({
						item: this,
						type: 'error'
					});
				};
				if (this.#pdfSrc) {
					this.#resolveWhenLibraryLoaded(resolve, rejectWithError);
					return;
				}
				const ajaxPromise = main_core.ajax.promise({
					url: main_core.Uri.addParam(String(this.src), {
						ts: 'bxviewer'
					}),
					method: 'GET',
					dataType: 'json',
					headers: [{
						name: 'BX-Viewer-src',
						value: this.src
					}, {
						name: 'BX-Viewer',
						value: 'document'
					}]
				});
				ajaxPromise.then(response => {
					if (!response || !response.data) {
						this.isTransforming = false;
						reject({
							item: this,
							message: main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_TRANSFORMATION_ERROR_1', {
								'#DOWNLOAD_LINK#': main_core.Text.encode(String(this.getSrc()))
							}),
							type: 'error'
						});
						return;
					}
					if (Object.prototype.hasOwnProperty.call(response.data, 'pullTag')) {
						if (!this.isTransforming) {
							this.registerTransformationHandler(response.data.pullTag);
						}
						this.isTransforming = true;
					}
					if (response.data.data && response.data.data.src) {
						this.isTransforming = false;
						this.#pdfSrc = response.data.data.src;
						this.#resolveWhenLibraryLoaded(resolve, rejectWithError);
					}
				}).catch(rejectWithError);
			});
		}
		#resolveWhenLibraryLoaded(resolve, reject) {
			this.loadLibrary().then(pdfjs => {
				this.#pdfjs = pdfjs;
				resolve(this);
			}).catch(e => {
				console.error('Load pdf library error', e);
				reject();
			});
		}
		render() {
			this.controller.showLoading();
			this.contentNode = main_core.Tag.render`
			<div
				class="ui-viewer-item-document-content"
				style="--scale-factor: ${this.scale};"
				tabindex="2208"
			></div>
		`;
			const handleScroll = main_core.Runtime.throttle(this.handleScrollDocument.bind(this), 100);
			main_core.Event.bind(this.contentNode, 'scroll', handleScroll);
			return this.contentNode;
		}
		getNakedActions() {
			const nakedActions = super.getNakedActions();
			return this.insertPrintBeforeInfo(nakedActions);
		}
		insertPrintBeforeInfo(rawActions) {
			let actions = rawActions || [];
			let infoIndex = null;
			for (const [i, action] of actions.entries()) {
				if (action.type === 'info') {
					infoIndex = i;
				}
			}
			const printAction = {
				type: 'print',
				action: this.print.bind(this)
			};
			if (infoIndex === null) {
				actions.push(printAction);
			} else {
				actions = main_core.util.insertIntoArray(actions, infoIndex, printAction);
			}
			return actions;
		}
		renderExtraActions() {
			if (this.extraActions === null) {
				this.extraActions = main_core.Tag.render`
				<div class="ui-viewer-extra-actions">
					<div 
						class="ui-viewer-action-btn" 
						onclick="${this.zoomOut.bind(this)}"
						title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_OUT'))}"
					>
						<div class="ui-icon-set --zoom-out ui-viewer-action-btn-icon"></div>
					</div>
					<div 
						class="ui-viewer-action-btn" 
						onclick="${this.zoomIn.bind(this)}" 
						title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_IN'))}"
					>
						<div class="ui-icon-set --zoom-in ui-viewer-action-btn-icon"></div>
					</div>
					<div 
						class="ui-viewer-action-btn" 
						onclick="${this.print.bind(this)}" 
						title="${main_core.Text.encode(main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_ACTION_PRINT'))}"
					>
						<div class="ui-icon-set --print-1 ui-viewer-action-btn-icon"></div>
					</div>
				</div>
			`;
			}
			return this.extraActions;
		}
		zoomIn() {
			const newScale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, this.scale * 1.1));
			this.#updateScaleAndControls(newScale);
		}
		zoomOut() {
			const newScale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, this.scale * 0.9));
			this.#updateScaleAndControls(newScale);
		}
		#updateScaleAndControls(scale) {
			const renderGeneration = this.#renderGeneration;
			void this.updateScale(scale).then(() => {
				if (renderGeneration === this.#renderGeneration) {
					this.controller.adjustControlsSize(this.getContentWidth());
				}
			});
		}
		getFirstDocumentPageHeight() {
			if (this.#firstPageHeight) {
				return Promise.resolve(this.#firstPageHeight);
			}
			return new Promise(resolve => {
				this.getDocumentPage(this.pdfDocument, 1).then(page => {
					const viewport = this.#getViewport(page);
					this.#firstPageHeight = viewport.height;
					resolve(this.#firstPageHeight);
				}).catch(logError);
			});
		}
		handleScrollDocument(event) {
			this.getFirstDocumentPageHeight().then(height => {
				const contentNode = this.contentNode;
				const scrollBottom = contentNode.scrollHeight - contentNode.scrollTop - contentNode.clientHeight;
				if (scrollBottom < height * PAGES_TO_PRELOAD && this.pdfDocument.numPages > this.lastRenderedPdfPage) {
					for (let i = this.lastRenderedPdfPage + 1; i <= Math.min(this.pdfDocument.numPages, this.lastRenderedPdfPage + PAGES_TO_PRELOAD); i++) {
						this.renderDocumentPage(this.pdfDocument, i);
					}
				}
				this.setPageNumber(contentNode.scrollTop / height + 1);
			}).catch(logError);
		}
		loadDocument() {
			if (this.pdfDocument) {
				return Promise.resolve(this.pdfDocument);
			}
			if (this.#loadingDocumentPromise) {
				return this.#loadingDocumentPromise;
			}
			const isStale = () => this.#loadingDocumentPromise !== loadingDocumentPromise;
			const loadingDocumentPromise = new Promise(resolve => {
				this.loadData().then(() => {
					if (isStale()) {
						resolve(this.loadDocument());
						return;
					}
					this.#openPdfDocument(isStale, resolve);
				}).catch(() => {
					this.#forgetFailedDocumentLoading(isStale);
				});
			});
			this.#loadingDocumentPromise = loadingDocumentPromise;
			return loadingDocumentPromise;
		}
		#openPdfDocument(isStale, resolve) {
			const library = this.#pdfjs === null ? this.loadLibrary() : Promise.resolve(this.#pdfjs);
			library.then(pdfjs => {
				this.#pdfjs = pdfjs;
				return pdfjs.getDocument(this.#pdfSrc).promise;
			}).then(pdf => {
				if (isStale()) {
					void pdf.destroy();
					resolve(this.loadDocument());
					return;
				}
				this.pdfDocument = pdf;
				this.#loadingDocumentPromise = null;
				resolve(this.pdfDocument);
			}).catch(error => {
				logError(error);
				const isCurrentLoading = !isStale();
				this.#forgetFailedDocumentLoading(isStale);
				if (isCurrentLoading && isInvalidPdf(error)) {
					this.#showInvalidDocumentError();
				}
			});
		}
		#showInvalidDocumentError() {
			const controller = this.controller;
			if (controller?.isOpen()) {
				controller.handleItemError({
					item: this,
					type: 'error'
				});
			}
		}
		#forgetFailedDocumentLoading(isStale) {
			if (!isStale()) {
				this.#loadingDocumentPromise = null;
			}
		}
		getDocumentPage(pdf, pageNumber) {
			if (this.pdfPages[pageNumber]) {
				return Promise.resolve(this.pdfPages[pageNumber]);
			}
			return new Promise(resolve => {
				pdf.getPage(pageNumber).then(page => {
					this.pdfPages[pageNumber] = page;
					resolve(this.pdfPages[pageNumber]);
				}).catch(logError);
			});
		}
		renderDocumentPage(pdf, pageNumber) {
			const pagePromise = this.pdfRenderedPages[pageNumber];
			if (pagePromise instanceof Promise) {
				return pagePromise;
			}
			if (pagePromise) {
				return Promise.resolve(pagePromise);
			}
			const renderGeneration = this.#renderGeneration;
			const isStale = () => renderGeneration !== this.#renderGeneration;
			this.pdfRenderedPages[pageNumber] = new Promise(resolve => {
				this.getDocumentPage(pdf, pageNumber).then(page => {
					this.#drawDocumentPage(pdf, page, pageNumber, isStale, resolve);
				}).catch(logError);
			});
			return this.pdfRenderedPages[pageNumber];
		}
		#drawDocumentPage(pdf, page, pageNumber, isStale, resolve) {
			if (isStale()) {
				return;
			}
			const canvas = this.createCanvasPage();
			const viewport = this.#getViewport(page);
			canvas.height = viewport.height;
			canvas.width = viewport.width;
			const renderTask = page.render({
				canvasContext: canvas.getContext('2d'),
				viewport
			});
			if (!this.disableAnnotationLayer) {
				renderTask.promise.then(() => {
					const annotationLayerNode = main_core.Dom.create('div', {
						props: {
							className: 'ui-viewer-pdf-annotation-layer'
						}
					});
					main_core.Dom.insertAfter(annotationLayerNode, canvas);
					return this.#renderAnnotationLayer(page, canvas, annotationLayerNode, pdf);
				}).catch(logError);
			}
			renderTask.promise.then(() => {
				const textLayerNode = main_core.Dom.create('div', {
					props: {
						className: 'ui-viewer-pdf-text-layer'
					}
				});
				main_core.Dom.insertAfter(textLayerNode, canvas);
				return this.#renderTextLayer(page, canvas, textLayerNode);
			}).catch(logError);
			this.lastRenderedPdfPage = Math.max(pageNumber, this.lastRenderedPdfPage);
			if (pageNumber === 1) {
				this.firstWidthDocumentPage = canvas.width;
			}
			renderTask.promise.then(() => {
				if (isStale()) {
					return;
				}
				this.controller.hideLoading();
				this.pdfRenderedPages[pageNumber] = page;
				resolve(page, canvas);
			}).catch(logError);
		}
		#getViewport(page) {
			return page.getViewport({
				scale: this.scale
			});
		}
		#renderAnnotationLayer(page, canvas, annotationLayerNode, pdf) {
			return page.getAnnotations().then(annotationData => {
				const viewport = this.#getViewport(page);
				this.#applyPageLayerStyle(annotationLayerNode, canvas, viewport.rotation);
				const annotationLayer = new (this.#getPdfjs().AnnotationLayer)({
					div: annotationLayerNode,
					accessibilityManager: null,
					annotationCanvasMap: new Map(),
					l10n: {
						async translate(element) {
							return Promise.resolve();
						},
						async get(key, args) {
							return Promise.resolve(key);
						}
					},
					page,
					viewport
				});
				const pdfLinkService = new (this.#getPdfjs().PDFLinkService)();
				pdfLinkService.setDocument(pdf);
				return annotationLayer.render({
					viewport: viewport.clone({
						dontFlip: true
					}),
					linkService: pdfLinkService,
					div: annotationLayerNode,
					annotations: annotationData,
					page
				}).promise;
			});
		}
		#getPdfjs() {
			return this.#pdfjs;
		}
		#applyPageLayerStyle(layerNode, canvas, rotation) {
			Object.entries(getPageLayerStyle(canvas, rotation)).forEach(([property, value]) => {
				main_core.Dom.style(layerNode, property, value);
			});
		}
		#renderTextLayer(page, canvas, textLayerNode) {
			const viewport = this.#getViewport(page);
			this.#applyPageLayerStyle(textLayerNode, canvas, viewport.rotation);
			const textLayer = new (this.#getPdfjs().TextLayer)({
				textContentSource: page.streamTextContent(),
				viewport,
				container: textLayerNode
			});
			return textLayer.render().promise;
		}
		createCanvasPage() {
			const canvas = document.createElement('canvas');
			canvas.className = 'ui-viewer-document-page-canvas';
			main_core.Dom.append(canvas, this.contentNode);
			return canvas;
		}
		getContentWidth() {
			const renderGeneration = this.#renderGeneration;
			return new Promise(resolve => {
				this.loadDocument().then(() => {
					if (renderGeneration !== this.#renderGeneration) {
						return null;
					}
					return this.renderDocumentPage(this.pdfDocument, 1);
				}).then(page => {
					if (page === null) {
						return;
					}
					const contentWidth = this.#getViewport(page).width;
					const contentNode = this.contentNode;
					const scrollWidth = contentNode.offsetWidth - contentNode.clientWidth;
					resolve(contentWidth + scrollWidth);
				}).catch(logError);
			});
		}
		afterRender() {
			const renderGeneration = ++this.#renderGeneration;
			this.loadDocument().then(pdf => {
				if (renderGeneration !== this.#renderGeneration) {
					return;
				}
				for (let i = 1; i <= Math.min(pdf.numPages, PAGES_TO_PRELOAD); i++) {
					if (i === 1) {
						main_core.Event.unbind(window, 'mousemove', this.#handleControls);
						this.#cancelControls();
						this.controller.enableReadingMode(true);
						main_core.Event.bind(window, 'mousemove', this.#handleControls);
					}
					this.renderDocumentPage(pdf, i);
				}
			}).catch(logError);
		}
		beforeHide() {
			this.#renderGeneration++;
			this.pdfRenderedPages = {};
			this.#updatingScalePromise = null;
			this.#firstPageHeight = null;
			main_core.Event.unbind(window, 'mousemove', this.#handleControls);
			this.#cancelControls();
			this.#cancelPrint();
		}
		#handleControls = event => {
			this.#controlsEvent = event;
			if (this.#controlsTimeoutId === null) {
				this.#flushControls();
			}
		};
		#flushControls() {
			const event = this.#controlsEvent;
			if (event === null) {
				this.#controlsTimeoutId = null;
				return;
			}
			this.#controlsEvent = null;
			this.controller.handleVisibleControls(event);
			this.#controlsTimeoutId = setTimeout(() => this.#flushControls(), 20);
		}
		#cancelControls() {
			clearTimeout(this.#controlsTimeoutId);
			this.#controlsTimeoutId = null;
			this.#controlsEvent = null;
		}
		updatePrintProgressMessage(index, total) {
			const progress = Math.round(index / total * 100);
			const text = main_core.Loc.getMessage('JS_UI_VIEWER_ITEM_PREPARING_TO_PRINT').replace('#PROGRESS#', String(progress));
			this.controller.setTextOnLoading(text);
		}
		showPrintProgress(index, total) {
			main_core.Dom.style(this.contentNode, 'opacity', 0.7);
			main_core.Dom.style(this.contentNode, 'filter', 'blur(2px)');
			this.controller.showLoading({
				zIndex: 1
			});
			this.updatePrintProgressMessage(index, total);
		}
		hidePrintProgress() {
			main_core.Dom.style(this.contentNode, 'opacity', null);
			main_core.Dom.style(this.contentNode, 'filter', null);
			this.controller.hideLoading();
		}
		print() {
			if (!this.pdfDocument) {
				return;
			}
			if (this.#isPrinting) {
				return;
			}
			this.showPrintProgress(0, this.pdfDocument.numPages);
			this.printer?.destroy();
			const printer = new PrintService({
				pdf: this.pdfDocument
			});
			this.printer = printer;
			this.#isPrinting = true;
			const isCancelled = () => this.printer !== printer;
			printer.init().then(() => {
				if (isCancelled()) {
					return null;
				}
				return printer.prepare({
					onProgress: this.updatePrintProgressMessage.bind(this)
				});
			}).then(() => {
				if (isCancelled()) {
					return;
				}
				this.hidePrintProgress();
				printer.performPrint();
			}).catch(error => {
				logError(error);
				if (!isCancelled()) {
					this.#cancelPrint();
				}
			}).finally(() => {
				if (!isCancelled()) {
					this.#isPrinting = false;
				}
			});
		}
		handleKeyPress(event) {
			if (!this.isLoaded) {
				return false;
			}
			if (['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp'].includes(event.code)) {
				main_core.focus(this.contentNode);
				return false;
			}
			if (event.code === 'Equal') {
				event.preventDefault();
				event.stopPropagation();
				this.zoomIn();
				return true;
			}
			if (event.code === 'Minus') {
				event.preventDefault();
				event.stopPropagation();
				this.zoomOut();
				return true;
			}
			return false;
		}
		getScale() {
			return this.scale;
		}
		setScale(scale) {
			this.scale = scale;
			return this;
		}
		updateScale(rawScale) {
			if (this.#updatingScalePromise) {
				return this.#updatingScalePromise.then(() => {
					return this.updateScale(rawScale);
				});
			}
			const scale = Number(rawScale);
			if (this.scale === scale) {
				return Promise.resolve();
			}
			const ratio = scale / this.scale;
			const updatePageScale = (page, canvases, annotationLayers, textLayers) => {
				const canvas = canvases[page.pageNumber - 1];
				if (!canvas) {
					return Promise.resolve();
				}
				const viewport = this.#getViewport(page);
				canvas.width = viewport.width;
				canvas.height = viewport.height;
				return page.render({
					canvasContext: canvas.getContext('2d'),
					viewport
				}).promise.then(() => {
					const annotationLayerNode = annotationLayers[page.pageNumber - 1];
					if (!annotationLayerNode) {
						return null;
					}
					main_core.Dom.clean(annotationLayerNode);
					return this.#renderAnnotationLayer(page, canvas, annotationLayerNode, this.pdfDocument);
				}).then(() => {
					const textLayerNode = textLayers[page.pageNumber - 1];
					if (!textLayerNode) {
						return null;
					}
					main_core.Dom.clean(textLayerNode);
					return this.#renderTextLayer(page, canvas, textLayerNode);
				});
			};
			const promises = [];
			this.scale = scale;
			const contentNode = this.contentNode;
			const canvases = [...contentNode.querySelectorAll('canvas[class="ui-viewer-document-page-canvas"]')];
			const annotationLayers = [...contentNode.querySelectorAll('div[class="ui-viewer-pdf-annotation-layer"]')];
			const textLayers = [...contentNode.querySelectorAll('div[class="ui-viewer-pdf-text-layer"]')];
			Object.values(this.pdfRenderedPages).forEach(renderedPage => {
				if (renderedPage instanceof Promise) {
					promises.push(new Promise(resolve => {
						renderedPage.then(page => {
							return updatePageScale(page, canvases, annotationLayers, textLayers);
						}).then(resolve).catch(logError);
					}));
				} else {
					promises.push(updatePageScale(renderedPage, canvases, annotationLayers, textLayers));
				}
			});
			main_core.Dom.style(this.contentNode, {
				'--scale-factor': scale
			});
			const scrollTop = contentNode.scrollTop * ratio;
			contentNode.scrollTo(contentNode.scrollLeft, scrollTop);
			const updatingScalePromise = Promise.all(promises).finally(() => {
				if (this.#updatingScalePromise === updatingScalePromise) {
					this.#updatingScalePromise = null;
					this.#firstPageHeight = null;
				}
			});
			this.#updatingScalePromise = updatingScalePromise;
			return updatingScalePromise;
		}
		getPagesNumber() {
			if (!this.pdfDocument) {
				return null;
			}
			return main_core.Text.toInteger(this.pdfDocument.numPages);
		}
		scrollToPage(pageNumber) {
			const isChanged = this.setPageNumber(pageNumber) !== null;
			if (!isChanged) {
				return Promise.resolve();
			}
			return new Promise(resolve => {
				const renderPromises = [];
				for (let i = 1; i < pageNumber; i++) {
					renderPromises.push(this.renderDocumentPage(this.pdfDocument, i));
				}
				Promise.all(renderPromises).then(pages => {
					let height = 0;
					pages.forEach(page => {
						const viewport = page.getViewport({
							scale: this.scale
						});
						height += viewport.height + 7;
					});
					const contentNode = this.contentNode;
					contentNode.scrollTo(contentNode.scrollLeft, height);
					resolve();
				}).catch(logError);
			});
		}
		getPageNumber() {
			return this.#pageNumber;
		}
		setPageNumber(rawPageNumber) {
			let pageNumber = main_core.Text.toInteger(rawPageNumber);
			if (pageNumber < 0) {
				pageNumber = 1;
			}
			let numPages = this.getPagesNumber();
			if (!numPages) {
				numPages = 1;
			}
			if (pageNumber > numPages) {
				pageNumber = numPages;
			}
			if (this.#pageNumber !== pageNumber) {
				this.#pageNumber = pageNumber;
				main_core_events.EventEmitter.emit(this, 'BX.UI.Viewer.Item.Document:updatePageNumber');
				return this;
			}
			return null;
		}
	}

	class ListingControl extends main_core_events.EventEmitter {
		container = null;
		pagesContainer = null;
		constructor(current = 1, pages = 1) {
			super();
			this.setEventNamespace('BX.UI.Viewer.SingleDocumentController.ListingControl');
			this.pages = main_core.Text.toInteger(pages);
			this.current = main_core.Text.toInteger(current);
			this.arrowClickHandler = this.handleArrowClick.bind(this);
		}
		update(rawCurrent, rawPages = null) {
			let current = main_core.Text.toInteger(rawCurrent);
			const pages = main_core.Text.toInteger(rawPages);
			if (pages >= 1) {
				this.pages = pages;
			}
			if (current < 1) {
				current = 1;
			}
			if (current > this.pages) {
				current = this.pages;
			}
			if (current !== this.current) {
				this.current = current;
				this.emit('pageUpdated', {
					page: this.current
				});
			}
			this.adjust();
		}
		adjust() {
			this.pagesContainer.innerHTML = this.renderPages();
		}
		getCurrent() {
			return this.current;
		}
		render() {
			if (!this.container) {
				this.pagesContainer = main_core.Tag.render`
				<div class="ui-viewer__single-document--listing-info">
					${this.renderPages()}
				</div>
			`;
				this.container = main_core.Tag.render`
				<div class="ui-viewer__single-document--listing">
					<div
						class="ui-viewer__single-document--listing--btn --prev"
						onclick="${this.arrowClickHandler}"
					></div>
					${this.pagesContainer}
					<div
						class="ui-viewer__single-document--listing--btn --next"
						onclick="${this.arrowClickHandler}"
					></div>
				</div>
			`;
			}
			return this.container;
		}
		renderPages() {
			return main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_LISTING_PAGES').replace('#CURRENT#', String(this.current)).replace('#ALL#', String(this.pages));
		}
		handleArrowClick(event) {
			if (main_core.Dom.hasClass(event.target, '--prev')) {
				this.update(this.current - 1);
			}
			if (main_core.Dom.hasClass(event.target, '--next')) {
				this.update(this.current + 1);
			}
		}
	}

	class ScaleControl extends main_core_events.EventEmitter {
		scale = DEFAULT_SCALE;
		container = null;
		zoomInContainer = null;
		zoomOutContainer = null;
		zoomValueNode = null;
		constructor() {
			super();
			this.scale = DEFAULT_SCALE;
			this.setEventNamespace('BX.UI.Viewer.SingleDocumentController.ScaleControl');
			this.scaleClickHandler = this.handleScaleClick.bind(this);
		}
		getScale() {
			return this.scale;
		}
		setDefaultScale() {
			this.update(DEFAULT_SCALE);
		}
		adjust() {
			if (this.scale <= SCALE_MIN) {
				main_core.Dom.hide(this.getZoomOutContainer());
			} else {
				main_core.Dom.show(this.getZoomOutContainer());
			}
			if (this.scale >= SCALE_MAX) {
				main_core.Dom.hide(this.getZoomInContainer());
			} else {
				main_core.Dom.show(this.getZoomInContainer());
			}
			this.getZoomValueNode().innerText = String(Math.round(this.scale * 100));
		}
		update(rawScale) {
			let scale = main_core.Text.toNumber(rawScale);
			if (scale < SCALE_MIN) {
				scale = SCALE_MIN;
			}
			if (scale > SCALE_MAX) {
				scale = SCALE_MAX;
			}
			if (scale !== this.scale) {
				this.scale = scale;
				this.emit('scaleUpdated');
				this.adjust();
			}
		}
		render() {
			if (!this.container) {
				this.container = main_core.Tag.render`
				<div class="ui-viewer__single-document--zoom">
					${this.getZoomOutContainer()}
					${this.getZoomValueNode()}
					${this.getZoomInContainer()}
				</div>
			`;
				this.adjust();
			}
			return this.container;
		}
		getZoomInContainer() {
			if (!this.zoomInContainer) {
				this.zoomInContainer = main_core.Tag.render`
				<div
					class="ui-viewer__single-document--zoom-control --zoom-in"
					onclick="${this.scaleClickHandler}"
				>
				<!--				${main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_IN')}-->
				</div>
			`;
			}
			return this.zoomInContainer;
		}
		getZoomOutContainer() {
			if (!this.zoomOutContainer) {
				this.zoomOutContainer = main_core.Tag.render`
				<div
					class="ui-viewer__single-document--zoom-control --zoom-out"
					onclick="${this.scaleClickHandler}"
				>
				<!--				${main_core.Loc.getMessage('JS_UI_VIEWER_SINGLE_DOCUMENT_SCALE_ZOOM_OUT')}-->
				</div>
			`;
			}
			return this.zoomOutContainer;
		}
		getZoomValueNode() {
			if (!this.zoomValueNode) {
				this.zoomValueNode = main_core.Tag.render`<span class="ui-viewer__single-document--zoom-value">100</span>`;
			}
			return this.zoomValueNode;
		}
		handleScaleClick(event) {
			let scale = this.scale;
			if (main_core.Dom.hasClass(event.target, '--zoom-in')) {
				scale = this.scale * 1.1;
			}
			if (main_core.Dom.hasClass(event.target, '--zoom-out')) {
				scale = this.scale * 0.9;
			}
			this.update(scale);
		}
	}

	class SingleDocumentController extends InlineController {
		#pageNumberSubscription = null;
		bindEvents() {
			if (!this.eventsAlreadyBinded && this.getDocumentItem()) {
				const documentItem = this.getDocumentItem();
				const handler = () => {
					this.getListingControl().update(this.getDocumentItem().getPageNumber());
				};
				main_core_events.EventEmitter.subscribe(documentItem, 'BX.UI.Viewer.Item.Document:updatePageNumber', handler);
				this.#pageNumberSubscription = {
					item: documentItem,
					handler
				};
			}
			super.bindEvents();
		}
		unbindEvents() {
			if (this.eventsAlreadyBinded && this.#pageNumberSubscription) {
				const {
					item,
					handler
				} = this.#pageNumberSubscription;
				main_core_events.EventEmitter.unsubscribe(item, 'BX.UI.Viewer.Item.Document:updatePageNumber', handler);
				this.#pageNumberSubscription = null;
			}
			super.unbindEvents();
		}
		shouldLockPageScroll() {
			return true;
		}
		getDocumentItem() {
			return this.items[0];
		}
		updateControls() {
			super.updateControls();
			this.updateListingControl();
		}
		getViewerContainer() {
			if (!this.layout.container) {
				this.layout.inner = main_core.Tag.render`
				<div class="ui-viewer__single-document--container ">${this.getItemContainer()}</div>
			`;
				if (this.stretch) {
					main_core.Dom.addClass(this.layout.inner, '--stretch');
				}
				this.layout.container = main_core.Tag.render`<div class="">${this.layout.inner}${this.getControlsContainer()}</div>`;
			}
			return this.layout.container;
		}
		getControlsContainer() {
			if (!this.layout.controlsContainer) {
				return main_core.Tag.render`
				<div class="ui-viewer__single-document--controls">
					${this.getListingControl().render()}
					${this.getScaleControl().render()}
				</div>
			`;
			}
			return this.layout.controlsContainer;
		}
		getListingControl() {
			if (!this.listingControl) {
				this.listingControl = new ListingControl();
				this.listingControl.subscribe('pageUpdated', () => {
					this.getDocumentItem()?.scrollToPage(this.listingControl.getCurrent());
				});
				this.updateListingControl();
			}
			return this.listingControl;
		}
		getScaleControl() {
			if (!this.scaleControl) {
				this.scaleControl = new ScaleControl();
				this.scaleControl.subscribe('scaleUpdated', () => {
					this.getDocumentItem()?.updateScale(this.scaleControl.getScale());
				});
			}
			return this.scaleControl;
		}
		updateListingControl() {
			const item = this.getDocumentItem();
			if (item) {
				item.loadDocument().then(() => {
					this.listingControl.update(1, item.getPagesNumber());
				}).catch(error => {
					console.error(error);
				});
			}
		}
		setScale(scale) {
			this.getDocumentItem()?.setScale(scale);
			this.getScaleControl().update(scale);
			return this;
		}
		setPdfSource(pdfSource) {
			this.getDocumentItem()?.setPdfSource(pdfSource);
			return this;
		}
		print() {
			this.getDocumentItem()?.print();
		}
	}

	initializeViewer();

	exports.Audio = Audio;
	exports.Controller = Controller;
	exports.Document = Document;
	exports.HightlightCode = HightlightCode;
	exports.Image = Image;
	exports.InlineController = InlineController;
	exports.Item = Item;
	exports.Markdown = Markdown;
	exports.PlainText = PlainText;
	exports.PrintService = PrintService;
	exports.SingleDocumentController = SingleDocumentController;
	exports.Unknown = Unknown;
	exports.Video = Video;
	exports.addType = addType;
	exports.bind = bind;
	exports.buildItemByNode = buildItemByNode;
	exports.buildItemByTypeAndNode = buildItemByTypeAndNode;
	exports.triggerEventToFindTypeClass = triggerEventToFindTypeClass;

})(this.BX.UI.Viewer = this.BX.UI.Viewer || {}, BX, window, window, window, window, BX, BX, BX.Main, BX.UI.Accessibility, BX.UI.IconSet, BX.UI.Icons.Generator, BX.Event);
//# sourceMappingURL=viewer.bundle.js.map
