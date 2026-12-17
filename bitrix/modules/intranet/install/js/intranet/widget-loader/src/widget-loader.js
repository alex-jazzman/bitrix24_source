import { Cache, Dom, Event, Tag, Type } from 'main.core';
import { Popup } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import type { FocusTrapOptions } from 'ui.a11y';
import './style.css';

type WidgetLoaderOptions = {
	id?: string,
	bindElement?: HTMLElement,
	bindOnClick?: boolean,
	width?: number,
	useAngle?: boolean,
	className?: string,
	offsetLeft?: number,
	offsetTop?: number,
	ariaLabel?: string,
	ariaLabelledBy?: string,
	ariaDescribedBy?: string,
	focusTrap?: boolean | FocusTrapOptions,
	loadingStatusText?: string,
	testId?: string,
};

export class WidgetLoader
{
	#cache = new Cache.MemoryCache();

	constructor(options: WidgetLoaderOptions = {})
	{
		this.#setOptions(options);

		if (this.#getOptions().bindOnClick !== false)
		{
			Event.bind(this.#getOptions().bindElement, 'click', () => {
				this.show();
			});
		}
	}

	show(): void
	{
		this.getPopup().show();
	}

	clearBeforeInsertContent(): void
	{
		this.clearSkeleton();

		const popupContainer = this.getPopup().getPopupContainer();
		Dom.prepend(this.#cache.get('popup-content'), popupContainer);
	}

	clearSkeleton(): void
	{
		const popupContainer = this.getPopup().getPopupContainer();
		Dom.removeClass(popupContainer, 'intranet-widget-skeleton__wrap');
		this.#removeSkeleton();
		this.clearLoadingState();
	}

	setLoadingState(isLoading: boolean): void
	{
		Dom.attr(this.getPopup().getPopupContainer(), 'aria-busy', isLoading ? 'true' : null);
	}

	clearLoadingState(): void
	{
		this.setLoadingState(false);
	}

	getPopup(): Popup
	{
		return this.#cache.remember('popup', () => {
			const options = this.#getOptions();
			const offsetLeft = (-(options.width / 2)
				+ (options.bindElement ? options.bindElement.offsetWidth / 2 : 0)
				+ 40);
			const popup = new Popup({
				autoHide: true,
				id: options.id ?? null,
				bindElement: options.bindElement,
				width: options.width,
				useAngle: options.useAngle ?? true,
				angle: options.useAngle ?? {
					offset: (options.width / 2) - 16,
				},
				className: options.className ?? null,
				animation: 'fading-slide',
				closeByEsc: true,
				...(Type.isStringFilled(options.ariaLabel) ? { ariaLabel: options.ariaLabel } : {}),
				...(Type.isStringFilled(options.ariaLabelledBy) ? { ariaLabelledBy: options.ariaLabelledBy } : {}),
				...(Type.isStringFilled(options.ariaDescribedBy) ? { ariaDescribedBy: options.ariaDescribedBy } : {}),
				...(Type.isBoolean(options.focusTrap) || Type.isPlainObject(options.focusTrap)
					? { focusTrap: options.focusTrap }
					: {}),
				offsetLeft: options.offsetLeft ?? offsetLeft,
				offsetTop: options.offsetTop ?? 3,
			});
			const container = popup.getPopupContainer();
			if (Type.isStringFilled(options.testId))
			{
				Dom.attr(container, 'data-testid', options.testId);
			}

			this.#cache.set('popup-content', container.querySelector('.popup-window-content'));
			Dom.remove(container.querySelector('.popup-window-content'));
			Dom.addClass(container, 'intranet-widget-skeleton__wrap');

			return popup;
		});
	}

	#setOptions(options: WidgetLoaderOptions): WidgetLoader
	{
		this.#cache.set('options', options);

		return this;
	}

	#getOptions(): WidgetLoaderOptions
	{
		return this.#cache.get('options', {});
	}

	createSkeletonFromConfig(config = {}): WidgetLoader
	{
		this.#prepareSkeleton();

		if (config.header)
		{
			this.addHeaderSkeleton();
		}

		if (config.avatarWidgetHeader)
		{
			this.addAvatarWidgetHeaderSkeleton(config.avatarWidgetHeader);
		}

		if (Array.isArray(config.items))
		{
			config.items.forEach((item) => {
				switch (item.type)
				{
					case 'item':
						Dom.append(this.#createItemSkeleton(item.height, item), this.getPopup().getPopupContainer());
						break;
					case 'group':
					case 'columns':
						this.#addCardsSkeleton(item);
						break;
					case 'split':
						this.addSplitItemSkeleton(item.height);
						break;
					case 'splitColumn':
						this.addColumnSplitItemSkeleton(item.height, item.count);
						break;
					case 'applicationSection':
						this.addApplicationSectionSkeleton();
						break;
					default:
						break;
				}
			});
		}

		if (config.footer)
		{
			this.addFooterSkeleton(config.footer.height ?? 6, config.footer.count ?? 2);
		}

		return this;
	}

	#addCardsSkeleton(config: Object): void
	{
		const items = config.items ?? [];
		if (items.length === 0)
		{
			return;
		}
		const row = Tag.render`<div class="intranet-widget-skeleton__row" aria-hidden="true"></div>`;
		if (config.type === 'group')
		{
			Dom.addClass(row, 'intranet-widget-skeleton__group');
		}
		items.forEach((item) => {
			const card = this.#createItemSkeleton(item.height, item);
			Dom.append(card.firstElementChild, row);
		});
		Dom.append(row, this.getPopup().getPopupContainer());
	}

	#prepareSkeleton(): void
	{
		const popupContainer = this.getPopup().getPopupContainer();
		this.#removeSkeleton();
		Dom.remove(this.#cache.get('popup-content'));
		Dom.addClass(popupContainer, 'intranet-widget-skeleton__wrap');
		this.setLoadingState(true);

		const statusText = this.#getOptions().loadingStatusText;
		if (Type.isStringFilled(statusText))
		{
			LiveAnnouncer.announce(statusText);
		}
	}

	#removeSkeleton(): void
	{
		const selectors = [
			'.intranet-widget-skeleton__row',
			'.intranet-widget-skeleton__header',
			'.intranet-widget-skeleton-avatar__header',
			'.intranet-widget-skeleton__footer',
		].join(', ');

		this.getPopup()
			.getPopupContainer()
			.querySelectorAll(selectors)
			.forEach((node) => Dom.remove(node))
		;
	}

	addItemSkeleton(height: number): WidgetLoader
	{
		Dom.append(this.#createItemSkeleton(height), this.getPopup().getPopupContainer());

		return this;
	}

	addSplitItemSkeleton(height: number): WidgetLoader
	{
		Dom.append(this.#createSplitItemSkeleton(height), this.getPopup().getPopupContainer());

		return this;
	}

	addHeaderSkeleton(): WidgetLoader
	{
		Dom.prepend(this.#createHeaderSkeleton(), this.getPopup().getPopupContainer());

		return this;
	}

	addAvatarWidgetHeaderSkeleton(config: Object): WidgetLoader
	{
		Dom.prepend(this.#createAvatarWidgetHeaderSkeleton(config), this.getPopup().getPopupContainer());

		return this;
	}

	addColumnSplitItemSkeleton(height: number, count: number): WidgetLoader
	{
		Dom.append(this.#createColumnSplitItemSkeleton(height, count), this.getPopup().getPopupContainer());

		return this;
	}

	addApplicationSectionSkeleton(): WidgetLoader
	{
		Dom.append(this.#createApplicationSectionSkeleton(), this.getPopup().getPopupContainer());

		return this;
	}

	addFooterSkeleton(height: number, count: number): WidgetLoader
	{
		Dom.append(this.#createFooterSkeleton(height, count), this.getPopup().getPopupContainer());

		return this;
	}

	#createHeaderSkeleton(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-widget-skeleton__header" aria-hidden="true">
				<div class="intranet-widget-skeleton__line"></div>
			</div>
		`;
	}

	#createItemSkeleton(height: number, options: Object = {}): HTMLElement
	{
		const text = Tag.render`<div class="intranet-widget-skeleton__text"></div>`;
		for (let index = 0; index < (options.lines ?? 1); index++)
		{
			Dom.append(Tag.render`<div class="intranet-widget-skeleton__line"></div>`, text);
		}
		if (options.action === 'below')
		{
			Dom.append(Tag.render`<div class="intranet-widget-skeleton__btn"></div>`, text);
		}
		return Tag.render`
			<div class="intranet-widget-skeleton__row" aria-hidden="true">
				<div style="height: ${height}px" class="intranet-widget-skeleton__item">
					<div class="intranet-widget-skeleton__cube intranet-widget-skeleton__item-icon"></div>
					${text}
					${options.action === 'below' ? '' : Tag.render`
						<div class="${options.action === 'button' ? 'intranet-widget-skeleton__btn'
							: 'intranet-widget-skeleton__circle'} intranet-widget-skeleton__item-action"></div>
					`}
				</div>
			</div>
		`;
	}

	#createColumnSplitItemSkeleton(height: number, count: number): HTMLElement
	{
		const wrapper = Tag.render`
			<div class="intranet-widget-skeleton__row" aria-hidden="true">
				<div style="height: ${height}px" class="intranet-widget-skeleton__item --column"></div>
			</div>
		`;

		for (let i = 0; i < count; i++)
		{
			const item = Tag.render`
				<div class="intranet-widget-skeleton__nested-item">
					<div class="intranet-widget-skeleton__cube intranet-widget-skeleton-column-split-item__cube"></div>
					<div class="intranet-widget-skeleton__line intranet-widget-skeleton-column-split-item__line"></div>
					<div class="intranet-widget-skeleton__circle intranet-widget-skeleton-column-split-item__circle"></div>
				</div>
			`;
			Dom.append(item, wrapper.querySelector('.intranet-widget-skeleton__item'));
		}

		return wrapper;
	}

	#createSplitItemSkeleton(height: number): HTMLElement
	{
		return Tag.render`
			<div class="intranet-widget-skeleton__row" aria-hidden="true">
				<div style="height: ${height}px" class="intranet-widget-skeleton__item">
					<div class="intranet-widget-skeleton__nested-item">
						<div class="intranet-widget-skeleton__circle intranet-widget-skeleton-split-item__icon"></div>
						<div class="intranet-widget-skeleton__line intranet-widget-skeleton-split-item__line"></div>
					</div>
				</div>
			</div>
		`;
	}

	#createFooterSkeleton(height: number = 6, count: number = 2): HTMLElement
	{
		let lines = '';
		for (let i = 0; i < count; i++)
		{
			lines += `<div style="height: ${height}px" class="intranet-widget-skeleton__line"></div>`;
		}

		return Tag.render`
			<div class="intranet-widget-skeleton__footer" aria-hidden="true">
				${lines}
			</div>
		`;
	}

	#createAvatarWidgetHeaderSkeleton(config: Object): HTMLElement
	{
		const wrapper = Tag.render`
			<div class="intranet-widget-skeleton-avatar__header" aria-hidden="true">
				<div class="intranet-widget-skeleton-avatar__header-info">
					<div class="intranet-widget-skeleton__circle --avatar intranet-widget-skeleton-avatar__avatar"></div>
					<div class="intranet-widget-skeleton-avatar__user-info">
						<div class="intranet-widget-skeleton-avatar__name-wrapper">
							<div class="intranet-widget-skeleton__line intranet-widget-skeleton-avatar__name"></div>
							<div class="intranet-widget-skeleton__circle intranet-widget-skeleton-avatar__status-circle"></div>
						</div>
						<div class="intranet-widget-skeleton__line intranet-widget-skeleton-avatar__department"></div>
					</div>
				</div>
			</div>
		`;

		if (config.isAdmin)
		{
			Dom.append(Tag.render`<div class="intranet-widget-skeleton__line intranet-widget-skeleton-avatar__action-button"></div>`, wrapper);
		}

		if (config.hasTimeman)
		{
			Dom.append(this.#createAvatarWidgetTimemanSkeleton(), wrapper);
		}

		if (config.toolsCount > 0)
		{
			Dom.append(this.#createAvatarWidgetToolsSkeleton(config.toolsCount), wrapper);
		}

		return wrapper;
	}

	#createAvatarWidgetTimemanSkeleton(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-widget-skeleton__line intranet-widget-skeleton-avatar__timeman">
				<div class="intranet-widget-skeleton-avatar__timeman-top">
					<div class="intranet-widget-skeleton-avatar__timeman-line1"></div>
					<div class="intranet-widget-skeleton-avatar__timeman-line2"></div>
					<div class="intranet-widget-skeleton__circle intranet-widget-skeleton-avatar__timeman-circle"></div>
					<div class="intranet-widget-skeleton-avatar__timeman-line3"></div>
				</div>
				<div class="intranet-widget-skeleton-avatar__timeman-bottom"></div>
			</div>
		`;
	}

	#createAvatarWidgetToolsSkeleton(count: number = 4): HTMLElement
	{
		const toolsWrapper = Tag.render`
			<div class="intranet-widget-skeleton-avatar__tools">
				<div class="intranet-widget-skeleton__cubes"></div>
			</div>
		`;

		const labelsWrapper = Tag.render`<div class="intranet-widget-skeleton-avatar__tools-labels"></div>`;

		for (let i = 0; i < count; i++)
		{
			const itemCube = Tag.render`<div class="intranet-widget-skeleton__cube"></div>`;
			Dom.append(itemCube, toolsWrapper.querySelector('.intranet-widget-skeleton__cubes'));

			const itemLabel = Tag.render`<div class="intranet-widget-skeleton__line intranet-widget-skeleton-avatar__tools-label"></div>`;
			Dom.append(itemLabel, labelsWrapper);
		}

		Dom.append(labelsWrapper, toolsWrapper);

		return toolsWrapper;
	}

	#createApplicationSectionSkeleton(): HTMLElement
	{
		return Tag.render`
			<div class="intranet-widget-skeleton__row" aria-hidden="true">
				<div class="intranet-widget-skeleton__item --column">
					<div class="intranet-widget-skeleton__nested-item intranet-widget-skeleton-application-section__wrapper">
						<i class="intranet-widget-skeleton-application-section__qr ui-icon-set --o-qr-code"></i>
						<div class="intranet-widget-skeleton-application-section__text">
							<div class="intranet-widget-skeleton__line intranet-widget-skeleton-application-section__title"></div>
							<div class="intranet-widget-skeleton__line intranet-widget-skeleton-application-section__button"></div>
						</div>
					</div>
					<div class="intranet-widget-skeleton__nested-item">
						<div class="intranet-widget-skeleton__line intranet-widget-skeleton-application-section__description">
							<div class="intranet-widget-skeleton-application-section__desc-line"></div>
							<div class="intranet-widget-skeleton-application-section__desc-line"></div>
						</div>
					</div>
					<div class="intranet-widget-skeleton__nested-item">
						<div class="intranet-widget-skeleton__cube intranet-widget-skeleton-application-section__nested-cube"></div>
						<div class="intranet-widget-skeleton__line intranet-widget-skeleton-application-section__nested-line"></div>
						<div class="intranet-widget-skeleton__circle intranet-widget-skeleton-application-section__nested-circle"></div>
					</div>
				</div>
			</div>
		`;
	}
}
