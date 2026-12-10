/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
this.BX.UI.Sidepanel = this.BX.UI.Sidepanel || {};
(function (exports, main_core, main_sidepanel, ui_sidepanel_layout) {
	'use strict';

	const StubType = {
		notAvailable: 'notAvailable',
		noAccess: 'noAccess',
		noConnection: 'noConnection'
	};
	const StubLinkType = {
		helpdesk: 'helpdesk',
		href: 'href'
	};
	const NOT_AVAILABLE_IMAGE = '/bitrix/components/bitrix/ui.sidepanel.content/templates/.default/images/' + 'stub-not-available.svg';
	const SLIDER_ID_PREFIX = 'ui:sidepanel-content-stub:';
	const UNSAFE_HREF_PROTOCOLS = new Set(['javascript:', 'data:', 'vbscript:']);
	const hashString = value => {
		let hash = 5381;
		for (let i = 0; i < value.length; i++) {
			hash = Math.imul(hash, 33) + (value.codePointAt(i) ?? 0);
		}
		return (hash >>> 0).toString(36);
	};
	class StubNotAvailable {
		#options;
		constructor(options) {
			let title = options?.title || null;
			let desc = options?.desc || null;
			if (options?.type === StubType.noAccess) {
				if (!title) {
					title = main_core.Loc.getMessage('UI_SIDEPANEL_CONTENT_NO_ACCESS_TITLE') ?? null;
				}
				if (!desc) {
					desc = main_core.Loc.getMessage('UI_SIDEPANEL_CONTENT_NO_ACCESS_DESC') ?? null;
				}
			}
			this.#options = {
				title: main_core.Text.encode(title || (main_core.Loc.getMessage('UI_SIDEPANEL_CONTENT_TITLE') ?? '')),
				desc: main_core.Text.encode(desc || (main_core.Loc.getMessage('UI_SIDEPANEL_CONTENT_DESC') ?? '')),
				type: options?.type || StubType.notAvailable,
				link: options?.link || null
			};
		}
		openSlider() {
			if (!Object.hasOwn(this.#getRenderers(), this.#options.type)) {
				console.warn(`ui.sidepanel-content: unknown stub type "${this.#options.type}", the slider is not opened`);
				return;
			}
			main_sidepanel.SidePanel.Instance.open(this.#getSliderId(), {
				width: 590,
				cacheable: false,
				contentCallback: () => {
					const section = this.#options.type !== StubType.noAccess;
					const layoutOptions = {
						extensions: ['ui.sidepanel-content'],
						design: {
							margin: true,
							section,
							alignButtonsLeft: false
						},
						content: () => this.render()
					};
					return ui_sidepanel_layout.Layout.createContent(layoutOptions);
				}
			});
		}
		#getSliderId() {
			const {
				title,
				desc,
				type,
				link
			} = this.#options;
			const identity = [title, desc, type, link?.text ?? null, link?.value ?? null, link?.type ?? null];
			return `${SLIDER_ID_PREFIX}${hashString(JSON.stringify(identity))}`;
		}
		render() {
			const renderers = this.#getRenderers();
			if (!Object.hasOwn(renderers, this.#options.type)) {
				throw new Error('wrong stub type');
			}
			return renderers[this.#options.type]();
		}
		#getRenderers() {
			return {
				[StubType.noAccess]: () => this.#renderNoAccess(),
				[StubType.notAvailable]: () => this.#renderNotAvailable(),
				[StubType.noConnection]: () => this.#renderNoConection()
			};
		}
		#renderNoAccess() {
			return main_core.Tag.render`
			<div class="ui-slider-no-access">
				<div class="ui-slider-no-access-inner">
					<div class="ui-slider-no-access-title">${this.#options.title}</div>
					<div class="ui-slider-no-access-subtitle">${this.#options.desc}</div>
					<div class="ui-slider-no-access-img">
						<div class="ui-slider-no-access-img-inner"></div>
					</div>
					${this.#renderLinkElement()}
				</div>
			</div>
		`;
		}
		#renderNotAvailable() {
			return main_core.Tag.render`
			<div class="ui-sidepanel-content-404-container">
				<div class="ui-sidepanel-content-404-image">
					<img alt="" src="${NOT_AVAILABLE_IMAGE}">
				</div>
				<div class="ui-sidepanel-content-404-title">${this.#options.title}</div>
				<div class="ui-sidepanel-content-404-description">
					<p>${this.#options.desc}</p>
				</div>
			</div>
		`;
		}
		#renderNoConection() {
			return main_core.Tag.render`
			<div class="ui-slider-no-connection">
				<div class="ui-slider-no-connection-inner">
					<div class="ui-slider-no-connection-title">${this.#options.title}</div>
					<div class="ui-slider-no-connection-subtitle">${this.#options.desc}</div>
					<div class="ui-sidepanel-content-no-connection-image"></div>
					${this.#renderLinkElement()}
				</div>
			</div>
		`;
		}
		renderTo(container) {
			main_core.Dom.append(this.render(), container);
		}
		#renderLinkElement() {
			const link = this.#options.link;
			if (!link) {
				return null;
			}
			if (link.type === StubLinkType.href && !this.#isSafeHref(link.value)) {
				console.warn('ui.sidepanel-content: the link is skipped, its address scheme is not allowed');
				return null;
			}
			const linkElement = main_core.Tag.render`
			<a href="javascript:void(0);" class="ui-sidepanel-content-link-href">${main_core.Text.encode(link.text)}</a>
		`;
			if (link.type === StubLinkType.helpdesk) {
				main_core.Event.bind(linkElement, 'click', event => {
					event.preventDefault();
					const rootWindow = main_core.Page.getRootWindow();
					const helper = rootWindow.BX?.Helper;
					if (!helper) {
						console.warn('ui.sidepanel-content: BX.Helper is not available in the root window');
						return;
					}
					helper.show(`redirect=detail&code=${encodeURIComponent(link.value)}`);
				});
			}
			if (link.type === StubLinkType.href) {
				main_core.Dom.attr(linkElement, 'href', link.value);
			}
			return linkElement;
		}
		#isSafeHref(value) {
			try {
				return !UNSAFE_HREF_PROTOCOLS.has(new URL(value, document.baseURI).protocol);
			} catch {
				return true;
			}
		}
	}

	exports.StubLinkType = StubLinkType;
	exports.StubNotAvailable = StubNotAvailable;
	exports.StubType = StubType;

})(this.BX.UI.Sidepanel.Content = this.BX.UI.Sidepanel.Content || {}, BX, BX.SidePanel, BX.UI.SidePanel);
//# sourceMappingURL=ui.sidepanel-content.js.map
