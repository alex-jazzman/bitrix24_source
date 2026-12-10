/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core) {
	'use strict';

	class Form {
		static #list = [];
		static #loadedList = new Map();
		static #opened = false;
		static #loaderScript = null;
		static #pendingFormQueues = new Set();
		static getList() {
			return Form.#list;
		}
		static getById(id) {
			return Form.#list.find(form => {
				return String(form.id) === String(id);
			}) || null;
		}
		static open(formOptions) {
			if (Form.#opened) {
				return;
			}
			const formId = String(formOptions.id);
			const loadedForm = Form.#loadedList.get(formId);
			if (loadedForm) {
				loadedForm.openPanel();
				return;
			}
			const form = new Form({
				map: formOptions
			});
			Form.#loadedList.set(formId, form);
			form.openPanel();
		}
		#loadDataEvent = null;
		constructor(options) {
			this.init(options);
			Form.#list.push(this);
		}
		init(options) {
			const showTitle = options.map?.showTitle ?? options.showTitle;
			this.showTitle = main_core.Type.isBoolean(showTitle) ? showTitle : true;
			this.cached = false;
			if (options.map !== undefined) {
				this.map = options.map;
				return;
			}
			this.id = options.id;
			this.portal = options.portal;
			this.presets = options.presets || {};
			this.form = options.form || {};
			this.title = options.title || '';
			if (options.button) {
				this.button = BX(options.button);
				if (this.button) {
					main_core.Event.bind(this.button, 'click', this.openPanel.bind(this));
				}
			} else if (options.node) {
				this.node = BX(options.node);
				this.#loadInline();
			}
		}
		#loadInline() {
			if (!this.node) {
				return;
			}
			main_core.Dom.append(this.#getContainerNode(true), this.node);
			this.loadForm();
		}
		openPanel() {
			Form.#opened = true;
			BX.SidePanel.Instance.open(`ui:feedback-form-${this.id}`, {
				cacheable: false,
				contentCallback: () => {
					return Promise.resolve();
				},
				animationDuration: 200,
				events: {
					onLoad: this.checkSidePanelLoad.bind(this),
					onBeforeCloseComplete: this.checkSidePanelClosed.bind(this)
				},
				width: 600
			});
		}
		checkSidePanelClosed() {
			Form.#opened = false;
		}
		checkSidePanelLoad(event) {
			if (this.map && this.cached === false) {
				const isLoading = this.#loadDataEvent !== null;
				this.#loadDataEvent = event;
				if (isLoading) {
					return;
				}
				main_core.ajax.runAction('ui.feedback.loadData', {
					json: {
						title: this.map.title || null,
						id: this.map.id || null,
						presets: this.map.presets || null,
						preserveBusiness: this.map.preserveBusiness === true,
						portalUri: this.map.portalUri || null,
						forms: this.map.forms || null,
						defaultForm: this.map.defaultForm || null
					}
				}).then(response => {
					const loadEvent = this.#loadDataEvent;
					this.#loadDataEvent = null;
					const params = response.data.params;
					if (!params) {
						console.error(response);
						return;
					}
					this.id = params.id;
					this.title = params.title;
					this.form = params.form;
					this.presets = params.presets;
					this.portal = params.portal;
					this.cached = true;
					this.onSidePanelLoad(loadEvent);
				}).catch(response => {
					this.#loadDataEvent = null;
					console.error(response);
				});
				return;
			}
			this.onSidePanelLoad(event);
		}
		onSidePanelLoad(event) {
			const slider = event.getSlider();
			if (!slider || slider.isDestroyed?.()) {
				return;
			}
			this.#appendFormToSlider(slider);
			setTimeout(() => {
				slider.showLoader();
			}, 0);
			this.loadForm(this.checkLoader.bind(this, slider));
		}
		#appendFormToSlider(slider) {
			if (!slider) {
				return;
			}
			main_core.Dom.append(this.#getContainerNode(), slider.layout.content);
		}
		#getContainerNode(inline = false) {
			this.formNode = main_core.Dom.create('div');
			const titleNode = main_core.Dom.create('div', {
				style: {
					marginBottom: '25px',
					font: '26px/26px var(--ui-font-family-primary, var(--ui-font-family-helvetica))',
					color: 'var(--ui-color-text-primary)'
				},
				text: this.title ?? undefined
			});
			const style = inline ? undefined : {
				padding: '20px',
				overflowY: 'auto'
			};
			return main_core.Dom.create('div', {
				style,
				children: this.showTitle ? [titleNode, this.formNode] : [this.formNode]
			});
		}
		checkLoader(slider) {
			setTimeout(() => {
				slider.closeLoader();
			}, 100);
		}
		loadForm(callback = null) {
			const form = this.form;
			if (!form || !form.id || !form.lang || !form.sec || !this.portal) {
				callback?.();
				return;
			}
			if (form.presets) {
				this.#appendPresets(form.presets);
			}
			const objectId = `b24form${this.id}`;
			this.#appendFormScript(`${this.portal}/bitrix/js/crm/form_loader.js`, objectId);
			main_core.Event.bind(top, 'b24:form:init', this.#handleB24FormInit);
			this.#getFormLoaders()[objectId]({
				id: form.id,
				lang: form.lang,
				sec: form.sec,
				type: 'inline',
				node: this.formNode,
				presets: this.presets,
				handlers: {
					load: callback || (() => {})
				}
			});
		}
		#appendPresets(presets) {
			this.presets ??= {};
			Object.assign(this.presets, presets);
		}
		#getFormLoaders() {
			return top;
		}
		#appendFormScript(u, b) {
			const topWindow = top;
			const loaders = this.#getFormLoaders();
			loaders[b] = loaders[b] || function () {
				arguments[0].ref = u;
				(loaders[b].forms = loaders[b].forms || []).push(arguments[0]);
			};
			if (loaders[b].forms) {
				return;
			}
			Form.#pendingFormQueues.add(b);
			if (Form.#loaderScript) {
				Form.#loaderScript.then(isLoaded => {
					if (!isLoaded) {
						return;
					}
					topWindow.Bitrix24FormObject = b;
					topWindow.Bitrix24FormLoader?.init();
				}).catch(error => {
					console.error(error);
				});
				return;
			}
			topWindow.Bitrix24FormObject = b;
			const scriptElement = topWindow.document.createElement('script');
			const r = Date.now();
			scriptElement.async = true;
			scriptElement.src = `${u}?${r}`;
			Form.#loaderScript = new Promise(resolve => {
				main_core.Event.bind(scriptElement, 'load', () => {
					Form.#pendingFormQueues.clear();
					resolve(true);
				});
				main_core.Event.bind(scriptElement, 'error', () => {
					Form.#pendingFormQueues.forEach(objectId => {
						Reflect.deleteProperty(loaders, objectId);
					});
					Form.#pendingFormQueues.clear();
					Form.#loaderScript = null;
					resolve(false);
				});
			});
			const h = topWindow.document.getElementsByTagName('script')[0];
			main_core.Dom.insertBefore(scriptElement, h);
		}
		#handleB24FormInit(event) {
			const eventForm = event.detail?.object;
			const isOwnForm = Form.#list.some(form => {
				return Boolean(form.formNode && eventForm?.node && form.formNode.contains(eventForm.node));
			});
			if (!isOwnForm || !eventForm?.design) {
				return;
			}
			eventForm.design.setFont('var(--ui-font-family-primary),var(--ui-font-family-helvetica)');
		}
	}

	exports.Form = Form;

})(this.BX.UI.Feedback = this.BX.UI.Feedback || {}, BX);
//# sourceMappingURL=form.bundle.js.map
