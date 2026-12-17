/**
 * @module more-menu/navigator
 */
jn.define('more-menu/navigator', (require, exports, module) => {
	const { BaseNavigator } = require('navigator/base');
	const {
		NOTIFICATION_EVENTS,
		SUBSCRIPTION_EVENTS,
		NAVIGATION_EVENTS,
	} = require('navigator/more-tab/meta');
	const { handleMenuItemClick } = require('more-menu/item-click');
	const { Type } = require('type');
	const { inAppUrl } = require('in-app-url');
	const { RefRegistry } = require('more-menu/ref-registry');
	const { SETTINGS_SECTIONS } = require('more-menu/block/settings-list');
	const { EntityReady } = require('entity-ready');

	/**
	 * Contract with the tasks module: `TASKS_ROOT_COMPONENT_NAME` and
	 * `NOTIFICATION_EVENTS.TASK_CREATE` of `tasks:navigator/meta`. The strings are repeated here
	 * rather than read from there: the tasks module is a child of this one, and its extensions
	 * do not reach this menu - in the context of the menu on the device `tasks/navigator/meta`
	 * is not registered at all. Both ends are pinned by their own suites.
	 */
	const TASKS_ROOT_COMPONENT_NAME = 'tasks.tabs';
	const TASK_CREATE_EVENT = 'PushNotifications::TasksOpenTaskCreation';

	const MORE_MENU_REFRESH_VIEW_REF_KEY = 'more_menu_refresh_view';
	const HIGHLIGHT_VISIBILITY_DELAY = 300;
	const REVEAL_GIVE_UP_DELAY = 2000;
	const ITEM_REF_WAIT_DELAY = 2000;
	const TAB_ACTIVATION_WAIT_DELAY = 3000;
	const TAB_ACTIVATION_POLL_INTERVAL = 100;
	// the card a campaign final aims at is drawn from the data of the section, which on a cold
	// start arrives later than the items of the menu
	const CAMPAIGN_TARGET_REF_WAIT_DELAY = 7000;

	/**
	 * @class MenuNavigator
	 */
	class MenuNavigator extends BaseNavigator
	{
		/**
		 *
		 * @param props
		 * @param {array} props.menuList
		 */
		constructor(props)
		{
			super(props);

			this.menuList = Type.isArrayFilled(props.menuList) ? props.menuList : [];
		}

		update(menuList, restrictions)
		{
			if (Type.isArrayFilled(menuList))
			{
				this.menuList = menuList;
			}
			else
			{
				this.menuList = [];
			}

			this.restrictions = restrictions;
		}

		static #subscriptions = [
			{ event: NOTIFICATION_EVENTS.TASKS, push: SUBSCRIPTION_EVENTS.TASKS, handler: 'onTaskNotification' },
			{
				event: NOTIFICATION_EVENTS.TASK_CREATE_FROM_MORE,
				push: SUBSCRIPTION_EVENTS.TASK_CREATE_FROM_MORE,
				handler: 'onTaskCreateNotification',
			},
			{ event: NOTIFICATION_EVENTS.CRM, push: SUBSCRIPTION_EVENTS.CRM, handler: 'onCrmNotification' },
			{ event: NOTIFICATION_EVENTS.INVITE, push: SUBSCRIPTION_EVENTS.INVITE, handler: 'onInviteNotification' },
			{ event: NOTIFICATION_EVENTS.CALENDAR, push: SUBSCRIPTION_EVENTS.CALENDAR, handler: 'onCalenderNotification' },
			{ event: NOTIFICATION_EVENTS.MEETUP, push: SUBSCRIPTION_EVENTS.MEETUP, handler: 'onCampaignFinalNotification' },
			{
				event: NOTIFICATION_EVENTS.IMPLEMENTATION_HELP,
				push: SUBSCRIPTION_EVENTS.IMPLEMENTATION_HELP,
				handler: 'onCampaignFinalNotification',
			},
			{ event: NAVIGATION_EVENTS.SCROLL_TO_MENU_ITEM, handler: 'onScrollToMenuItem' },
		];

		subscribeToEvents()
		{
			this.unsubscribeFromEvents();

			MenuNavigator.#subscriptions.forEach(({ event, push, handler }) => {
				BX.addCustomEvent(event, this.boundHandler(handler));
				if (push)
				{
					this.onSubscribeToPushNotification(push);
				}
			});
		}

		unsubscribeFromEvents()
		{
			MenuNavigator.#subscriptions.forEach(({ event, handler }) => {
				BX.removeCustomEvent(event, this.boundHandler(handler));
			});
		}

		async onScrollToMenuItem(params = {})
		{
			const menuItemId = params?.menuItemId;
			if (!Type.isStringFilled(menuItemId))
			{
				return;
			}

			// under the flag the item is awaited by #openItem below, because on a cold start menuList
			// arrives later; every other caller keeps the synchronous check and its timing
			const openOnHighlight = params?.openOnHighlight === true;
			if (!openOnHighlight && !this.getItemById(menuItemId))
			{
				console.error(`Menu item is not found in menu: ${menuItemId}`);

				return;
			}

			const wasActiveTab = this.isActiveTab();
			if (!wasActiveTab)
			{
				await this.makeTabActive();
			}

			if (openOnHighlight)
			{
				await this.#revealAndOpenItem(menuItemId, Boolean(params?.highlightItem));

				return;
			}

			// makeTabActive resolves before the tab is actually active, and a position request sent
			// while the tab is still covered by another screen never settles
			if (!wasActiveTab && !(await this.#waitForActiveTab()))
			{
				console.error(`Menu tab did not become active, item is not revealed: ${menuItemId}`);

				return;
			}

			await this.scrollToMenuItem(menuItemId);

			if (params?.highlightItem)
			{
				this.highlightMenuItem(menuItemId);
			}
		}

		/**
		 * Scroll and highlight ask the native layer for the item position, and that request never
		 * settles while the item is covered by another screen. So the section opens on its own
		 * timer instead of queueing behind them.
		 *
		 * @param {string} menuItemId
		 * @param {boolean} highlightItem
		 */
		async #revealAndOpenItem(menuItemId, highlightItem)
		{
			let hasGivenUp = false;

			const reveal = this.scrollToMenuItem(menuItemId)
				.then(() => {
					// A position that settles after the timer settles it under an already opened
					// section: the highlight would light an item nobody sees and stay lit for its
					// whole five seconds, down to the return to the menu.
					if (highlightItem && !hasGivenUp)
					{
						this.highlightMenuItem(menuItemId);
					}
				})
				.catch((error) => {
					console.error('Menu item reveal error', error);
				});

			const giveUp = this.pauseBeforeScroll(REVEAL_GIVE_UP_DELAY).then(() => {
				hasGivenUp = true;
			});

			await Promise.race([reveal, giveUp]);
			await this.pauseBeforeScroll(HIGHLIGHT_VISIBILITY_DELAY);
			await this.#openItem(menuItemId);
		}

		/**
		 * @param {string} menuItemId
		 * @param {number} [itemRefWaitDelay] how long the target is waited for; the callers that
		 *   aim at a menu item know it is already there, the finals of the campaign do not
		 */
		async scrollToMenuItem(menuItemId, itemRefWaitDelay = ITEM_REF_WAIT_DELAY)
		{
			const refreshViewRef = await RefRegistry.waitFor(MORE_MENU_REFRESH_VIEW_REF_KEY, 7000);
			if (!refreshViewRef?.scrollTo)
			{
				console.error('RefreshView ref is not found', refreshViewRef);

				return;
			}

			const itemRef = await RefRegistry.waitFor(menuItemId, itemRefWaitDelay);
			// the registry answers a target that never arrives with nothing, and a banner of the
			// section is drawn only for part of the portals: there is a target to miss here
			if (!itemRef?.getAbsolutePositionAsync)
			{
				console.error(`Menu item ref is not found: ${menuItemId}`);

				return;
			}

			const itemPosition = await itemRef.getAbsolutePositionAsync();
			if (!itemPosition)
			{
				console.error(`Menu item ref position is not available: ${menuItemId}`);

				return;
			}

			await this.pauseBeforeScroll();

			const contentPosition = refreshViewRef.getPosition(itemRef);
			if (!contentPosition)
			{
				console.error(`Menu item content position is not available: ${menuItemId}`);

				return;
			}

			const itemHeight = itemPosition.height ?? 0;
			const scrollY = contentPosition.y + itemHeight / 2 - device.screen.height / 2;

			refreshViewRef.scrollTo({ y: Math.max(0, scrollY), animated: true });
		}

		pauseBeforeScroll(timeout = 1000)
		{
			return new Promise((resolve) => {
				setTimeout(resolve, timeout);
			});
		}

		highlightMenuItem(menuItemId)
		{
			const itemComponent = RefRegistry.getRef(`${menuItemId}_component`);
			if (!itemComponent)
			{
				return;
			}

			itemComponent.showHighlight()
				.then(() => {
					setTimeout(() => {
						itemComponent?.hideHighlight();
					}, 5000);
				})
				.catch((error) => {
					console.error(error);
				});
		}

		async onTaskNotification()
		{
			void this.#openItem('tasks');
		}

		async onCrmNotification()
		{
			void this.#openItem('crm');
		}

		async onCalenderNotification()
		{
			void this.#openItem('calendar');
		}

		/**
		 * A tap on the push that calls the user to create a task, arriving here because the tab
		 * of tasks is not in the bottom panel at all: there is no navigator of that tab to
		 * answer, and the section lives in this menu.
		 *
		 * The tab of the menu was already raised by the push handler. What is left is to open
		 * the section and hand the tap on to the tasks tab once its root component announces
		 * itself - that tab is a ui context and opens the form, which this one may not.
		 *
		 * @param {object} message the push the tap came from
		 * @return {Promise<void>}
		 */
		async onTaskCreateNotification(message)
		{
			const isSectionOpened = await this.#openItem('tasks');
			if (!isSectionOpened)
			{
				return;
			}

			await EntityReady.wait(TASKS_ROOT_COMPONENT_NAME);

			BX.postComponentEvent(TASK_CREATE_EVENT, [message]);
		}

		/**
		 * The campaign finals (meetup, implementation help) aim at a card of the section rather
		 * than at a menu item: there is nothing to open, the card is revealed where it stands.
		 * The card is named by the campaign document and travels in the payload of the push; a
		 * final that names none leaves the section itself as the whole target.
		 *
		 * @param {object} [message] the push the tap came from
		 */
		async onCampaignFinalNotification(message)
		{
			await this.#ensureActiveTab();

			const deeplink = message?.payload?.deeplink;
			if (!Type.isStringFilled(deeplink?.menuItemId))
			{
				return;
			}

			await this.scrollToMenuItem(deeplink.menuItemId, CAMPAIGN_TARGET_REF_WAIT_DELAY);

			if (deeplink.highlight === true)
			{
				this.highlightMenuItem(deeplink.menuItemId);
			}
		}

		/**
		 * The push calls to the list of employees, and the invite sheet is what it opens over it.
		 * Only the sheet needs the permission - the list does not, and a tap that opened neither
		 * was indistinguishable from a broken handler: the screen stayed where it was and nothing
		 * was written down. The server no longer sends this push to anyone who may not invite, so
		 * what reaches here is the tail of it: a push already lying in the shade of the device,
		 * and a build whose subscription predates the fix.
		 */
		/**
		 * @param {boolean|object} [request] `false` from the banner of the aha moment, which asks
		 *   for the list alone. The push arrives as its own message object instead, because the
		 *   subscription hands the arguments of the event to the handler - so anything that is not
		 *   an explicit `false` means "open the sheet". The flag travels on into the parameters of
		 *   the screen, which is why it is made a boolean here rather than passed as it came.
		 */
		async onInviteNotification(request = true)
		{
			const openInviteOnMount = request !== false;

			await this.#ensureActiveTab();

			// cold start: restrictions arrive later via update(), same reason as #waitForItemById
			const restrictions = await this.#waitForRestrictions();
			if (!restrictions)
			{
				// the screen reads the permissions out of this very answer, so there is nothing to
				// open it with - a failure of its own, and one that used to look the same as the above
				console.warn('MenuNavigator: invite push tapped, the restrictions of the menu never arrived');

				return;
			}

			const canInvite = restrictions.canInvite === true;
			if (!canInvite)
			{
				console.warn('MenuNavigator: invite push tapped by a user who may not invite'
					+ ' - opening the list of employees without the invite sheet');
			}

			inAppUrl.open('/intranetmobile/users', {
				canInvite,
				canUseTelephony: restrictions.canUseTelephony,
				openInviteOnMount: canInvite ? openInviteOnMount : false,
			});
		}

		#waitForRestrictions(timeout = 5000, interval = 100)
		{
			return new Promise((resolve) => {
				let elapsed = 0;

				const check = () => {
					if (this.restrictions)
					{
						resolve(this.restrictions);

						return;
					}

					elapsed += interval;
					if (elapsed >= timeout)
					{
						resolve(null);

						return;
					}

					setTimeout(check, interval);
				};

				check();
			});
		}

		/**
		 * @param {string} itemKey
		 * @return {Promise<boolean>} whether the section was opened - a tap that has to go on
		 *   afterwards has no one to go to when the item is not in the menu
		 */
		async #openItem(itemKey)
		{
			await this.#ensureActiveTab();

			// On a cold start, menuList is populated later (via update()), but the push handler has
			// already fired. Without waiting, getItemById returns null and the More tab remains open.
			const item = await this.#waitForItemById(itemKey);
			if (!item)
			{
				console.error(`${itemKey} menu item not found`);

				return false;
			}

			this.openMenuItem(item);

			return true;
		}

		/**
		 * The click on a menu item, which the menu performs the same way a finger does.
		 *
		 * @param {object} item
		 */
		openMenuItem(item)
		{
			handleMenuItemClick(item);
		}

		#waitForItemById(itemKey, timeout = 5000, interval = 100)
		{
			return new Promise((resolve) => {
				let elapsed = 0;

				const check = () => {
					const item = this.getItemById(itemKey);
					if (item)
					{
						resolve(item);

						return;
					}

					elapsed += interval;
					if (elapsed >= timeout)
					{
						resolve(null);

						return;
					}

					setTimeout(check, interval);
				};

				check();
			});
		}

		/**
		 * @param {number} [elapsed]
		 * @return {Promise<boolean>}
		 */
		async #waitForActiveTab(elapsed = 0)
		{
			if (this.isActiveTab())
			{
				return true;
			}

			if (elapsed >= TAB_ACTIVATION_WAIT_DELAY)
			{
				return false;
			}

			await this.pauseBeforeScroll(TAB_ACTIVATION_POLL_INTERVAL);

			return this.#waitForActiveTab(elapsed + TAB_ACTIVATION_POLL_INTERVAL);
		}

		async #ensureActiveTab()
		{
			if (!this.isActiveTab())
			{
				await this.makeTabActive();
			}
		}

		getItemById(id)
		{
			for (const section of this.menuList)
			{
				const item = section?.items.find((sectionItem) => sectionItem?.id === id);
				if (item)
				{
					return item;
				}
			}

			for (const section of SETTINGS_SECTIONS)
			{
				const item = section?.items?.find((sectionItem) => sectionItem?.id === id);
				if (item)
				{
					return item;
				}
			}

			return null;
		}
	}

	module.exports = {
		MenuNavigator,
	};
});
