/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_iconSet_api_core, ui_iconSet_outline, vibecodeconnector_aiQuotaAnalytics, vibecodeconnector_embed) {
	'use strict';

	const COWORK_ADMIN_VIEW = 'cowork-admin';
	const COWORK_ADMIN_SLIDER_ID = `vibecodeconnector-embed-${COWORK_ADMIN_VIEW}`;
	const COWORK_ADMIN_QUEUE_ID = 'vibecodeconnector-cowork-admin-link';
	const SLIDER_CLOSE_COMPLETE_EVENT = 'SidePanel.Slider:onCloseComplete';
	const COWORK_ADMIN_ICON_CLASS = 'vibecodeconnector-cowork-admin-icon';
	function createCoworkAdminLink({
		showChevron = true,
		source = 'portal',
		onClick
	} = {}) {
		const className = showChevron ? 'vibecodeconnector-cowork-admin-link' : 'license-widget-item-link-text vibecodeconnector-cowork-admin-caption';
		const button = main_core.Tag.render`
		<button type="button" class="${className}" data-testid="license-widget-cowork-open">
			${main_core.Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_EMPLOYEE_SUBSCRIPTIONS')}
		</button>
	`;
		if (showChevron) {
			const chevron = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CHEVRON_RIGHT_S,
				size: 20
			}).render();
			chevron.setAttribute('aria-hidden', 'true');
			button.append(chevron);
		}
		main_core.Event.bind(button, 'click', () => {
			onClick?.();
			openCoworkAdmin(source);
		});
		return button;
	}
	function createCoworkSubscriptionRow(personal, canManage, {
		source,
		onClick
	} = {}) {
		if (!canManage) {
			return personal;
		}
		return {
			...personal,
			html: main_core.Tag.render`
			<div class="vibecodeconnector-ai-limits-personal-card" data-testid="license-widget-personal-subscription-group">
				${personal.html}
				${createCoworkAdminLink({
			showChevron: false,
			source,
			onClick
		})}
			</div>
		`
		};
	}
	function openCoworkAdmin(source = 'portal') {
		return vibecodeconnector_embed.openEmbedSlider({
			view: COWORK_ADMIN_VIEW,
			sliderId: COWORK_ADMIN_SLIDER_ID,
			title: main_core.Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_TITLE'),
			loadErrorMessage: main_core.Loc.getMessage('VIBECODECONNECTOR_COWORK_ADMIN_LOAD_ERROR'),
			onOpened: () => {
				vibecodeconnector_aiQuotaAnalytics.sendAiQuotaEvent({
					event: 'show',
					c_section: 'cowork_embed',
					c_sub_section: 'admin',
					source
				});
			}
		});
	}
	async function openCoworkAdminByLink() {
		if (typeof window.history?.replaceState === 'function') {
			const url = new URL(window.location.href);
			url.searchParams.delete('COWORK_ADMIN');
			window.history.replaceState(window.history.state, '', url);
		}
		try {
			const {
				BannerDispatcher
			} = await main_core.Runtime.loadExtension('ui.banner-dispatcher');
			if (!BannerDispatcher.isEnabled()) {
				openCoworkAdmin();
				return;
			}
			BannerDispatcher.high.toQueue(onDone => {
				let released = false;
				const release = () => {
					if (released) {
						return;
					}
					released = true;
					main_core_events.EventEmitter.unsubscribe(SLIDER_CLOSE_COMPLETE_EVENT, handleCloseComplete);
					onDone();
				};
				const handleCloseComplete = event => {
					const [sliderEvent] = event.getData();
					if (sliderEvent?.getSlider()?.getUrl() === COWORK_ADMIN_SLIDER_ID) {
						release();
					}
				};
				if (BX.SidePanel.Instance.getSlider(COWORK_ADMIN_SLIDER_ID) !== null) {
					release();
					return;
				}
				main_core_events.EventEmitter.subscribe(SLIDER_CLOSE_COMPLETE_EVENT, handleCloseComplete);
				try {
					if (openCoworkAdmin() === false) {
						release();
					}
				} catch {
					release();
				}
			}, {
				id: COWORK_ADMIN_QUEUE_ID,
				forceShowOnTop: true
			});
		} catch (error) {
			console.error(error);
		}
	}

	exports.COWORK_ADMIN_ICON_CLASS = COWORK_ADMIN_ICON_CLASS;
	exports.createCoworkAdminLink = createCoworkAdminLink;
	exports.createCoworkSubscriptionRow = createCoworkSubscriptionRow;
	exports.openCoworkAdmin = openCoworkAdmin;
	exports.openCoworkAdminByLink = openCoworkAdminByLink;

})(this.BX.Vibecodeconnector = this.BX.Vibecodeconnector || {}, BX, BX.Event, BX.UI.IconSet, window, BX.Vibecodeconnector, BX.Vibecodeconnector.Embed);
//# sourceMappingURL=cowork-admin.bundle.js.map
