/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	var _PageObject;

	/**
	 * @memberOf BX.Landing
	 */
	var PageObject = /*#__PURE__*/function () {
		function PageObject() {
			babelHelpers.classCallCheck(this, PageObject);
			babelHelpers.defineProperty(this, "store", {});
		}
		return babelHelpers.createClass(PageObject, [{
			key: "top",
			value:
			/**
			 * @deprecated
			 * @see PageObject.getTopPanel()
			 * @return {Promise}
			 */
			function top() {
				var _this = this;
				return new Promise(function (resolve, reject) {
					if (!_this.store.topPanel) {
						_this.store.topPanel = PageObject.getTopPanel();
					}
					if (_this.store.topPanel) {
						resolve(_this.store.topPanel);
						return;
					}
					reject(new Error('Top panel unavailable'));
					console.warn('Top panel unavailable');
				});
			}

			/**
			 * @deprecated
			 * @see BX.Landing.UI.Panel.StylePanel.getInstance()
			 * @return {Promise}
			 */
		}, {
			key: "design",
			value: function design() {
				return Promise.resolve(BX.Landing.UI.Panel.StylePanel.getInstance());
			}

			/**
			 * @deprecated
			 * @see BX.Landing.UI.Panel.ContentEdit.getInstance()
			 * @return {Promise}
			 */
		}, {
			key: "content",
			value: function content() {
				return Promise.resolve(BX.Landing.UI.Panel.ContentEdit.getInstance());
			}

			/**
			 * @deprecated
			 * @see BX.Landing.UI.Panel.EditorPanel.getInstance()
			 * @return {Promise}
			 */
		}, {
			key: "inlineEditor",
			value: function inlineEditor() {
				return Promise.resolve(BX.Landing.UI.Panel.EditorPanel.getInstance());
			}

			/**
			 * @deprecated
			 * @see PageObject.getEditorWindow()
			 * @return {Promise}
			 */
		}, {
			key: "view",
			value: function view() {
				var _this2 = this;
				return new Promise(function (resolve, reject) {
					if (!_this2.store.view) {
						var rootWindow = PageObject.getRootWindow();
						_this2.store.view = rootWindow.document.querySelector('.landing-ui-view');
					}
					if (_this2.store.view) {
						resolve(_this2.store.view);
						return;
					}
					reject(new Error('View iframe unavailable'));
					console.warn('View iframe unavailable');
				});
			}

			/**
			 * @deprecated
			 * @see BX.Landing.Block.storage
			 * @return {Promise}
			 */
		}, {
			key: "blocks",
			value: function blocks() {
				return Promise.resolve(PageObject.getRootWindow().BX.Landing.Block.storage);
			}
		}], [{
			key: "getInstance",
			value: function getInstance() {
				if (main_core.Type.isNil(PageObject.instance)) {
					PageObject.instance = new PageObject();
				}
				return PageObject.instance;
			}
		}, {
			key: "getRootWindow",
			value: function getRootWindow() {
				return this.cache.remember('rootWindow', function () {
					var _findRootWindow$call;
					return (_findRootWindow$call = _findRootWindow.call(PageObject)) !== null && _findRootWindow$call !== void 0 ? _findRootWindow$call : window.top;
				});
			}

			/**
			 * The root and the editor windows as they are now. Unlike getRootWindow() and getEditorWindow(),
			 * the answer is not cached and has no default: without a window carrying the editor iframe both
			 * are null, so a caller that runs before the editor is on the page does not get `top` for good.
			 */
		}, {
			key: "findEditorWindows",
			value: function findEditorWindows() {
				var rootWindow = _findRootWindow.call(PageObject);
				if (rootWindow === null) {
					return {
						rootWindow: null,
						editorWindow: null
					};
				}
				return {
					rootWindow: rootWindow,
					editorWindow: _getEditorFrameWindow.call(PageObject, rootWindow)
				};
			}
		}, {
			key: "getEditorWindow",
			value: function getEditorWindow() {
				var _this3 = this;
				return this.cache.remember('editorWindow', function () {
					return _getEditorFrameWindow.call(PageObject, _this3.getRootWindow());
				});
			}
		}, {
			key: "getTopPanel",
			value: function getTopPanel() {
				var _this4 = this;
				return this.cache.remember('topPanel', function () {
					return _this4.getRootWindow().document.querySelector('.landing-ui-panel-top');
				});
			}
		}, {
			key: "getEditPanelContent",
			value: function getEditPanelContent() {
				var _this5 = this;
				return this.cache.remember('editPanel', function () {
					return _this5.getRootWindow().document.querySelector('.landing-ui-panel-content.landing-ui-panel-content-edit .landing-ui-panel-content-body-content');
				});
			}
		}, {
			key: "getStylePanelContent",
			value: function getStylePanelContent() {
				var _this6 = this;
				return this.cache.remember('stylePanel', function () {
					return _this6.getRootWindow().document.querySelector('.landing-ui-panel-content.landing-ui-panel-style .landing-ui-panel-content-body-content');
				});
			}
		}, {
			key: "getBlocks",
			value: function getBlocks() {
				return this.getRootWindow().BX.Landing.Block.storage;
			}
		}]);
	}();
	_PageObject = PageObject;
	function _findRootWindow() {
		var topWindow = window.top;
		var directFrames = _getSameOriginFrames.call(_PageObject, topWindow);
		var directRoot = directFrames.find(function (frame) {
			return _hasEditorFrame.call(_PageObject, frame);
		});
		if (directRoot) {
			return directRoot;
		}
		if (_hasEditorFrame.call(_PageObject, topWindow)) {
			return topWindow;
		}

		// The editor may live deeper, e.g. the group page opened by a direct link
		var frames = directFrames;
		while (frames.length > 0) {
			frames = frames.flatMap(function (frame) {
				return _getSameOriginFrames.call(_PageObject, frame);
			});
			var nestedRoot = frames.find(function (frame) {
				return _hasEditorFrame.call(_PageObject, frame);
			});
			if (nestedRoot) {
				return nestedRoot;
			}
		}
		return null;
	}
	function _getEditorFrameWindow(rootWindow) {
		var editorFrame = rootWindow.document.querySelector('.landing-ui-view');
		if (editorFrame && editorFrame.contentWindow) {
			return editorFrame.contentWindow;
		}
		return null;
	}
	/**
	 * Child frames of the window, from the last to the first; cross-origin ones are skipped with their subtree.
	 */
	function _getSameOriginFrames(parentWindow) {
		var result = [];
		var frames = parentWindow.frames;
		for (var i = frames.length - 1; i >= 0; i--) {
			try {
				if (frames[i].document) {
					result.push(frames[i]);
				}
			} catch (_unused) {
				// cross-origin frame
			}
		}
		return result;
	}
	function _hasEditorFrame(win) {
		try {
			return Boolean(win.document.body && win.document.body.querySelector('.landing-ui-view'));
		} catch (_unused2) {
			return false;
		}
	}
	babelHelpers.defineProperty(PageObject, "cache", new main_core.Cache.MemoryCache());
	babelHelpers.defineProperty(PageObject, "instance", null);

	exports.PageObject = PageObject;

})(this.BX.Landing = this.BX.Landing || {}, BX);
//# sourceMappingURL=pageobject.bundle.js.map
