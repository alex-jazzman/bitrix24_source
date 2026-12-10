/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	class UnreadCounterAnimation
	{
		#getValue;
		#setValue;
		#isVisible;
		#isReducedMotion;
		#requestFrame;
		#cancelFrame;
		#duration;
		#frameId = null;
		#contextKey = null;
		#target = 0;
		#destroyed = false;
		#visibilityHandler;

		constructor(config)
		{
			this.#getValue = config.getValue;
			this.#setValue = config.setValue;
			this.#isVisible = config.isVisible ?? (() => !document.hidden);
			this.#isReducedMotion = config.isReducedMotion
				?? (() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true)
			;
			this.#requestFrame = config.requestFrame ?? ((callback) => requestAnimationFrame(callback));
			this.#cancelFrame = config.cancelFrame ?? ((id) => cancelAnimationFrame(id));
			this.#duration = config.duration ?? 600;
			this.#visibilityHandler = () => {
				if (!this.#isVisible() && this.#frameId !== null)
				{
					this.#finish();
				}
			};
			main_core.Event.bind(document, 'visibilitychange', this.#visibilityHandler);
		}

		update(target, { animate = false, contextKey = '' } = {})
		{
			if (this.#destroyed)
			{
				return;
			}

			const nextTarget = Math.max(0, Math.trunc(Number(target) || 0));
			const current = Math.max(0, Math.trunc(Number(this.#getValue()) || 0));
			const sameContext = this.#contextKey !== null && contextKey === this.#contextKey;
			this.#contextKey = contextKey;
			this.#target = nextTarget;
			this.cancel();

			if (
				!animate
				|| !sameContext
				|| nextTarget <= current
				|| !this.#isVisible()
				|| this.#isReducedMotion()
			)
			{
				this.#setValue(nextTarget);

				return;
			}

			const delta = nextTarget - current;
			let startedAt = null;
			const step = (timestamp) => {
				if (this.#destroyed)
				{
					return;
				}

				if (!this.#isVisible() || this.#isReducedMotion())
				{
					this.#finish();

					return;
				}

				startedAt ??= timestamp;
				const progress = Math.min(1, (timestamp - startedAt) / this.#duration);
				const value = Math.min(nextTarget, Math.floor(current + delta * progress));
				if (value !== this.#getValue())
				{
					this.#setValue(value);
				}

				if (progress >= 1)
				{
					this.#frameId = null;
					if (this.#getValue() !== nextTarget)
					{
						this.#setValue(nextTarget);
					}

					return;
				}

				this.#frameId = this.#requestFrame(step);
			};

			this.#frameId = this.#requestFrame(step);
		}

		cancel()
		{
			if (this.#frameId !== null)
			{
				this.#cancelFrame(this.#frameId);
				this.#frameId = null;
			}
		}

		destroy()
		{
			if (this.#destroyed)
			{
				return;
			}

			this.#destroyed = true;
			this.cancel();
			main_core.Event.unbind(document, 'visibilitychange', this.#visibilityHandler);
		}

		#finish()
		{
			this.cancel();
			if (!this.#destroyed)
			{
				this.#setValue(this.#target);
			}
		}
	}

	class FilterToolbar {
		#wrapper;
		#filter;
		#statusBtn = false;
		#counterBtn;
		#filterApi;
		#readAllBtn;
		#counter;
		#filterTitle;
		#staticCounter;
		#counterAnimation = null;
		#filterApplyHandler = null;
		#countersHandler = null;
		#destroyed = false;
		constructor(config) {
			const options = config ?? {};
			this.#wrapper = options.wrapper ?? [];
			this.#filter = options.filter ?? [];
			this.#staticCounter = options.staticCounter ?? null;
			if (this.#staticCounter) {
				return;
			}
			this.#filterApplyHandler = () => {
				const isSeen = this.#filter.getFilterFieldsValues().IS_SEEN;
				if (isSeen === 'N') {
					this.activateBtn();
				} else {
					this.deactivateBtn();
				}
			};
			main_core_events.EventEmitter.subscribe('BX.Main.Filter:apply', this.#filterApplyHandler);
			this.#filterApi = this.#filter.getApi();
		}
		setCount(num, options = {}) {
			if (this.#staticCounter) {
				return;
			}
			const parsed = Number(num);
			const value = Number.isNaN(parsed) ? 0 : parsed;
			if (value !== undefined) {
				if (this.#counterAnimation) {
					this.#counterAnimation.update(value, options);
				} else {
					this.#counter.textContent = value;
				}
				if (value === 0) {
					main_core.Dom.addClass(this.#counter, 'mail-counter-zero');
				} else {
					main_core.Dom.removeClass(this.#counter, 'mail-counter-zero');
				}
			}
		}
		decreaseStaticCount(num = 1) {
			if (!this.#staticCounter || !this.#counter) {
				return;
			}
			const currentCount = Number(this.#counter.textContent) || 0;
			const decreaseBy = Number(num) || 0;
			this.#counter.textContent = Math.max(0, currentCount - decreaseBy);
		}
		activateBtn() {
			this.#statusBtn = true;
			main_core.Dom.addClass(this.#counterBtn, 'mail-msg-counter-number-selected');
		}
		deactivateBtn() {
			this.#statusBtn = false;
			main_core.Dom.removeClass(this.#counterBtn, 'mail-msg-counter-number-selected');
		}
		onClickFilterButton() {
			if (this.#statusBtn) {
				this.deactivateBtn();
				this.removeUnreadFilter();
			} else {
				this.activateBtn();
				this.setUnreadFilter();
			}
		}
		removeUnreadFilter() {
			if (Boolean(this.#filter) && this.#filter instanceof BX.Main.Filter) {
				this.#filterApi.setFields({
					DIR: this.#filter.getFilterFieldsValues().DIR
				});
				this.#filterApi.apply();
			}
		}
		hideReadAllBtn() {
			main_core.Dom.addClass(this.#readAllBtn, 'mail-toolbar-hide-element');
		}
		showReadAllBtn() {
			main_core.Dom.removeClass(this.#readAllBtn, 'mail-toolbar-hide-element');
		}
		hideCounter() {
			this.#counterAnimation?.cancel();
			main_core.Dom.addClass(this.#counterBtn, 'mail-toolbar-hide-element');
			main_core.Dom.addClass(this.#filterTitle, 'mail-toolbar-hide-element');
		}
		showCounter() {
			main_core.Dom.removeClass(this.#counterBtn, 'mail-toolbar-hide-element');
			main_core.Dom.removeClass(this.#filterTitle, 'mail-toolbar-hide-element');
		}
		setUnreadFilter() {
			if (Boolean(this.#filter) && this.#filter instanceof BX.Main.Filter) {
				this.#filterApi.setFields({
					DIR: this.#filter.getFilterFieldsValues().DIR,
					IS_SEEN: 'N'
				});
				this.#filterApi.apply();
			}
		}
		build() {
			const title = this.#staticCounter?.title ?? main_core.Loc.getMessage('MAIL_FILTER_TOOLBAR_TITLE');
			const mailFilterToolbar = main_core.Tag.render`
			<div class="mail-filter-toolbar">
						<div class="mail-filter-counter" data-role="mail-filter-counter">
							<div data-role="mail-filter-title">
								${title}
							</div>
						</div>
					</div>
		`;
			const mailFilterCounter = mailFilterToolbar.querySelector('[data-role="mail-filter-counter"]');
			if (this.#staticCounter) {
				const counter = main_core.Tag.render`
				<span class="mail-toolbar-counter mail-toolbar-counter-static">
								<span class="mail-msg-counter-number" data-role="mail-static-counter-number">
									${Number(this.#staticCounter.count) || 0}
								</span>
							</span>
			`;
				mailFilterCounter.append(counter);
				this.#counter = counter.querySelector('[data-role="mail-static-counter-number"]');
				this.#wrapper.append(mailFilterToolbar);
				return;
			}
			const counterBtn = main_core.Tag.render`
			<span class="mail-toolbar-counter">
						<span class="mail-msg-counter-number" data-role="unread-counter-number" data-testid="mail-filter-toolbar-counter"></span>
						<span class="mail-msg-counter-text">${main_core.Loc.getMessage('MAIL_FILTER_NOT_READ')}</span>
						<span class="mail-msg-counter-remove"></span>
					</span>
		`;
			const readAllBtn = main_core.Tag.render`
			<span class="mail-toolbar-counter">
						<span class="mail-msg-counter-text">${main_core.Loc.getMessage('MAIL_FILTER_READ_ALL')}</span>
					</span>
		`;
			this.#counter = counterBtn.querySelector('[data-role="unread-counter-number"]');
			this.#filterTitle = mailFilterToolbar.querySelector('[data-role="mail-filter-title"]');
			this.#counterAnimation = new UnreadCounterAnimation({
				getValue: () => Number(this.#counter.textContent) || 0,
				setValue: value => {
					this.#counter.textContent = String(value);
				}
			});
			this.#readAllBtn = readAllBtn;
			this.#counterBtn = counterBtn;
			counterBtn.onclick = () => {
				this.onClickFilterButton();
			};
			readAllBtn.onclick = () => {
				BX.Mail.Client.Message.List['mail-client-list-manager'].onReadClick('all');
				this.removeUnreadFilter();
			};
			mailFilterCounter.append(counterBtn);
			mailFilterCounter.append(readAllBtn);
			this.#wrapper.append(mailFilterToolbar);
			this.#subscribeToCounters();
		}
		#subscribeToCounters() {
			this.#countersHandler = event => {
				if (this.#destroyed) {
					return;
				}
				if (event.data.name === 'dirs') {
					const isAllMailMode = main_core.Loc.getMessage('MAIL_IS_ALL_MAIL_MODE') === 'Y';
					const counters = event.data.counters;
					const hidden = event.data.hidden;
					const currentDir = event.data.selectedDirectory;
					let currentFolderCount = counters[currentDir];
					if (isAllMailMode || currentDir !== '') {
						this.showReadAllBtn();
					} else {
						this.hideReadAllBtn();
					}
					const sectionCount = this.#getActiveSectionCount(event.data);
					if (sectionCount !== null) {
						// a section spans the whole mailbox, so its own number stands instead of the total
						this.setCount(sectionCount, this.#getCounterUpdateOptions(event.data));
						this.showCounter();
						return;
					}
					if (currentDir === '') {
						currentFolderCount = event.data.total;
					}
					if (!isAllMailMode && hidden[currentDir] && currentDir !== '') {
						this.hideCounter();
					} else {
						this.setCount(currentFolderCount, this.#getCounterUpdateOptions(event.data));
						this.showCounter();
					}
				}
			};
			main_core_events.EventEmitter.subscribe('BX.Mail.Home:updatingCounters', this.#countersHandler);
		}
		#getCounterUpdateOptions(data) {
			return {
				animate: data.source === 'background',
				contextKey: data.contextKey ?? ''
			};
		}
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			if (this.#filterApplyHandler) {
				main_core_events.EventEmitter.unsubscribe('BX.Main.Filter:apply', this.#filterApplyHandler);
				this.#filterApplyHandler = null;
			}
			if (this.#countersHandler) {
				main_core_events.EventEmitter.unsubscribe('BX.Mail.Home:updatingCounters', this.#countersHandler);
				this.#countersHandler = null;
			}
			this.#counterAnimation?.destroy();
			this.#counterAnimation = null;
		}
		#getActiveSectionCount(data) {
			const activeSection = data.activeSection;
			const sections = data.sections;
			if (!activeSection || !sections) {
				return null;
			}
			const count = Number(sections[activeSection]);
			return Number.isFinite(count) ? count : null;
		}
	}

	exports.FilterToolbar = FilterToolbar;

})(this.BX.Mail.Client = this.BX.Mail.Client || {}, BX, BX.Event);
//# sourceMappingURL=filtertoolbar.bundle.js.map
