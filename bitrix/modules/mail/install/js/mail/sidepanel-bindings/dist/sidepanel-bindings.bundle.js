/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
(function (exports, main_core, main_sidepanel) {
	'use strict';

	const ReadSkeletonUrl = '/bitrix/components/bitrix/mail.client/templates/.default/read-skeleton.html?v=4';
	const MessageSliderWidth = 1080;
	function getSiteDir() {
		return `/${String(main_core.Loc.getMessage('SITE_DIR') ?? '/').replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&')}/`.replaceAll(/\/+/g, '/');
	}
	function closeLoaderOfLoadedSlider(event) {
		const slider = event.getSlider();
		if (slider?.isLoaded()) {
			setTimeout(() => slider.closeLoader(), 0);
		}
	}
	function getMessageRule() {
		return {
			condition: [new RegExp(`(?<url>${getSiteDir()}mail/message/(?<id>\\d+))`)],
			options: {
				width: MessageSliderWidth,
				skeleton: ReadSkeletonUrl,
				events: {
					onOpenStart: closeLoaderOfLoadedSlider
				}
			},
			minimizeOptions: link => ({
				entityType: 'mail:message',
				entityId: link.matches?.groups?.id ?? '',
				entityName: main_core.Loc.getMessage('MAIL_SIDEPANEL_BINDINGS_MESSAGE') ?? '',
				url: link.matches?.groups?.url ?? link.url
			})
		};
	}
	function bindMessageRule() {
		const isSliderIframe = window !== window.top && (window.location.search.includes('IFRAME=') || window.location.search.includes('IFRAME%3D'));
		if (isSliderIframe || !main_core.Type.isObject(main_sidepanel.SidePanel.Instance)) {
			return false;
		}
		main_sidepanel.SidePanel.Instance.bindAnchors({
			rules: [getMessageRule()]
		});
		return true;
	}
	bindMessageRule();

	exports.MessageSliderWidth = MessageSliderWidth;
	exports.ReadSkeletonUrl = ReadSkeletonUrl;
	exports.bindMessageRule = bindMessageRule;
	exports.getMessageRule = getMessageRule;

})(this.BX.Mail.SidePanelBindings = this.BX.Mail.SidePanelBindings || {}, BX, BX.SidePanel);
//# sourceMappingURL=sidepanel-bindings.bundle.js.map
