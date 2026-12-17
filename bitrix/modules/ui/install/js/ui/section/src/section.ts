import { Tag, Dom, Text, Type, Event, Runtime } from 'main.core';
import { type SidePanel } from 'main.sidepanel';
import { type InfoHelper } from 'ui.info-helper';

import { type Row } from './row';
import { type SeparatorRow } from './separator-row';
import { type SectionParams } from './types/sections';

export class Section
{
	title: string;
	id: string;
	content?: HTMLElement;
	isOpen: boolean;
	canCollapse: boolean;
	className: {
		titleIcon: string;
		arrowTop: string;
		arrowDown: string;
		arrowRight: string;
		bodyActive: string;
	} = {
		titleIcon: '',
		arrowTop: '--chevron-up',
		arrowDown: '--chevron-down',
		arrowRight: '--chevron-right',
		bodyActive: '--body-active ',
	};

	rowsWrapper?: HTMLElement | null;
	sectionWrapper?: HTMLElement;
	isEnable: boolean;
	bannerCode: string | null;
	singleLink: {
		href: string;
		isSidePanel: boolean;
	} = {
		href: '',
		isSidePanel: false,
	};

	constructor(params: SectionParams)
	{
		this.title = Type.isString(params.title) ? params.title : '';

		if (Type.isStringFilled(params.titleIconClasses))
		{
			this.className.titleIcon = params.titleIconClasses;
		}

		if (Type.isStringFilled(params.iconArrowDown))
		{
			this.className.arrowDown = params.iconArrowDown;
		}

		if (Type.isStringFilled(params.iconArrowTop))
		{
			this.className.arrowTop = params.iconArrowTop;
		}

		if (Type.isStringFilled(params.iconArrowRight))
		{
			this.className.arrowRight = params.iconArrowRight;
		}

		if (Type.isStringFilled(params.bodyActive))
		{
			this.className.bodyActive += params.bodyActive;
		}

		this.isOpen = Type.isBoolean(params.isOpen) ? params.isOpen : true;
		this.isEnable = Type.isBoolean(params.isEnable) ? params.isEnable : true;
		this.canCollapse = params.canCollapse !== false;
		this.id = Type.isNil(params.id) ? `section_${Text.getRandom(8)}` : params.id;
		this.bannerCode = Type.isStringFilled(params.bannerCode) ? params.bannerCode : null;

		if (params.singleLink)
		{
			if (Type.isStringFilled(params.singleLink.href))
			{
				this.singleLink.href = params.singleLink.href;
			}

			if (Type.isBoolean(params.singleLink.isSidePanel))
			{
				this.singleLink.isSidePanel = params.singleLink.isSidePanel;
			}
		}
	}

	render(): HTMLElement
	{
		if (this.content)
		{
			return this.content;
		}

		this.content = this.getContent();
		const triggerElements = this.content.querySelectorAll('.ui-section__header');
		const elementList = [...triggerElements];

		if (this.canCollapse && !this.singleLink.href)
		{
			for (const element of elementList)
			{
				if (Type.isElementNode(element))
				{
					Event.bind(element, 'click', () => {
						this.toggle();
					});
				}
			}
		}
		else if (this.singleLink.href)
		{
			for (const element of elementList)
			{
				if (Type.isElementNode(element))
				{
					Event.bind(element, 'click', () => {
						if (this.singleLink.isSidePanel)
						{
							void this.#openSidePanel(this.singleLink.href);
						}
						else
						{
							window.open(this.singleLink.href, '_blank');
						}
					});
				}
			}
		}

		return this.content;
	}

	async #openSidePanel(url: string): Promise<void>
	{
		const extension = await Runtime.loadExtension('main.sidepanel') as unknown as {
			SidePanel: typeof SidePanel,
		};
		extension.SidePanel.Instance.open(url);
	}

	getId(): string
	{
		return this.id;
	}

