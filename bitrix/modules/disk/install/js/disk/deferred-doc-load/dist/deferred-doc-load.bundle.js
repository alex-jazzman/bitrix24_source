/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_loader, ui_system_typography) {
	'use strict';

	class DeferredDocLoad {
		static LOAD_DELAY = 1000;
		static loaded = false;
		static timeoutId = null;
		static immediateLoadLinkId = 'immediate-open-link';
		static visibilityHandler = null;
		static render(selector) {
			this.reset();
			if (document.visibilityState === 'visible') {
				this.loaded = true;
				this.loadDocument();
				return;
			}
			this.showStub(selector);
			this.visibilityHandler = () => this.maybeLoadDocument();
			main_core.Event.bind(document, 'visibilitychange', this.visibilityHandler);
		}
		static maybeLoadDocument() {
			if (this.loaded) {
				return;
			}
			if (document.visibilityState === 'visible') {
				this.startCountdown();
			}
			if (document.visibilityState === 'hidden') {
				this.stopCountdown();
			}
		}
		static loadDocument() {
			window.location.replace(this.getUriToLoad());
		}
		static showStub(selector) {
			const container = document.querySelector(selector);
			if (!main_core.Type.isDomNode(container)) {
				return;
			}
			container.innerHTML = '';
			main_core.Dom.append(this.renderStub(), container);
			this.initLoadLink();
		}
		static reset() {
			if (this.visibilityHandler !== null) {
				main_core.Event.unbind(document, 'visibilitychange', this.visibilityHandler);
				this.visibilityHandler = null;
			}
			this.stopCountdown();
			this.loaded = false;
		}
		static startCountdown() {
			this.stopCountdown();
			this.timeoutId = setTimeout(() => {
				this.timeoutId = null;
				this.loaded = true;
				this.loadDocument();
			}, this.LOAD_DELAY);
		}
		static stopCountdown() {
			if (this.timeoutId !== null) {
				clearTimeout(this.timeoutId);
				this.timeoutId = null;
			}
		}
		static openNow() {
			this.stopCountdown();
			this.loaded = true;
			this.loadDocument();
		}
		static renderStub() {
			const url = this.getUriToLoad();
			const loaderHolder = main_core.Tag.render`<div class="disk-deferred-doc-load__loader" aria-hidden="true"></div>`;
			const loader = new main_loader.Loader({
				target: loaderHolder,
				size: 140,
				color: 'var(--ui-color-accent-main-primary)',
				strokeWidth: 3,
				mode: 'inline'
			});
			loader.show();
			const title = ui_system_typography.Headline.render(main_core.Loc.getMessage('JS_DISK_DEFERRED_DOC_LOAD_TITLE') ?? '', {
				size: 'lg',
				tag: 'h1'
			});
			main_core.Dom.addClass(title, 'disk-deferred-doc-load__title');
			const hint = ui_system_typography.Text.render('', {
				size: 'lg',
				tag: 'p'
			});
			main_core.Dom.addClass(hint, 'disk-deferred-doc-load__hint');
			hint.innerHTML = main_core.Loc.getMessage('JS_DISK_DEFERRED_DOC_LOAD_HINT', {
				'[immediate_load_link]': `<a class="disk-deferred-doc-load__link" id="${this.immediateLoadLinkId}" href="${main_core.Text.encode(url)}">`,
				'[/immediate_load_link]': '</a>'
			}) ?? '';
			return main_core.Tag.render`
			<div class="disk-deferred-doc-load">
				${loaderHolder}
				${title}
				${hint}
			</div>
		`;
		}
		static initLoadLink() {
			const link = document.getElementById(this.immediateLoadLinkId);
			if (link !== null) {
				main_core.Event.bind(link, 'click', e => {
					e.preventDefault();
					this.openNow();
				});
			}
		}
		static getUriToLoad() {
			const uri = new main_core.Uri(document.location.href);
			uri.setQueryParam('immediate_load', 'Y');
			return uri.toString();
		}
	}

	exports.DeferredDocLoad = DeferredDocLoad;

})(this.BX.Disk = this.BX.Disk || {}, BX, BX, BX.UI.System.Typography);
//# sourceMappingURL=deferred-doc-load.bundle.js.map
