/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
(function (exports, main_core, main_core_events, mail_client_binding, mail_client_mailboxselector, mail_client_errorbox, mail_client_filtertoolbar, mail_migrationState) {
	'use strict';

	const MAILBOX_GRID_COUNTER_REFRESH_DELAY_MS = 2000;
	const MAILBOX_GRID_COUNTER_REFRESH_JITTER_MS = 3000;
	class Mailer {
		#filter;
		#filterToolbar;
		#mailboxId;
		#mailboxGridButtonCounterRequest = null;
		#isMailboxGridButtonCounterRefreshQueued = false;
		#mailboxGridButtonCounterRefreshTimer = null;
		#migrationMailboxIds = [];
		#migrationReloadStarted = false;
		#migrationActiveMailboxIds = new Set();
		#reloadPage;
		#destroyed = false;
		focusReset = false;
		constructor(config = {
			filterId: '',
			mailboxId: 0,
			syncAvailable: true,
			configPath: '',
			mailboxSelectorConfig: null,
			isDraftMode: false,
			staticCounter: null,
			mailboxGridCounterWatchTag: null
		}) {
			// delete the loader (the envelope is bouncing)
			const elements = top.document.getElementsByClassName('mail-loader-modifier');
			for (const element of elements) {
				main_core.Dom.removeClass(element, 'mail-loader-modifier');
			}
			this.#mailboxId = config.mailboxId;
			this.#migrationMailboxIds = config.migrationMailboxIds ?? [Number(this.#mailboxId)];
			this.#reloadPage = config.reloadPage ?? (() => window.location.reload());
			this.#initMailboxSelector(config.mailboxSelectorConfig);
			if (config.isDraftMode) {
				return;
			}
			this.#filter = BX.Main.filterManager.getById(config.filterId);
			if (!this.#filter) {
				return;
			}
			this.sendApplyFilterEventForMenuRefresh();

			// Removing the focus from the filter field
			if (document.activeElement) {
				document.activeElement.blur();
			}
			const mailCounterWrapper = document.querySelector('[data-role="mail-counter-toolbar"]');
			const mailErrorBoxWrapper = document.querySelector('[data-role="mail-error-box-wrapper"]');
			this.errorBox = new mail_client_errorbox.ErrorBox({
				wrapper: mailErrorBoxWrapper,
				errorLink: config.configPath,
				currentMailboxId: this.#mailboxId,
				mailboxConnected: config.mailboxConnected
			});
			const createFilterToolbar = config.filterToolbarFactory ?? (options => new mail_client_filtertoolbar.FilterToolbar(options));
			const filterToolbar = createFilterToolbar({
				wrapper: mailCounterWrapper,
				filter: this.#filter,
				staticCounter: config.staticCounter
			});
			filterToolbar.build();
			this.#filterToolbar = filterToolbar;
			this.binding = new mail_client_binding.Binding(this.#mailboxId);
			mail_client_binding.Binding.initButtons();
			this.#subscribeToMailboxGridButtonRefresh();
			this.#extendMailboxGridCounterWatch(config.mailboxGridCounterWatchTag);
			this.#initMigrationState();
			main_core_events.EventEmitter.subscribe('Grid::updated', event => {
				const [grid] = event.getCompatData();
				if (grid !== undefined && BX.Mail.Home.Grid.getId() === grid.getId()) {
					mail_client_binding.Binding.initButtons();
				}
			});
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', event => {
				const dir = this.#filter.getFilterFieldsValues().DIR;
				BX.Mail.Home.Counters.setDirectory(dir);
			});
			if (!config.syncAvailable) {
				top.BX.UI.InfoHelper.show('limit_contact_center_mail_box_number');
				let lock = false;
				const handler = () => {
					if (!lock) {
						lock = true;
						top.BX.removeCustomEvent('SidePanel.Slider:onCloseComplete', handler);
						top.BX.SidePanel.Instance.close();
					}
				};
				top.BX.addCustomEvent('SidePanel.Slider:onCloseComplete', handler);
			}
		}
		#initMigrationState() {
			this.#migrationMailboxIds.forEach(mailboxId => {
				const normalizedMailboxId = Number(mailboxId);
				if (!Number.isInteger(normalizedMailboxId) || normalizedMailboxId <= 0) {
					return;
				}
				const migrationState = mail_migrationState.getMigrationState(normalizedMailboxId);
				migrationState.subscribe(change => this.#handleMigrationState(normalizedMailboxId, change));
				if (migrationState.isActive()) {
					this.#migrationActiveMailboxIds.add(normalizedMailboxId);
				}
				void migrationState.initialize();
			});
			this.#renderMigrationBanner();
		}
		#handleMigrationState(mailboxId, change) {
			if (change.active) {
				this.#migrationActiveMailboxIds.add(mailboxId);
				this.#renderMigrationBanner();
				return;
			}
			this.#migrationActiveMailboxIds.delete(mailboxId);
			this.#renderMigrationBanner();
			if ((change.previousActive || change.source === 'pull') && change.status.status === 'done' && !this.#migrationReloadStarted) {
				this.#migrationReloadStarted = true;
				const grid = BX.Mail.Home?.Grid;
				grid?.resetGridSelection();
				grid?.setGridWrapper(document.querySelector('[data-role="mail-msg-list-grid"]'));
				grid?.setGridStub(document.querySelector('[data-role="mail-msg-list-grid-stub"]'));
				grid?.enableLoadingMessagesStub();
				this.#reloadPage();
			}
		}
		#renderMigrationBanner() {
			if (this.#migrationActiveMailboxIds.size > 0) {
				this.#showMigrationBanner();
				return;
			}
			this.#hideMigrationBanner();
		}
		#showMigrationBanner() {
			const text = (main_core.Loc.getMessage('MAIL_MIGRATION_IN_PROGRESS') ?? '').trim();
			if (text === '') {
				this.#hideMigrationBanner();
				return;
			}
			const banner = this.#getMigrationBanner() ?? this.#createMigrationBanner();
			if (!banner) {
				return;
			}
			banner.querySelector('[data-role="mail-migration-banner-text"]').textContent = text;
		}
		#hideMigrationBanner() {
			main_core.Dom.remove(this.#getMigrationBanner());
		}
		#getMigrationBanner() {
			return document.querySelector('[data-role="mail-migration-banner"]');
		}
		#createMigrationBanner() {
			const wrapper = document.querySelector('[data-role="mail-error-box-wrapper"]');
			if (!wrapper) {
				return null;
			}
			const banner = main_core.Tag.render`
			<div
				class="ui-alert ui-alert-warning ui-alert-icon-warning"
				data-role="mail-migration-banner"
				data-testid="mail-migration-banner"
			>
				<span class="ui-alert-message" data-role="mail-migration-banner-text"></span>
			</div>
		`;
			main_core.Dom.prepend(banner, wrapper);
			return banner;
		}
		#subscribeToMailboxGridButtonRefresh() {
			main_core_events.EventEmitter.subscribe('onPullEvent-mail', event => {
				const [command] = event.getData();
				if (command !== 'mailbox_grid_button_counter_refresh' && command !== 'connection_request_count_changed') {
					return;
				}
				this.#scheduleMailboxGridButtonCounterRefresh();
			});
		}
		#extendMailboxGridCounterWatch(tag) {
			if (!main_core.Type.isStringFilled(tag) || !main_core.Type.isFunction(BX.PULL?.extendWatch)) {
				return;
			}
			BX.PULL.extendWatch(tag);
		}
		#scheduleMailboxGridButtonCounterRefresh() {
			if (!this.#getMailboxGridButton() || this.#mailboxGridButtonCounterRefreshTimer !== null) {
				return;
			}

			// Spread the requests of many open pages that received the same broadcast at once.
			const delay = MAILBOX_GRID_COUNTER_REFRESH_DELAY_MS + Math.floor(Math.random() * (MAILBOX_GRID_COUNTER_REFRESH_JITTER_MS + 1));
			this.#mailboxGridButtonCounterRefreshTimer = setTimeout(() => {
				this.#mailboxGridButtonCounterRefreshTimer = null;
				this.#refreshMailboxGridButtonCounter();
			}, delay);
		}
		#refreshMailboxGridButtonCounter() {
			if (!this.#getMailboxGridButton()) {
				return;
			}
			if (this.#mailboxGridButtonCounterRequest) {
				this.#isMailboxGridButtonCounterRefreshQueued = true;
				return;
			}
			this.#mailboxGridButtonCounterRequest = main_core.ajax.runAction('mail.mailboxsettings.getMailboxGridButtonCounter').then(response => {
				const count = Number(response?.data?.count ?? 0);
				this.#updateMailboxGridButtonCounter(count);
			}).catch(() => {}).finally(() => {
				this.#mailboxGridButtonCounterRequest = null;
				if (this.#isMailboxGridButtonCounterRefreshQueued) {
					this.#isMailboxGridButtonCounterRefreshQueued = false;
					this.#refreshMailboxGridButtonCounter();
				}
			});
		}
		#updateMailboxGridButtonCounter(count) {
			const button = this.#getMailboxGridButton();
			if (!button) {
				return;
			}
			if (count <= 0) {
				button.setRightCounter(null);
				return;
			}
			const counter = button.getRightCounter();
			if (counter) {
				counter.setValue(count);
				return;
			}
			button.setRightCounter({
				value: count
			});
		}
		#getMailboxGridButton() {
			const buttonNode = document.querySelector('[data-id="mail-mailbox-grid-button"]');
			if (!buttonNode || !BX.UI || !BX.UI.ButtonManager) {
				return null;
			}
			return BX.UI.ButtonManager.createFromNode(buttonNode);
		}
		sendApplyFilterEventForMenuRefresh() {
			if (Boolean(this.#filter) && this.#filter instanceof BX.Main.Filter) {
				setTimeout(() => {
					main_core_events.EventEmitter.emit('BX.Main.Filter:apply', new main_core_events.BaseEvent());
				}, 1);
			}
		}
		setFilterDir(name) {
			if (Boolean(this.#filter) && this.#filter instanceof BX.Main.Filter) {
				const FilterApi = this.#filter.getApi();
				FilterApi.setFields({
					DIR: name
				});
				FilterApi.apply();
			}
		}
		getFilterToolbar() {
			return this.#filterToolbar;
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#filterToolbar?.destroy();
			this.#filterToolbar = null;
		}
		#initMailboxSelector(selectorConfig) {
			if (!selectorConfig) {
				return;
			}
			const root = document.querySelector('[data-role="mailbox-selector-root"]');
			if (!root) {
				return;
			}
			BX.Mail.Home = BX.Mail.Home || {};
			BX.Mail.Home.MailboxSelector = new mail_client_mailboxselector.MailboxSelector({
				root,
				selectorConfig
			});
		}
	}

	exports.Mailer = Mailer;

})(this.BX.Mail.Client = this.BX.Mail.Client || {}, BX, BX.Event, BX.Mail.Client, BX.Mail.Client, BX.Mail.Client, BX.Mail.Client, BX.Mail);
//# sourceMappingURL=mailer.bundle.js.map
