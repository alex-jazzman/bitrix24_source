import { Dom, Event, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Popup, PopupManager } from 'main.popup';
import { BitrixVue } from 'ui.vue3';
import { FocusNavigator } from 'ui.a11y';
import { Store } from './store';
import { App } from './app';
import { GROUP_POPUP_ID } from './const';
import { type Group, GroupAppParams, GroupAppState, GroupType } from './type';

export class DashboardGroup
{
	static open(appParams: GroupAppParams = {})
	{
		// The popup is not cacheable, so it exists only while it is open.
		if (PopupManager.isPopupExists(GROUP_POPUP_ID))
		{
			return;
		}

		const app = this.getApp(appParams);

		const popup = new Popup({
			id: GROUP_POPUP_ID,
			className: 'biconnector-dashboard-group-popup',
			ariaLabel: Loc.getMessage('BI_GROUP_POPUP_ARIA'),
			focusTrap: {
				initialFocus: () => DashboardGroup.focusOnOpen(popup.getContentContainer()),
			},
			closeByEsc: true,
			width: 800,
			height: 560,
			overlay: true,
			closeIcon: false,
			autoHide: true,
			padding: 0,
			cacheable: false,
			content: '<div id="app"></div>',
			events: {
				onPopupClose: () => {
					EventEmitter.emit('BIConnector.Internal.GroupPopup:onPopupClose');

					app.unmount();
				},
			},
		});
		// Mounted first: the focus trap of a popup with no animation looks for the first control within show().
		app.mount(popup.getContentContainer().querySelector('#app'));
		popup.show();
	}

	/**
	 * The window opened by the pointer still shows where the focus has landed: the browser draws no
	 * :focus-visible after a click, so the first control carries a mark of its own until it loses the focus.
	 */
	static focusOnOpen(container: HTMLElement): ?HTMLElement
	{
		const target: ?HTMLElement = FocusNavigator.getFirst(container);
		if (!target)
		{
			return null;
		}

		Dom.attr(target, 'data-bic-initial-focus', 'true');
		Event.bind(target, 'blur', () => Dom.attr(target, 'data-bic-initial-focus', null), { once: true });
		target.focus({ preventScroll: true });

		return target;
	}

	/**
	 * Keeps the window open on Esc while a nested state of it, such as the editing of the name, owns the key.
	 */
	static lockEscape(): void
	{
		PopupManager.getPopupById(GROUP_POPUP_ID)?.setClosingByEsc(false);
	}

	/**
	 * The window closes on the keyup of Esc, so a nested state left by the keydown of Esc gives the key back
	 * to the window only once that Esc is released.
	 */
	static unlockEscape({ byEscape = false }: { byEscape?: boolean } = {}): void
	{
		const unlock = () => {
			PopupManager.getPopupById(GROUP_POPUP_ID)?.setClosingByEsc(true);
		};

		if (!byEscape)
		{
			unlock();

			return;
		}

		const onKeyUp = (event: KeyboardEvent) => {
			if (event.key !== 'Escape')
			{
				return;
			}

			Event.unbind(document, 'keyup', onKeyUp, true);
			unlock();
		};
		Event.bind(document, 'keyup', onKeyUp, true);
	}

	static getApp(appParams: GroupAppParams = {})
	{
		let group: Group = appParams.groups.find((item: Group) => item.id === appParams.groupId);
		if (!group)
		{
			group = {
				id: 'new_G0',
				name: '',
				type: GroupType.custom,
				scopes: [],
				dashboardIds: [],
			};
		}
		const state: GroupAppState = {
			group,
			otherGroups: appParams.groups.filter((item: Group) => item.id !== appParams.groupId),
			dashboards: appParams.dashboards,
			saveEnabled: appParams.saveEnabled,
			isLoading: false,
			user: appParams.user,
		};

		const app = BitrixVue.createApp({
			name: 'GroupPopupApp',
			data()
			{
				return {};
			},
			components: {
				App,
			},
			computed: {
				componentName()
				{
					return App;
				},
			},
			// language=Vue
			template: `
				<App/>
			`,
		});

		const store = Store.buildStore(state);
		app.use(store);
		app.provide('escapeLock', {
			lock: () => DashboardGroup.lockEscape(),
			unlock: (options) => DashboardGroup.unlockEscape(options),
		});

		return app;
	}
}
