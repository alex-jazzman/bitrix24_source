/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events, sidepanel, ui_buttons, ui_fonts_opensans, ui_sidepanel_menu) {
	'use strict';

	function withAirDesign(ButtonType, style = null) {
		return class extends ButtonType {
			getDefaultOptions() {
				return {
					...super.getDefaultOptions(),
					useAirDesign: true,
					...(style ? {
						style
					} : {})
				};
			}
		};
	}
	let airPresets = null;
	function getAirPresets() {
		airPresets ??= {
			Button: withAirDesign(ui_buttons.Button),
			AddButton: withAirDesign(ui_buttons.AddButton),
			ApplyButton: withAirDesign(ui_buttons.ApplyButton),
			CreateButton: withAirDesign(ui_buttons.CreateButton),
			SaveButton: withAirDesign(ui_buttons.SaveButton),
			SendButton: withAirDesign(ui_buttons.SendButton),
			SettingsButton: withAirDesign(ui_buttons.SettingsButton),
			CancelButton: withAirDesign(ui_buttons.CancelButton, ui_buttons.AirButtonStyle.OUTLINE),
			CloseButton: withAirDesign(ui_buttons.CloseButton, ui_buttons.AirButtonStyle.OUTLINE)
		};
		return airPresets;
	}
	const COLOR_STYLES = {
		[ui_buttons.ButtonColor.PRIMARY]: ui_buttons.AirButtonStyle.FILLED,
		[ui_buttons.ButtonColor.PRIMARY_DARK]: ui_buttons.AirButtonStyle.FILLED,
		[ui_buttons.ButtonColor.CURTAIN_PRIMARY]: ui_buttons.AirButtonStyle.FILLED,
		[ui_buttons.ButtonColor.SUCCESS]: ui_buttons.AirButtonStyle.FILLED,
		[ui_buttons.ButtonColor.SUCCESS_DARK]: ui_buttons.AirButtonStyle.FILLED,
		[ui_buttons.ButtonColor.DANGER]: ui_buttons.AirButtonStyle.FILLED_ALERT,
		[ui_buttons.ButtonColor.DANGER_DARK]: ui_buttons.AirButtonStyle.FILLED_ALERT,
		[ui_buttons.ButtonColor.DANGER_LIGHT]: ui_buttons.AirButtonStyle.TINTED_ALERT,
		[ui_buttons.ButtonColor.WARNING_LIGHT]: ui_buttons.AirButtonStyle.TINTED_ALERT,
		[ui_buttons.ButtonColor.SUCCESS_LIGHT]: ui_buttons.AirButtonStyle.TINTED,
		[ui_buttons.ButtonColor.SECONDARY]: ui_buttons.AirButtonStyle.TINTED,
		[ui_buttons.ButtonColor.SECONDARY_LIGHT]: ui_buttons.AirButtonStyle.TINTED,
		[ui_buttons.ButtonColor.LINK]: ui_buttons.AirButtonStyle.PLAIN,
		[ui_buttons.ButtonColor.LIGHT]: ui_buttons.AirButtonStyle.OUTLINE,
		[ui_buttons.ButtonColor.LIGHT_BORDER]: ui_buttons.AirButtonStyle.OUTLINE,
		[ui_buttons.ButtonColor.BASE_LIGHT]: ui_buttons.AirButtonStyle.OUTLINE,
		[ui_buttons.ButtonColor.PRIMARY_BORDER]: ui_buttons.AirButtonStyle.OUTLINE,
		[ui_buttons.ButtonColor.AI]: ui_buttons.AirButtonStyle.FILLED_COPILOT
	};
	function getAirStyle(button) {
		if (button instanceof ui_buttons.CancelButton || button instanceof ui_buttons.CloseButton) {
			return ui_buttons.AirButtonStyle.OUTLINE;
		}
		return COLOR_STYLES[button.getColor() ?? ''] ?? ui_buttons.AirButtonStyle.FILLED;
	}
	const airDesignApplied = new WeakSet();
	function applyAirDesign(button) {
		if (!(button instanceof ui_buttons.Button) || airDesignApplied.has(button)) {
			return;
		}
		airDesignApplied.add(button);
		const options = button.options;
		if (!button.hasAirDesign()) {
			if (options.useAirDesign === false || button instanceof ui_buttons.SplitButton) {
				return;
			}
			button.setAirDesign(true);
			button.setNoCaps(true);
		}
		const style = button.getStyle();
		if (!style || style === (options.style || ui_buttons.AirButtonStyle.FILLED)) {
			button.setStyle(options.style ?? getAirStyle(button));
		}
	}

	const UI = BX.UI;
	const SidePanel = BX.SidePanel;
	function getRootRuntime() {
		return main_core.Page.getRootWindow().BX.Runtime;
	}
	function prepareOptions(sourceOptions = {}) {
		const options = {
			...sourceOptions,
			extensions: [...(sourceOptions.extensions || []), 'ui.sidepanel.layout', 'ui.buttons'],
			design: {
				margin: true,
				section: true,
				...sourceOptions.design
			}
		};
		if (options.toolbar) {
			options.extensions.push('ui.buttons.icons');
		}
		if (options.design.section) {
			options.extensions.push('ui.sidepanel-content');
		}
		if (options.menu) {
			options.extensions.push('ui.sidepanel.menu');
		}
		if (options.hint) {
			options.extensions.push('ui.hint');
		}
		return options;
	}
	class Layout {
		static createContent(options = {}) {
			const preparedOptions = prepareOptions(options);
			return getRootRuntime().loadExtension(preparedOptions.extensions).then(() => new Layout(preparedOptions).render());
		}
		static createLayout(options = {}) {
			const preparedOptions = prepareOptions(options);
			return getRootRuntime().loadExtension(preparedOptions.extensions).then(() => new Layout(preparedOptions));
		}
		#container;
		#containerFooter;
		#footerAnchor = null;
		#footerVisible = true;
		#rendered = false;
		#resizeHandler = null;
		#resizeSlider = null;
		#footerHidden = false;
		#options;
		#menu;
		constructor(options = {}) {
			this.#setOptions(prepareOptions(options));
		}
		#setOptions(options) {
			this.#options = options;
			this.#menu = undefined;
			const menuOptions = options.menu;
			if (menuOptions) {
				const menu = new ui_sidepanel_menu.Menu(menuOptions);
				this.#menu = menu;
				if (main_core.Type.isUndefined(menuOptions.contentAttribute)) {
					menuOptions.contentAttribute = 'data-menu-item-id';
				}
				if (menuOptions.contentAttribute) {
					menu.subscribe('click', event => {
						this.#onMenuItemClick((event.getData() || {}).item);
					});
				}
			}
		}
		getContainer() {
			const container = this.#container ?? main_core.Tag.render`<div class="ui-sidepanel-layout"></div>`;
			this.#container = container;
			return container;
		}
		getMenu() {
			return this.#menu;
		}
		getFooterContainer() {
			const containerFooter = this.#containerFooter ?? main_core.Tag.render`<div class="ui-sidepanel-layout-footer"></div>`;
			this.#containerFooter = containerFooter;
			return containerFooter;
		}
		isFooterVisible() {
			return this.#footerVisible;
		}
		setFooterVisible(visible) {
			this.#footerVisible = visible;
			this.#applyFooterVisibility(true);
		}
		setButtons(buttons) {
			const previousButtons = this.#options.buttons;
			this.#options.buttons = buttons;
			if (!this.#rendered) {
				return;
			}
			let buttonList = null;
			try {
				buttonList = this.#createButtonList();
			} catch (error) {
				this.#options.buttons = previousButtons;
				throw error;
			}
			if (this.#footerAnchor) {
				main_core.Dom.remove(this.#footerAnchor);
			}
			main_core.Dom.remove(this.getFooterContainer());
			this.#renderFooter(this.getContainer(), buttonList);
			this.#adjustFooter();
			if (BX.UI.Hint) {
				BX.UI.Hint.init(this.getFooterContainer());
			}
		}
		render(content = '', promised = false) {
			let currentContent = content;
			if (this.#options.content && !promised) {
				const hasFallback = main_core.Type.isFunction(this.#options.fallback);
				let result = '';
				try {
					result = this.#options.content();
				} catch (error) {
					if (!hasFallback) {
						throw error;
					}
					return this.#renderFallback(error);
				}
				if (main_core.Type.isFunction(result?.then)) {
					const promise = result;
					const onFulfilled = value => this.render(value, true);
					if (!hasFallback) {
						return this.#isKnownPromise(promise) ? promise.then(onFulfilled) : Promise.resolve(promise).then(onFulfilled);
					}
					return Promise.resolve(promise).then(onFulfilled, error => this.#renderFallback(error));
				}
				currentContent = result;
			}
			const toolbarList = this.#createToolbarList();
			const buttonList = this.#createButtonList();
			const container = this.getContainer();
			container.innerHTML = '';
			this.#renderHeader(container, toolbarList);
			this.#renderContent(container, currentContent);
			this.#renderFooter(container, buttonList);
			this.#rendered = true;
			setTimeout(() => {
				this.afterRender();
			});
			return container;
		}
		#isKnownPromise(promise) {
			return promise instanceof Promise || String(promise) === '[object BX.Promise]';
		}
		#renderFallback(error) {
			let fallbackOptions = null;
			try {
				fallbackOptions = this.#options.fallback?.(error);
			} catch (fallbackError) {
				return Promise.reject(fallbackError);
			}
			if (!main_core.Type.isPlainObject(fallbackOptions)) {
				return Promise.reject(error);
			}
			const options = prepareOptions(fallbackOptions);
			return getRootRuntime().loadExtension(options.extensions).then(() => {
				this.#setOptions(options);
				this.#footerVisible = true;
				return this.render();
			});
		}
		#createToolbarList() {
			if (!main_core.Type.isFunction(this.#options.toolbar)) {
				return null;
			}
			const toolbarList = this.#options.toolbar({
				...UI
			});
			if (!main_core.Type.isArray(toolbarList)) {
				return null;
			}
			this.#assertButtons(toolbarList);
			return toolbarList;
		}
		#renderHeader(container, toolbarList) {
			const headerOption = this.#options.design.header;
			if (headerOption === false || headerOption !== true && !this.#options.title) {
				return;
			}
			const header = main_core.Tag.render`<div class="ui-sidepanel-layout-header"></div>`;
			if (this.#options.title) {
				main_core.Dom.append(this.#renderTitle(this.#options.title), header);
			} else if (this.#options.hint) {
				main_core.Dom.append(this.#renderHint(this.#options.hint), header);
			}
			if (toolbarList) {
				const toolbar = main_core.Tag.render`<div class="ui-sidepanel-layout-toolbar"></div>`;
				this.#appendButtons(toolbarList, toolbar);
				main_core.Dom.append(toolbar, header);
			}
			main_core.Dom.append(header, container);
		}
		#renderTitle(text) {
			const title = main_core.Tag.safe`${text}`;
			const hint = this.#options.hint ? this.#renderHint(this.#options.hint) : '';
			return main_core.Tag.render`
			<div class="ui-sidepanel-layout-title">
				<span>${title}</span>
				${hint}
			</div>
		`;
		}
		#renderHint(text) {
			return main_core.Tag.render`
			<span class="ui-hint" data-hint="${text}">
				<span class="ui-hint-icon"/>
			</span>
		`;
		}
		#renderContent(container, content) {
			const design = this.#options.design;
			const classes = ['ui-sidepanel-layout-content'];
			const styles = [];
			if (design.margin) {
				if (design.margin === true) {
					classes.push('ui-sidepanel-layout-content-margin');
				} else {
					styles.push(`margin: ${design.margin}`);
				}
			}
			let contentElement = main_core.Tag.render`<div class="${classes.join(' ')}" style="${styles.join('; ')}"></div>`;
			main_core.Dom.append(contentElement, container);
			if (this.#menu) {
				this.#menu.renderTo(contentElement);
			}
			main_core.Dom.append(main_core.Tag.render`<div class="ui-sidepanel-layout-content-inner"></div>`, contentElement);
			contentElement = contentElement.lastElementChild;
			if (design.section) {
				main_core.Dom.append(main_core.Tag.render`<div class="ui-slider-section ui-sidepanel-layout-content-fill-height"></div>`, contentElement);
				contentElement = contentElement.firstElementChild;
			}
			if (main_core.Type.isString(content)) {
				contentElement.innerHTML = content;
			} else if (content instanceof Element) {
				main_core.Dom.append(content, contentElement);
			}
			if (this.#menu) {
				this.#onMenuItemClick(this.#menu.getActiveItem(), contentElement);
			}
		}
		#renderFooter(container, buttonList) {
			const footer = this.getFooterContainer();
			main_core.Dom.clean(footer);
			if (!buttonList || buttonList.length === 0) {
				return;
			}
			const anchor = this.#footerAnchor ?? main_core.Tag.render`<div class="ui-sidepanel-layout-footer-anchor"></div>`;
			this.#footerAnchor = anchor;
			main_core.Dom.append(anchor, container);
			const classes = ['ui-sidepanel-layout-buttons'];
			if (this.#options.design.alignButtonsLeft) {
				classes.push('ui-sidepanel-layout-buttons-align-left');
			}
			if (this.#options.design.airButtons !== false) {
				buttonList.forEach(button => {
					if (button instanceof ui_buttons.BaseButton) {
						applyAirDesign(button);
					}
				});
			}
			const buttons = main_core.Tag.render`<div class="${classes.join(' ')}"></div>`;
			main_core.Dom.append(buttons, footer);
			this.#appendButtons(buttonList, buttons);
			main_core.Dom.append(footer, container);
			this.#applyFooterVisibility();
		}
		#createButtonList() {
			const isButtonsUndefined = main_core.Type.isUndefined(this.#options.buttons);
			if (!main_core.Type.isFunction(this.#options.buttons) && !isButtonsUndefined) {
				return null;
			}
			const presets = this.#options.design.airButtons === false ? {} : getAirPresets();
			const Cancel = presets.CancelButton ?? ui_buttons.CancelButton;
			const Close = presets.CloseButton ?? ui_buttons.CloseButton;
			const defaults = {
				...UI,
				...presets
			};
			let cancelButton = null;
			let closeButton = null;
			Object.defineProperties(defaults, {
				cancelButton: {
					enumerable: true,
					configurable: true,
					get: () => {
						cancelButton ??= new Cancel({
							onclick: () => SidePanel.Instance.close()
						});
						return cancelButton;
					},
					set: button => {
						cancelButton = button;
					}
				},
				closeButton: {
					enumerable: true,
					configurable: true,
					get: () => {
						closeButton ??= new Close({
							onclick: () => SidePanel.Instance.close()
						});
						return closeButton;
					},
					set: button => {
						closeButton = button;
					}
				}
			});
			const buttonList = this.#options.buttons ? this.#options.buttons(defaults) : [defaults.closeButton];
			if (!main_core.Type.isArray(buttonList)) {
				return null;
			}
			this.#assertButtons(buttonList);
			return buttonList;
		}
		#applyFooterVisibility(force = false) {
			const footer = this.getFooterContainer();
			const anchor = this.#footerAnchor;
			if (!this.#footerVisible) {
				this.#footerHidden = true;
				main_core.Dom.style(footer, 'display', 'none');
				if (anchor) {
					main_core.Dom.style(anchor, 'display', 'none');
				}
				return;
			}
			if (this.#footerHidden || force) {
				this.#footerHidden = false;
				main_core.Dom.style(footer, 'display', null);
				if (anchor) {
					main_core.Dom.style(anchor, 'display', null);
				}
			}
		}
		#assertButtons(buttonList) {
			buttonList.forEach(button => {
				if (!(button instanceof ui_buttons.BaseButton) && !main_core.Type.isDomNode(button)) {
					throw new main_core.BaseError(`Wrong button type ${button}`);
				}
			});
		}
		#appendButtons(buttonList, target) {
			buttonList.forEach(button => {
				if (button instanceof ui_buttons.BaseButton) {
					button.renderTo(target);
				} else {
					main_core.Dom.append(button, target);
				}
			});
		}
		afterRender() {
			this.#adjustFooter();
			this.#bindResize();
			if (BX.UI.Hint) {
				BX.UI.Hint.init(this.getContainer());
			}
		}
		#bindResize() {
			const resizeHandler = this.#resizeHandler ?? main_core.Runtime.throttle(this.#adjustFooter, 300, this);
			if (!this.#resizeHandler) {
				this.#resizeHandler = resizeHandler;
				main_core.Event.bind(window, 'resize', resizeHandler);
			}
			const slider = this.#resizeSlider ? null : this.#findSlider();
			if (slider) {
				this.#resizeSlider = slider;
				main_core_events.EventEmitter.subscribeOnce(slider, 'SidePanel.Slider:onDestroy', () => {
					main_core.Event.unbind(window, 'resize', resizeHandler);
					this.#resizeHandler = null;
					this.#resizeSlider = null;
				});
			}
		}
		#findSlider() {
			const container = this.getContainer();
			const openSliders = SidePanel.Instance.getOpenSliders();
			const slider = openSliders.find(openSlider => openSlider.getOverlay()?.contains(container));
			return slider ?? (window === main_core.Page.getRootWindow() ? null : SidePanel.Instance.getSliderByWindow(window));
		}
		#getScrollWidth() {
			const style = ['overflow-y: scroll', 'width: 50px', 'height: 50px', 'opacity: 0', 'pointer-events: none', 'position: absolute'].join('; ');
			const div = main_core.Tag.render`<div style="${style}"></div>`;
			main_core.Dom.append(div, document.body);
			const scrollWidth = div.offsetWidth - div.clientWidth;
			main_core.Dom.remove(div);
			return scrollWidth;
		}
		#adjustFooter() {
			const parentSet = this.getContainer().parentNode;
			if (parentSet !== null && parentSet.scrollWidth > parentSet.offsetWidth) {
				main_core.Dom.style(this.getFooterContainer(), 'bottom', `${this.#getScrollWidth()}px`);
			} else {
				main_core.Dom.style(this.getFooterContainer(), 'bottom', 0);
			}
		}
		#onMenuItemClick(item, container = null) {
			if (!item) {
				return;
			}
			const id = item.getId();
			const attr = this.#options.menu?.contentAttribute;
			if (!attr) {
				return;
			}
			const root = container || this.#container;
			for (const node of root.querySelectorAll(`[${attr}]`)) {
				node.hidden = node.getAttribute(attr) !== id;
			}
		}
	}

	exports.Layout = Layout;

})(this.BX.UI.SidePanel = this.BX.UI.SidePanel || {}, BX, BX.Event, BX, BX.UI, BX, BX.UI.SidePanel);
//# sourceMappingURL=sidepanel.layout.bundle.js.map
