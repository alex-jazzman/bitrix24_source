import { Dom, Tag, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import 'ui.fonts.opensans';

import { UnreadCounterAnimation } from './unread-counter-animation.ts';

import './css/style.css';

export class FilterToolbar
{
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

	constructor(config)
	{
		const options = config ?? {};
		this.#wrapper = options.wrapper ?? [];
		this.#filter = options.filter ?? [];
		this.#staticCounter = options.staticCounter ?? null;

		if (this.#staticCounter)
		{
			return;
		}

		this.#filterApplyHandler = () => {
			const isSeen = this.#filter.getFilterFieldsValues().IS_SEEN;

			if (isSeen === 'N')
			{
				this.activateBtn();
			}
			else
			{
				this.deactivateBtn();
			}
		};
		EventEmitter.subscribe('BX.Main.Filter:apply', this.#filterApplyHandler);

		this.#filterApi = this.#filter.getApi();
	}

	setCount(num, options = {})
	{
		if (this.#staticCounter)
		{
			return;
		}

		const parsed = Number(num);
		const value = Number.isNaN(parsed) ? 0 : parsed;

		if (value !== undefined)
		{
			if (this.#counterAnimation)
			{
				this.#counterAnimation.update(value, options);
			}
			else
			{
				this.#counter.textContent = value;
			}

			if (value === 0)
			{
				Dom.addClass(this.#counter, 'mail-counter-zero');
			}
			else
			{
				Dom.removeClass(this.#counter, 'mail-counter-zero');
			}
		}
	}

	decreaseStaticCount(num = 1)
	{
		if (!this.#staticCounter || !this.#counter)
		{
			return;
		}

		const currentCount = Number(this.#counter.textContent) || 0;
		const decreaseBy = Number(num) || 0;
		this.#counter.textContent = Math.max(0, currentCount - decreaseBy);
	}

	activateBtn()
	{
		this.#statusBtn = true;
		Dom.addClass(this.#counterBtn, 'mail-msg-counter-number-selected');
	}

	deactivateBtn()
	{
		this.#statusBtn = false;
		Dom.removeClass(this.#counterBtn, 'mail-msg-counter-number-selected');
	}

	onClickFilterButton()
	{
		if (this.#statusBtn)
		{
			this.deactivateBtn();
			this.removeUnreadFilter();
		}
		else
		{
			this.activateBtn();
			this.setUnreadFilter();
		}
	}

	removeUnreadFilter()
	{
		if (Boolean(this.#filter) && (this.#filter instanceof BX.Main.Filter))
		{
			this.#filterApi.setFields({
				DIR: this.#filter.getFilterFieldsValues().DIR,
			});
			this.#filterApi.apply();
		}
	}

	hideReadAllBtn()
	{
		Dom.addClass(this.#readAllBtn, 'mail-toolbar-hide-element');
	}

	showReadAllBtn()
	{
		Dom.removeClass(this.#readAllBtn, 'mail-toolbar-hide-element');
	}

	hideCounter()
	{
		this.#counterAnimation?.cancel();
		Dom.addClass(this.#counterBtn, 'mail-toolbar-hide-element');
		Dom.addClass(this.#filterTitle, 'mail-toolbar-hide-element');
	}

	showCounter()
	{
		Dom.removeClass(this.#counterBtn, 'mail-toolbar-hide-element');
		Dom.removeClass(this.#filterTitle, 'mail-toolbar-hide-element');
	}

	setUnreadFilter()
	{
		if (Boolean(this.#filter) && (this.#filter instanceof BX.Main.Filter))
		{
			this.#filterApi.setFields({
				DIR: this.#filter.getFilterFieldsValues().DIR,
				IS_SEEN: 'N',
			});
			this.#filterApi.apply();
		}
	}

	build()
	{
		const title = this.#staticCounter?.title ?? Loc.getMessage('MAIL_FILTER_TOOLBAR_TITLE');
		const mailFilterToolbar = Tag.render`
			<div class="mail-filter-toolbar">
						<div class="mail-filter-counter" data-role="mail-filter-counter">
							<div data-role="mail-filter-title">
								${title}
							</div>
						</div>
					</div>
		`;
		const mailFilterCounter = mailFilterToolbar.querySelector('[data-role="mail-filter-counter"]');

		if (this.#staticCounter)
		{
			const counter = Tag.render`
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

		const counterBtn = Tag.render`
			<span class="mail-toolbar-counter">
						<span class="mail-msg-counter-number" data-role="unread-counter-number" data-testid="mail-filter-toolbar-counter"></span>
						<span class="mail-msg-counter-text">${Loc.getMessage('MAIL_FILTER_NOT_READ')}</span>
						<span class="mail-msg-counter-remove"></span>
					</span>
		`;

		const readAllBtn = Tag.render`
			<span class="mail-toolbar-counter">
						<span class="mail-msg-counter-text">${Loc.getMessage('MAIL_FILTER_READ_ALL')}</span>
					</span>
		`;

		this.#counter = counterBtn.querySelector('[data-role="unread-counter-number"]');
		this.#filterTitle = mailFilterToolbar.querySelector('[data-role="mail-filter-title"]');
		this.#counterAnimation = new UnreadCounterAnimation({
			getValue: () => Number(this.#counter.textContent) || 0,
			setValue: (value) => {
				this.#counter.textContent = String(value);
			},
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

	#subscribeToCounters()
	{
		this.#countersHandler = (event) => {
			if (this.#destroyed)
			{
				return;
			}

			if (event.data.name === 'dirs')
			{
				const isAllMailMode = Loc.getMessage('MAIL_IS_ALL_MAIL_MODE') === 'Y';
				const counters = event.data.counters;
				const hidden = event.data.hidden;
				const currentDir = event.data.selectedDirectory;
				let currentFolderCount = counters[currentDir];

				if (isAllMailMode || currentDir !== '')
				{
					this.showReadAllBtn();
				}
				else
				{
					this.hideReadAllBtn();
				}

				const sectionCount = this.#getActiveSectionCount(event.data);

				if (sectionCount !== null)
				{
					// a section spans the whole mailbox, so its own number stands instead of the total
					this.setCount(sectionCount, this.#getCounterUpdateOptions(event.data));
					this.showCounter();

					return;
				}

				if (currentDir === '')
				{
					currentFolderCount = event.data.total;
				}

				if (!isAllMailMode && hidden[currentDir] && currentDir !== '')
				{
					this.hideCounter();
				}
				else
				{
					this.setCount(currentFolderCount, this.#getCounterUpdateOptions(event.data));
					this.showCounter();
				}
			}
		};
		EventEmitter.subscribe('BX.Mail.Home:updatingCounters', this.#countersHandler);
	}

	#getCounterUpdateOptions(data)
	{
		return {
			animate: data.source === 'background',
			contextKey: data.contextKey ?? '',
		};
	}

	destroy()
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		if (this.#filterApplyHandler)
		{
			EventEmitter.unsubscribe('BX.Main.Filter:apply', this.#filterApplyHandler);
			this.#filterApplyHandler = null;
		}

		if (this.#countersHandler)
		{
			EventEmitter.unsubscribe('BX.Mail.Home:updatingCounters', this.#countersHandler);
			this.#countersHandler = null;
		}
		this.#counterAnimation?.destroy();
		this.#counterAnimation = null;
	}

	#getActiveSectionCount(data)
	{
		const activeSection = data.activeSection;
		const sections = data.sections;

		if (!activeSection || !sections)
		{
			return null;
		}

		const count = Number(sections[activeSection]);

		return Number.isFinite(count) ? count : null;
	}
}