	toggle(open?: boolean | null, withAnimation: boolean = true): void
	{
		const container = this.render();
		const iconNode = container.querySelector('.ui-section__collapse-icon');
		this.isOpen = open === true || open === false ? open : !this.isOpen;

		const innerContainer = container.querySelector('.ui-section__section-body_inner');

		Dom.removeClass(innerContainer, 'ui-section__section-toggle-animation');
		if (withAnimation !== false)
		{
			Dom.addClass(innerContainer, 'ui-section__section-toggle-animation');
		}

		if (this.isOpen)
		{
			Dom.removeClass(iconNode, this.className.arrowDown);
			Dom.addClass(iconNode, this.className.arrowTop);
			Dom.addClass(container, this.className.bodyActive);
		}
		else
		{
			Dom.addClass(iconNode, this.className.arrowDown);
			Dom.removeClass(iconNode, this.className.arrowTop);
			Dom.removeClass(container, this.className.bodyActive);
		}
	}

	getContent(): HTMLElement
	{
		if (this.sectionWrapper)
		{
			return this.sectionWrapper;
		}

		const wrapperClasses = [
			this.isOpen ? this.className.bodyActive : '',
			this.canCollapse || this.singleLink.href ? 'clickable' : '',
		].join(' ');
		const hiddenClass = this.title ? '' : '--hidden';

		const wrapper: HTMLElement = Tag.render`
			<div id="${this.id}" class="ui-section__wrapper ${wrapperClasses}">
				<div class="ui-section__header ${hiddenClass}">
					<span class="ui-section__title-icon ${this.className.titleIcon}"></span>
					<span class="ui-section__title">${this.title}</span>
					${this.isEnable ? '' : this.renderLockElement()}
					${this.singleLink.href ? this.#linkIconRender() : this.#collapseIconRender()}
				</div>
				<div class="ui-section__separator ${hiddenClass}"></div>
				<div class="ui-section__content ui-section__section-body_inner">
					<div class="ui-section__section-section-body_container">
						<div class="ui-section__row_box"></div>
					</div>
				</div>
			</div>
		`;
		this.sectionWrapper = wrapper;

		return wrapper;
	}

	#linkIconRender(): HTMLElement
	{
		return Tag.render`
			<span class="ui-section__collapse-icon clickable ui-icon-set ${this.className.arrowRight}"></span>
		`;
	}

	#collapseIconRender(): HTMLElement
	{
		if (this.canCollapse)
		{
			const arrowClass = this.isOpen ? this.className.arrowTop : this.className.arrowDown;

			return Tag.render`<span class="ui-section__collapse-icon clickable ui-icon-set ${arrowClass}"></span>`;
		}

		return Tag.render`<span class="ui-section__collapse-icon"></span>`;
	}

	#getRowsWrapper(): HTMLElement | null
	{
		if (this.rowsWrapper)
		{
			return this.rowsWrapper;
		}

		this.rowsWrapper = this.render().querySelector<HTMLElement>('.ui-section__row_box');

		return this.rowsWrapper;
	}

	addRows(rows: Array<Row | SeparatorRow>): void
	{
		rows.forEach((item) => {
			this.append(item.render());
		});
	}

	addRow(row: Row | SeparatorRow): void
	{
		this.append(row.render());
	}

	append(content: HTMLElement): void
	{
		Dom.append(content, this.#getRowsWrapper());
	}

	prepend(content: HTMLElement): void
	{
		Dom.prepend(content, this.#getRowsWrapper());
	}

	renderTo(targetNode: HTMLElement): HTMLElement
	{
		if (!Type.isDomNode(targetNode))
		{
			throw new Error('Target node must be HTMLElement');
		}

		const node = this.render();
		Dom.append(node, targetNode);

		return node;
	}

	getBannerCode(): string | null
	{
		return this.bannerCode;
	}

	showBanner(): void
	{
		const bannerCode = this.getBannerCode();
		if (bannerCode)
		{
			void (Runtime.loadExtension('ui.info-helper') as unknown as Promise<{ InfoHelper: typeof InfoHelper }>)
				.then((extension: { InfoHelper: typeof InfoHelper }): void => {
					extension.InfoHelper.show(bannerCode);
				});
		}
	}

	renderLockElement(): HTMLElement
	{
		const lockElement = Tag.render`
			<span
				class="ui-section__title-icon ui-icon-set --lock field-has-lock"
				onclick="event.stopPropagation()"
			></span>
		`;

		Event.bind(lockElement, 'click', () => {
			this.showBanner();
		});

		return lockElement;
	}
}
