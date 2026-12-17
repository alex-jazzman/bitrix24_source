import { AddingPopup } from 'crm.activity.adding-popup';
import { Badge } from 'crm.badge';
import { Restriction } from 'crm.kanban.restriction';
import { Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Menu, MenuManager, Popup, PopupManager } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { LiveAnnouncer } from 'ui.a11y';
import { Icon, Main } from 'ui.icon-set.api.core';
import { Label, LabelStyle } from 'ui.system.label';
import 'ui.hint';
import 'ui.icon-set.main';
import 'crm_activity_planner';
import 'main.kanban';
import { OtherContacts } from './related-field/other-contacts';
import { RelatedFieldRow } from './related-field/related-field-row';
import { ViewMode } from './viewmode';

// One decoder for the whole module: it is only ever written to and read back, so
// a card does not need its own. Creating an element per call was measurable on a
// board redraw, where the name of every card is built.
let entityDecoder = null;
const POPUP_ANGLE_HALF_WIDTH = 17;

/**
 * Reads an html-formatted string back as plain text. A textarea is parsed as raw
 * text, so the browser decodes every entity without building any element from
 * the string.
 *
 * The result is no longer escaped: it belongs in a text or an attribute context
 * (textContent, setAttribute, a live region) and must never be interpolated into
 * markup. Every getter built on top of this one says so in its name.
 *
 * @param {string} html
 * @returns {string}
 */
function decodeEntities(html)
{
	if (entityDecoder === null)
	{
		entityDecoder = Dom.create('textarea');
	}

	entityDecoder.innerHTML = html;

	return entityDecoder.value;
}

/**
 *
 * @param options
 * @extends {BX.Kanban.Item}
 */
export class Item extends BX.Kanban.Item
{
	static messages = {};

	// BX.Pull.QueueManager holds an event for 5000 ms before it reaches the grid
	// (pull/install/js/pull/queuemanager/src/queue.js), and the echo of the move itself reaches the
	// queue with a delay of its own, so the mark of the undo has to outlive both with a margin
	static RESTORED_FROM_DROP_ZONE_TTL = 10000;

	/** @var {BX.CRM.Kanban.Grid} */
	grid = null;
	container = null;
	timer = null;
	popupTooltip = null;
	fieldHintPopup = null;
	fieldHintPopupCloseTimeout = null;
	plannerCurrent = null;
	fieldsWrapper = null;
	otherContactsFields = [];
	badgesWrapper = null;
	footerWrapper = null;
	clientName = null;
	clientNameItems = [];
	useAnimation = false;
	isAnimationInProgress = false;
	changedInPullRequest = false;
	columnChangedInPullRequest = false;
	capturedStages = null;
	stageChangedOutsideCapture = false;
	settlingFromDropZoneStage = null;
	reloadAfterSettlingFromDropZone = false;
	restoredFromDropZoneStage = null;
	restoredFromDropZoneTimeout = null;
	movePromise = null;
	moveTargetColumn = null;
	notChangeTotal = false;
	activityAddingPopup = null;
	ufTooltipNodes = [];
	lastPosition = {
		columnId: null,
		targetId: null,
	};
	checkedState = false;

	constructor(options)
	{
		super(options);
	}

	dispose()
	{
		this.hideFieldHint();
		this.destroyOtherContactsFields();
		super['dispose']();
	}

	/**
	 * Selection flag of the card. Both the grid and the card itself assign it
	 * directly, so it is an accessor that keeps the selection state readable for
	 * assistive tech.
	 *
	 * @returns {boolean}
	 */
	get checked()
	{
		return this.checkedState;
	}

	set checked(value)
	{
		this.checkedState = Boolean(value);

		// The name reports the selection state, and selection is changed both by
		// the mouse and from the keyboard without redrawing the card. Before the
		// layout is built there is no node to name yet.
		if (this.container)
		{
			this.refreshAriaLabel();
		}
	}

	refreshAriaLabel()
	{
		const refreshAriaLabel = BX.Kanban.Item.prototype.refreshAriaLabel;
		if (Type.isFunction(refreshAriaLabel))
		{
			refreshAriaLabel.call(this);
		}
	}

	setOptions(options)
	{
		if (!options)
		{
			return;
		}

		super.setOptions(options);

		this.useAnimation = Type.isBoolean(options.useAnimation) ? options.useAnimation : false;
	}

	setDataKey(key, val)
	{
		const data = this.getData();
		data[key] = val;
		this.setData(data);
	}

	getDataKey(key)
	{
		const data = this.getData();

		return data[key];
	}

	switchClass(el, className, mode)
	{
		if (mode)
		{
			Dom.addClass(el, className);
		}
		else
		{
			Dom.removeClass(el, className);
		}
	}

	switchVisible(element, mode)
	{
		if (mode)
		{
			Dom.style(element, { display: '' });
		}
		else
		{
			Dom.style(element, { display: 'none' });
		}
	}

	getLastPosition()
	{
		return this.lastPosition;
	}

	setLastPosition()
	{
		const column = this.getColumn();
		const sibling = column.getNextItemSibling(this);

		this.lastPosition = {
			columnId: column.getId(),
			targetId: sibling ? sibling.getId() : 0,
		};
	}

	getBodyContainer()
	{
		if (!this.layout.bodyContainer)
		{
			this.layout.bodyContainer = Tag.render`<div class="main-kanban-item-wrapper"></div>`;
		}

		return this.layout.bodyContainer;
	}

	/**
	 * @returns {HTMLElement}
	 */
	render()
	{
		const data = this.getData();
		const specialType = data.special_type ?? null;

		if (specialType === 'import')
		{
			return this.getPreparedStartLayout();
		}

		if (specialType === 'rest')
		{
			return this.getPreparedIndustrySolutionsLayout();
		}

		if (!this.container)
		{
			this.createLayout();
		}

		if (this.isLayoutFooterEveryRender())
		{
			this.layoutFooter();
		}

		this.setBorderColor();
		this.setLink();
		this.setPriceFormattedHtml();

		this.date.textContent = data.date;

		this.setClientName();

		if (this.planner)
		{
			this.switchPlanner();
		}

		this.prepareContactTypeElements();
		this.appendLastActivity(data);

		if (this.needRenderFields())
		{
			this.hideFieldHint();
			this.destroyOtherContactsFields();
			this.fieldsWrapper.innerHTML = null;
			this.layoutFields();
		}

		this.layoutBadges();

		// the elements the card draws by itself are refreshed above; the ones handed in by other
		// extensions are theirs to refresh, and this is the only place they learn a render happened
		BX.Event.EventEmitter.emit('BX.Crm.Kanban.Item::onAfterRender', { item: this });

		return this.container;
	}

	getPreparedStartLayout()
	{
		const layout = this.getStartLayout();
		this.emitOnSpecialItemDraw(layout);

		this.grid.ccItem = this;

		Dom.style(this.getBodyContainer(), { background: 'none' });

		return layout;
	}

	/**
	 * Gets demo block for contact center.
	 * @returns {HTMLElement}
	 */
	getStartLayout()
	{
		this.getCloseStartLayout();

		const gridData = this.getGridData();

		const mainTitle = Loc.getMessage('CRM_KANBAN_EMPTY_CARD_CT_TITLE');
		const secondTitle = Loc.getMessage(`CRM_KANBAN_EMPTY_CARD_CT_TEXT${gridData.entityType}`);
		const cardImportNode = (
			gridData.rights.canImport
				? Tag.render`
					<div>
						<div class="crm-kanban-item-contact-center-title crm-kanban-item-contact-center-title-import">
							${Loc.getMessage('CRM_KANBAN_EMPTY_CARD_IMPORT_MSGVER_1')}
						</div>
					</div>
				`
				: null
		);

		return Tag.render`
			<div class="crm-kanban-item-contact-center">
				<div class="crm-kanban-sidepanel" data-url="contact_center">
					${this.getCloseStartLayout()}
					<div class="crm-kanban-item-contact-center-title">
						<div class="crm-kanban-item-contact-center-title-item">${mainTitle}</div>
						<div class="crm-kanban-item-contact-center-title-item">${secondTitle}</div>
					</div>
					<div class="crm-kanban-item-contact-center-action">
						<div class="crm-kanban-item-contact-center-action-section">
							<a
								href="#"
								data-url="ol_chat"
								class="crm-kanban-sidepanel crm-kanban-item-contact-center-action-item crm-kanban-item-contact-center-action-item-chat"
							>
								${Loc.getMessage('CRM_KANBAN_EMPTY_CARD_CT_CHAT')}
							</a>
							<a
								href="#"
								data-url="ol_forms"
								class="crm-kanban-sidepanel crm-kanban-item-contact-center-action-item crm-kanban-item-contact-center-action-item-crm-forms"
							>
								${Loc.getMessage('CRM_KANBAN_EMPTY_CARD_CT_FORMS')}
							</a>
							<a
								href="#"
								data-url="ol_viber"
								class="crm-kanban-sidepanel crm-kanban-item-contact-center-action-item crm-kanban-item-contact-center-action-item-viber"
							>
								Viber
							</a>
						</div>
						<div class="crm-kanban-item-contact-center-action-section">
							<a
								href="#"
								data-url="telephony"
								class="crm-kanban-sidepanel crm-kanban-item-contact-center-action-item crm-kanban-item-contact-center-action-item-call"
							>
								${Loc.getMessage('CRM_KANBAN_EMPTY_CARD_CT_PHONES')}
							</a>
							<a
								href="#"
								data-url="email"
								class="crm-kanban-sidepanel crm-kanban-item-contact-center-action-item crm-kanban-item-contact-center-action-item-mail"
							>
								${Loc.getMessage('CRM_KANBAN_EMPTY_CARD_CT_EMAIL')}
							</a>
							<a
								href="#"
								data-url="ol_telegram"
								class="crm-kanban-sidepanel crm-kanban-item-contact-center-action-item crm-kanban-item-contact-center-action-item-telegram"
							>
								Telegram
							</a>
						</div>
					</div>
				</div>
				${cardImportNode}
			</div>
		`;
	}

	getPreparedIndustrySolutionsLayout()
	{
		const layout = this.getIndustrySolutionsLayout();
		this.emitOnSpecialItemDraw(layout);

		this.grid.restItem = this;

		return layout;
	}

	/**
	 * Gets REST block.
	 * @returns {Element}
	 */
	getIndustrySolutionsLayout()
	{
		const importList = [
			'CRM_KANBAN_REST_DEMO_FILE_IMPORT',
			'CRM_KANBAN_REST_DEMO_FILE_EXPORT',
			'CRM_KANBAN_REST_DEMO_CRM_MIGRATION',
			'CRM_KANBAN_REST_DEMO_MARKET_2_MSGVER_1',
			'CRM_KANBAN_REST_DEMO_PUBLICATION_2_MSGVER_1',
		];

		const importListNode = document.createDocumentFragment();
		importList.forEach((code, index) => {
			const className = `crm-kanban-item-industry-list-item crm-kanban-item-industry-list-item-${(index + 1)}`;
			const text = Loc.getMessage(code);
			const element = Tag.render`
				<div class="${className}">
					<div class="crm-kanban-item-industry-list-item-img"></div>
					<div class="crm-kanban-item-industry-list-item-text">${text}</div>
				</div>
			`;
			Dom.append(element, importListNode);
		});

		const closeButton = Tag.render`
			<div
				class="crm-kanban-item-industry-close"
				data-testid="crm-kanban-item-industry-close-btn"
				onclick="${this.onIndustryCloseButtonClick.bind(this)}"
			></div>
		`;
		this.makeCardActionAccessible(closeButton, Loc.getMessage('CRM_KANBAN_ITEM_INDUSTRY_CLOSE_ARIA_LABEL'));

		return Tag.render`
			<div class="crm-kanban-item-industry">
				<div class="crm-kanban-item-industry-title">
					${Loc.getMessage('CRM_KANBAN_REST_DEMO_MARKET_SECTOR')}
				</div>
				<div class="crm-kanban-item-industry-list">
					${importListNode}
				</div>
				<span class="ui-btn ui-btn-sm ui-btn-primary ui-btn-round crm-kanban-sidepanel" data-url="rest_demo">
					${Loc.getMessage('CRM_KANBAN_REST_DEMO_SETUP')}
				</span>
				${closeButton}
			</div>
		`;
	}

	onIndustryCloseButtonClick(event)
	{
		event.stopPropagation(event);

		this.getGrid().toggleRest();

		this.getGrid().registerAnalyticsSpecialItemCloseEvent(
			this,
			BX.Crm.Integration.Analytics.Dictionary.SUB_SECTION_KANBAN,
			BX.Crm.Integration.Analytics.Dictionary.ELEMENT_CLOSE_BUTTON,
			BX.Crm.Integration.Analytics.Dictionary.TYPE_ITEM_INDUSTRY,
		);
	}

	emitOnSpecialItemDraw(layout)
	{
		BX.onCustomEvent('Crm.Kanban.Grid:onSpecialItemDraw', [this, layout]);
	}

	setBorderColor()
	{
		const color = this.getColumn().getColor();
		const rgb = BX.util.hex2rgb(color);
		const rgba = `rgba(${rgb.r},${rgb.g},${rgb.b},.7)`;

		Dom.style(this.container, { '--crm-kanban-item-color': rgba });
	}

	setLink()
	{
		const data = this.getData();

		let linkHtml = this.clipTitle(data.name);
		if (data.isAutomationDebugItem)
		{
			const debugTitle = Loc.getMessage('CRM_KANBAN_ITEM_DEBUG_TITLE_MSGVER_1');
			linkHtml = `<span class="crm-kanban-debug-item-label">${debugTitle}</span> ${linkHtml}`;
		}

		this.link.innerHTML = linkHtml;

		Dom.attr(this.link, { href: data.link });
	}

	setPriceFormattedHtml()
	{
		const data = this.getData();

		if (this.totalPrice)
		{
			this.totalPrice.innerHTML = data.price_formatted;
		}
	}

	/**
	 * Accessible name of the card. Overridable name hook: title, amount,
	 * client, stage and selection state, so a screen reader announces a
	 * meaningful card name even when the visible title is clipped. Parts that are
	 * empty are skipped.
	 *
	 * @returns {string}
	 */
	getItemAriaLabel()
	{
		const data = this.getData();

		// Placeholder cards (contact center, industry solutions) hold no entity:
		// an entity name would misname them, so they keep the name their own
		// content gives them.
		if (data.special_type)
		{
			return '';
		}

		const parts = [];

		const name = this.getUnescapedName();
		if (name !== '')
		{
			parts.push(Loc.getMessage('CRM_KANBAN_ITEM_ARIA_LABEL_NAME', { '#NAME#': name }));
		}

		const amount = this.getUnescapedAmount();
		if (amount !== '')
		{
			parts.push(amount);
		}

		const client = this.getUnescapedClientName();
		if (client !== '')
		{
			parts.push(Loc.getMessage('CRM_KANBAN_ITEM_ARIA_LABEL_CLIENT', { '#CLIENT#': client }));
		}

		const stage = this.getColumn()?.getName() ?? '';
		if (stage !== '')
		{
			parts.push(Loc.getMessage('CRM_KANBAN_ITEM_ARIA_LABEL_STAGE', { '#STAGE#': stage }));
		}

		if (this.checked)
		{
			parts.push(Loc.getMessage('CRM_KANBAN_ITEM_ARIA_LABEL_SELECTED'));
		}

		return parts.join(', ');
	}

	/**
	 * The card is opened through its title link, so that link is the interactive
	 * node of the card: it takes the board focus and the accessible name, while
	 * the card container stays a plain list item. Placeholder cards (contact
	 * center, industry solutions) have no link and keep focus on the container,
	 * and so do cards whose field set hides the title.
	 *
	 * @returns {HTMLElement}
	 */
	getFocusableNode()
	{
		return this.isTitleLinkDisplayed() ? this.link : super.getFocusableNode();
	}

	/**
	 * The title link is rendered hidden when the card shows a configured set of
	 * fields and is shown back only when that set contains the title, so it is
	 * not always displayed. A node with display: none takes neither focus nor an
	 * accessible name, so the card falls back to its container then.
	 *
	 * @returns {boolean}
	 */
	isTitleLinkDisplayed()
	{
		if (!Type.isDomNode(this.link))
		{
			return false;
		}

		// Only the inline style is read, never the computed one. The link is hidden
		// and shown through inline display alone: createTitleLink() writes
		// display: none for a card with a configured field set, and layoutField()
		// shows it back through switchVisible(); no stylesheet sets display for the
		// title link. A computed style read here would be a read right after the
		// card was written to and would force a synchronous layout of the board on
		// every update in place.
		return this.link.style.display !== 'none';
	}

	/**
	 * Title of the item as text, suitable for a11y names. The server sends it
	 * html-encoded (`Smith &amp; Sons`), so a title that has to be heard is
	 * decoded back.
	 *
	 * The result is not escaped: text and attribute contexts only, never markup.
	 *
	 * @returns {string}
	 */
	getUnescapedName()
	{
		const name = String(this.getData().name ?? '');

		return name === '' ? '' : decodeEntities(name);
	}

	/**
	 * Formatted amount as text (markup stripped), suitable for a11y names.
	 *
	 * The result is not escaped: text and attribute contexts only, never markup.
	 *
	 * @returns {string}
	 */
	getUnescapedAmount()
	{
		const formatted = String(this.getData().price_formatted ?? '').replace(/<[^>]*>/g, '');

		// The server formats the amount as html: the thousands separator and the
		// currency sign come as entities (`15&nbsp;000 &#8381;`), and an accessible
		// name has to carry text, not markup.
		return decodeEntities(formatted).trim();
	}

	/**
	 * Client display name as text (contact and/or company). Both names come from
	 * the server html-encoded, the same way the title does.
	 *
	 * The result is not escaped: text and attribute contexts only, never markup.
	 *
	 * @returns {string}
	 */
	getUnescapedClientName()
	{
		const data = this.getData();

		const client = [data.contactName, data.companyName]
			.filter((name) => Type.isStringFilled(name))
			.join(', ')
		;

		return client === '' ? '' : decodeEntities(client);
	}

	/**
	 * Add <span> for last word in title.
	 * @param {String} fullTitle
	 * @returns {String}
	 */
	clipTitle(fullTitle)
	{
		const separator = ' ';
		const arrTitle = fullTitle.split(separator);
		const lastWordIndex = arrTitle.length - 1;
		const lastWord = `<span>${arrTitle[lastWordIndex]}</span>`;

		arrTitle.splice(lastWordIndex);

		return `${arrTitle.join(separator)}${separator}${lastWord}`;
	}

	setClientName()
	{
		const data = this.getData();
		const gridData = this.getGridData();

		this.clientNameItems = [];
		if (
			this.getContactId()
			&& data.contactName
			&& gridData.customFields.includes('CLIENT')
		)
		{
			this.clientNameItems.push(data.contactTooltip);
		}

		if (
			this.getCompanyId()
			&& data.companyName
			&& gridData.customFields.includes('CLIENT')
		)
		{
			this.clientNameItems.push(data.companyTooltip);
		}

		if (Type.isArrayFilled(this.clientNameItems))
		{
			this.clientName.innerHTML = '';
			this.clientNameItems.forEach((clientNameItem) => {
				if (!clientNameItem.includes('data-mini-card="true"'))
				{
					return;
				}

				const element = Tag.render`${clientNameItem}`;

				const entityTypeId = Number(element.dataset.entityTypeId);
				const entityId = Number(element.dataset.entityId);

				Runtime
					.loadExtension('crm.mini-card')
					.then(({ EntityMiniCard }) => {
						new BX.Crm.EntityMiniCard({
							bindElement: element,
							entityTypeId,
							entityId,
						});
					})
				;

				Dom.append(element, this.clientName);
			});

			this.switchVisible(this.clientName, true);
		}
		else
		{
			this.switchVisible(this.clientName, false);
		}
	}

	prepareContactTypeElements()
	{
		const data = this.getData();

		const contactTypes = [
			'Phone',
			'Email',
			'Im',
		];

		contactTypes.forEach((type) => {
			const contactType = `contact${type}`;
			Event.unbindAll(this[contactType]);

			const disabledClass = `crm-kanban-item-contact-${type.toLowerCase()}-disabled`;

			if (data[type.toLowerCase()])
			{
				Event.bind(this[contactType], 'click', (event) => {
					this.clickContact(type.toLowerCase(), event.target);
				});
				this.switchClass(this[contactType], disabledClass, false);

				return;
			}

			Event.bind(
				this[contactType],
				'mouseover',
				({ target }) => {
					const dataType = Dom.attr(target, 'data-type');
					this.showTooltip(Loc.getMessage(`CRM_KANBAN_NO_${dataType.toUpperCase()}`), target);
				},
			);
			Event.bind(this[contactType], 'mouseout', this.hideTooltip.bind(this));

			this.switchClass(this[contactType], disabledClass, true);
		});
	}

	appendLastActivity(data)
	{
		if (!this.isShowLastActivityTime() && !this.isShowLastActivityUser())
		{
			return;
		}

		if (this.isShowLastActivityTime())
		{
			Dom.clean(this.lastActivityTime);
		}
		else
		{
			Dom.remove(this.lastActivityTime);
		}

		if (this.isShowLastActivityUser())
		{
			Dom.clean(this.lastActivityBy);
		}
		else
		{
			Dom.remove(this.lastActivityBy);
		}

		const lastActivity = data.lastActivity;
		if (
			!Type.isPlainObject(lastActivity)
			|| !Restriction.Instance.isLastActivityInfoInKanbanItemAvailable()
		)
		{
			return;
		}

		if (this.isShowLastActivityTime())
		{
			this.appendLastActivityTime(lastActivity);
		}

		if (this.isShowLastActivityUser())
		{
			this.appendLastActivityUser(lastActivity);
		}
	}

	appendLastActivityTime(lastActivity)
	{
		// server converts timezone to user before send
		const timestampInUserTimezone = Text.toInteger(lastActivity.timestamp);
		if (timestampInUserTimezone <= 0)
		{
			return;
		}

		const utcTimestamp = timestampInUserTimezone - BX.Main.Timezone.Offset.USER_TO_SERVER;

		const timeInUserTimezone = BX.Main.Timezone.UserTime.getDate(utcTimestamp);
		const userNow = BX.Main.Timezone.UserTime.getDate();

		const secondsAgo = (userNow.getTime() - timeInUserTimezone.getTime()) / 1000;

		const ago = (
			secondsAgo <= 60
				? Text.encode(Loc.getMessage('CRM_KANBAN_JUST_NOW'))
				: this.getFormattedLastActiveDateTime(timeInUserTimezone, userNow)
		);

		const timeAgo = Tag.render`
			<span class="crm-kanban-item-last-activity-time-ago">${ago}</span>
		`;

		Dom.append(timeAgo, this.lastActivityTime);
	}

	appendLastActivityUser(lastActivity)
	{
		const lastActivityBy = this.getUserConfigById(lastActivity?.user?.id) ?? lastActivity.user;
		if (!Type.isPlainObject(lastActivityBy))
		{
			return;
		}

		let pictureStyle = '';
		if (Type.isStringFilled(lastActivityBy.picture))
		{
			const pictureUrl = new BX.Uri(lastActivityBy.picture);
			const backgroundUrl = encodeURI(Text.encode(pictureUrl.toString()));

			pictureStyle = `style="background-image: url('${backgroundUrl}')"`;
		}

		const hasLink = (
			Type.isStringFilled(lastActivityBy.link)
			&& lastActivityBy.link.startsWith('/')
		);
		const href = (hasLink ? lastActivityBy.link : '#');

		const userPic = Tag.render`
			<a
				class="crm-kanban-item-last-activity-by-userpic"
				href="${Text.encode(href)}"
			 	bx-tooltip-user-id="${Text.toInteger(lastActivityBy.id)}"
			 	bx-tooltip-context="b24"
				${pictureStyle}
			></a>
		`;

		Dom.append(userPic, this.lastActivityBy);
	}

	isShowLastActivityTime()
	{
		return Boolean(this.grid.data.itemsConfig?.showLastActivityTime ?? true);
	}

	isShowLastActivityUser()
	{
		return Boolean(this.grid.data.itemsConfig?.showLastActivityUserAvatar ?? true);
	}

	getUserConfigById(id)
	{
		const gridData = this.getGridData();

		if (!Type.isArrayFilled(gridData.itemsConfig?.users))
		{
			return null;
		}

		return gridData.itemsConfig?.users.find((user) => {
			return Number(user.id) === Number(id);
		}) ?? null;
	}

	getFormattedLastActiveDateTime(lastActivityTimeInUserTimezone, userNow)
	{
		const isCurrentYear = lastActivityTimeInUserTimezone.getFullYear() === (new Date()).getFullYear();
		const defaultFormat = (
			isCurrentYear
				? DateTimeFormat.getFormat('DAY_SHORT_MONTH_FORMAT')
				: DateTimeFormat.getFormat('MEDIUM_DATE_FORMAT')
		);

		let shortTimeFormat = DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
		shortTimeFormat = shortTimeFormat.replace(/\b(a)\b/, 'A'); // for uppercase AM/PM markers: h:i a => h:i A

		const formattedDateTime = DateTimeFormat.format(
			[
				['i', 'idiff'],
				['yesterday', `yesterday, ${shortTimeFormat}`],
				['today', `today ${shortTimeFormat}`],
				['-', defaultFormat],
			],
			lastActivityTimeInUserTimezone,
			userNow,
		);

		return formattedDateTime
			.replaceAll('\\', '')
			.replaceAll(/(^|\s)(.)/g, (firstLetter) => firstLetter.toLocaleUpperCase())
		;
	}

	needRenderFields()
	{
		const wrapperCreated = Boolean(this.fieldsWrapper);
		const itemHasFields = Boolean(this.getData().fields);

		return Boolean(wrapperCreated && itemHasFields);
	}

	getItemFields()
	{
		if (!this.fieldsWrapper)
		{
			this.fieldsWrapper = BX.create('div', {
				props: {
					className: 'crm-kanban-item-fields',
				},
			});

			if (this.getGrid().getTypeInfoParam('useRequiredVisibleFields'))
			{
				this.switchVisible(this.link, true);
				this.switchVisible(this.date, true);
				this.switchVisible(this.clientName, true);
				if (this.total)
				{
					this.switchVisible(this.total, true);
				}

				return this.fieldsWrapper;
			}
			this.layoutFields();
		}

		return this.fieldsWrapper;
	}

	layoutFields()
	{
		if (!this.fieldsWrapper)
		{
			return;
		}

		this.data.fields.forEach((field) => {
			this.layoutField(field);
		});
	}

	layoutField(field)
	{
		const code = field.code;

		if (code === 'TITLE')
		{
			this.switchVisible(this.link, true);

			return;
		}

		if (code === 'DATE_CREATE')
		{
			this.switchVisible(this.date, true);

			return;
		}

		if (code === 'CLIENT')
		{
			this.switchVisible(this.clientName, true);

			return;
		}

		if (code === 'OPPORTUNITY' || code === 'PRICE')
		{
			if (this.total)
			{
				this.switchVisible(this.total, true);
			}

			return;
		}

		if (this.layoutRelatedEntityField(field))
		{
			return;
		}

		const fieldConfig = this.getFieldConfig(field);
		if (!fieldConfig)
		{
			return;
		}

		let titleIcon = null;
		if (Type.isObject(fieldConfig.icon) && Type.isStringFilled(fieldConfig.icon.url))
		{
			titleIcon = Tag.render`
				<div class="crm-kanban-item-fields-item-title-icon">
					<img 
						src="${encodeURI(fieldConfig.icon.url)}"
						title="${Text.encode(fieldConfig.icon.title ?? '')}"
						alt=""
					>
				</div>
			`;
		}

		const titleText = Tag.render`<div class="crm-kanban-item-fields-item-title-text"></div>`;
		titleText.innerHTML = fieldConfig.title;

		let titleTooltip = null;
		const tooltipText = fieldConfig?.helpMessage ?? '';
		if (tooltipText && this.getGrid().shouldShowTooltips())
		{
			titleTooltip = this.createFieldHintNode(tooltipText);

			this.ufTooltipNodes.push(titleTooltip);
		}

		const titleTextWrapper = Tag.render`
			<div class="crm-kanban-item-fields-item-title-wrapper">
				${titleIcon}
				${titleText}
				${titleTooltip}
			</div>
		`;

		const fieldParamsData = { ...field, ...fieldConfig };
		if (Type.isBoolean(field.html))
		{
			fieldParamsData.html = field.html;
		}

		const fieldsElement = Dom.create('div', this.getFieldParams(fieldParamsData));

		if (['text', 'string', 'rich_text'].includes(fieldConfig.type))
		{
			this.addTextExpander(fieldsElement);
		}

		if (code === 'COMMENTS' && Type.isStringFilled(this.getGrid().getData().copilotName))
		{
			const copilot = `${this.getGrid().getData().copilotName}`;
			const escapedCopilot = BX.util.escapeRegExp(copilot);
			const regex = new RegExp(`(^|<br>)${escapedCopilot}`, 'gim');

			const valueElements = fieldsElement.querySelectorAll('p');

			valueElements.forEach(valueElement => {
				valueElement.innerHTML = valueElement.innerHTML.replaceAll(
					regex,
					match => match.replace(copilot, `<span class="crm-kanban-bitrix-gpt-gradient">${copilot}</span>`),
				);
			});
		}

		const fieldsItem = Tag.render`
			<div class="crm-kanban-item-fields-item">
				<div class="crm-kanban-item-fields-item-title">
					${titleTextWrapper}
				</div>
				${fieldsElement}
			</div>
		`;

		Dom.append(fieldsItem, this.fieldsWrapper);
	}

	/**
	 * Draws a field of a related entity (a related field or "More contacts").
	 *
	 * @returns {boolean} whether the field is one of them and has been drawn
	 */
	layoutRelatedEntityField(field)
	{
		if (Type.isPlainObject(field.related))
		{
			this.layoutRelatedField(field);

			return true;
		}

		if (Type.isPlainObject(field.otherContacts))
		{
			this.layoutOtherContactsField(field);

			return true;
		}

		return false;
	}

	layoutRelatedField(field)
	{
		const row = (new RelatedFieldRow({
			field,
			icon: this.getFieldConfig(field)?.icon,
			onChannelClick: this.clickContactItem.bind(this),
		})).render();

		Dom.append(row, this.fieldsWrapper);
	}

	destroyOtherContactsFields()
	{
		this.otherContactsFields.forEach((contacts) => contacts.destroy());
		this.otherContactsFields = [];
	}

	layoutOtherContactsField(field)
	{
		const contacts = new OtherContacts({
			data: field.otherContacts,
			showHint: this.showFieldHint.bind(this),
			hideHint: this.scheduleHideFieldHint.bind(this),
		});
		this.otherContactsFields.push(contacts);
		const fieldsItem = contacts.render();

		const title = Type.isStringFilled(field.title)
			? field.title
			: Loc.getMessage('CRM_KANBAN_ITEM_OTHER_CONTACTS_TITLE')
		;
		const titleId = `crm-kanban-item-other-contacts-title-${Text.getRandom().toLowerCase()}`;
		const titleText = Tag.render`<div class="crm-kanban-item-fields-item-title-text" id="${titleId}"></div>`;
		titleText.textContent = title;
		Dom.attr(fieldsItem, {
			role: 'group',
			'aria-labelledby': titleId,
		});

		Dom.prepend(
			Tag.render`
				<div class="crm-kanban-item-fields-item-title">
					<div class="crm-kanban-item-fields-item-title-wrapper">
						${titleText}
					</div>
				</div>
			`,
			fieldsItem,
		);

		Dom.append(fieldsItem, this.fieldsWrapper);
	}

	createFieldHintNode(tooltipText)
	{
		const titleTooltip = Tag.render`<span
			class="crm-kanban-item-fields-item-title-tooltip ui-hint --hidden"
			data-testid="crm-kanban-item-field-hint"
		></span>`;
		const iconElement = new Icon({ icon: Main.HELP }).render();
		Dom.addClass(iconElement, 'ui-hint-icon');
		Dom.append(iconElement, titleTooltip);

		Event.bind(titleTooltip, 'mouseenter', () => this.showFieldHint(tooltipText, titleTooltip));
		Event.bind(titleTooltip, 'mouseleave', () => this.scheduleHideFieldHint());

		return titleTooltip;
	}

	showFieldHint(tooltipText, target)
	{
		this.clearFieldHintCloseTimeout();
		this.hideFieldHint();

		const content = Tag.render`<div class="ui-hint-content"></div>`;
		content.innerHTML = Text.encode(tooltipText).trim().replaceAll(/\r?\n/g, '<br>');

		this.fieldHintPopup = new Popup(`crm-kanban-field-hint-${this.id}`, target, {
			content,
			className: 'ui-hint-popup',
			targetContainer: document.body,
			darkMode: true,
			focusTrap: false,
			animation: 'fading-slide',
			angle: true,
			autoHide: true,
			closeByEsc: true,
		});

		this.fieldHintPopup.show();
		const popupContainer = this.fieldHintPopup.getPopupContainer();
		Dom.addClass(popupContainer, 'ui-hint-popup-interactivity');
		popupContainer.setAttribute('data-testid', 'crm-kanban-item-field-hint-popup');
		Event.bind(popupContainer, 'mouseenter', () => this.clearFieldHintCloseTimeout());
		Event.bind(popupContainer, 'mouseleave', () => this.scheduleHideFieldHint());
		this.adjustFieldHintAngle(target);
	}

	adjustFieldHintAngle(target)
	{
		setTimeout(() => {
			if (!this.fieldHintPopup || !Type.isDomNode(target))
			{
				return;
			}

			const angle = this.fieldHintPopup.angle;
			const popupContainer = this.fieldHintPopup.getPopupContainer();
			if (!angle?.element || !Type.isDomNode(popupContainer))
			{
				return;
			}

			const targetRect = target.getBoundingClientRect();
			const popupRect = popupContainer.getBoundingClientRect();
			let offset = targetRect.left + targetRect.width / 2 - popupRect.left - POPUP_ANGLE_HALF_WIDTH;
			const range = this.getFieldHintAngleOffsetRange(popupContainer, angle);
			let popupShift = 0;

			if (offset < range.min || offset > range.max)
			{
				popupShift = this.shiftFieldHintPopupHorizontally(popupContainer, offset, range);
			}

			if (popupShift > 0)
			{
				offset = Math.min(Math.max(offset - popupShift, range.min), range.max);
			}

			angle.offset = offset;
			if (angle.position === 'bottom')
			{
				Dom.style(angle.element, 'left', '0');
				Dom.style(angle.element, 'marginLeft', `${offset}px`);
			}
			else
			{
				Dom.style(angle.element, 'marginLeft', '0');
				Dom.style(angle.element, 'left', `${offset}px`);
			}
		}, 0);
	}

	getFieldHintAngleOffsetRange(popupContainer, angle)
	{
		const styles = getComputedStyle(popupContainer);
		const angleWidth = angle.element.offsetWidth || POPUP_ANGLE_HALF_WIDTH * 2;
		const leftRadius = parseFloat(
			angle.position === 'bottom' ? styles.borderBottomLeftRadius : styles.borderTopLeftRadius,
		);
		const rightRadius = parseFloat(
			angle.position === 'bottom' ? styles.borderBottomRightRadius : styles.borderTopRightRadius,
		);

		return {
			min: leftRadius,
			max: popupContainer.offsetWidth - angleWidth - rightRadius,
		};
	}

	shiftFieldHintPopupHorizontally(popupContainer, offset, range)
	{
		const popupRect = popupContainer.getBoundingClientRect();
		const viewportWidth = document.documentElement.clientWidth;
		const shiftLeft = offset < range.min ? range.min - offset : 0;
		const shiftRight = offset > range.max ? offset - range.max : 0;
		const direction = shiftLeft > 0 ? -1 : 1;
		const maxShift = direction < 0 ? popupRect.left : viewportWidth - popupRect.right;
		const popupShift = Math.min(Math.max(shiftLeft, shiftRight), Math.max(maxShift, 0));

		if (popupShift <= 0)
		{
			return 0;
		}

		Dom.style(popupContainer, 'left', `${popupRect.left + popupShift * direction}px`);

		return popupShift;
	}

	hideFieldHint()
	{
		this.clearFieldHintCloseTimeout();
		this.fieldHintPopup?.destroy();
		this.fieldHintPopup = null;
	}

	scheduleHideFieldHint()
	{
		this.clearFieldHintCloseTimeout();
		this.fieldHintPopupCloseTimeout = setTimeout(() => {
			this.hideFieldHint();
		}, 100);
	}

	clearFieldHintCloseTimeout()
	{
		if (this.fieldHintPopupCloseTimeout === null)
		{
			return;
		}

		clearTimeout(this.fieldHintPopupCloseTimeout);
		this.fieldHintPopupCloseTimeout = null;
	}

	addTextExpander(fieldElement)
	{
		if (!Type.isDomNode(fieldElement))
		{
			return;
		}

		BX.Dom.addClass(fieldElement, '--text');

		const toggleHandler = (event) => {
			if (event)
			{
				event.stopPropagation();
			}

			BX.Dom.toggleClass(fieldElement, '--text-expanded');

			const isExpanded = BX.Dom.hasClass(fieldElement, '--text-expanded');
			fieldElement.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
		};

		BX.Event.bind(fieldElement, 'click', toggleHandler);
	}

	/**
	 * for kanban api v2
	 * @param {Object} field
	 * @returns {Object}
	 */
	getFieldConfig(field)
	{
		const config = this.getFieldsConfig().find((item) => {
			return field.code === item.code;
		}) ?? field;

		if (config.type === 'user')
		{
			config.value = this.getUserConfigById(field.value) ?? field.value;
		}

		return config;
	}

	/**
	 * for kanban api v2
	 * @returns {Array<Object>}
	 */
	getFieldsConfig()
	{
		return this.getItemsConfigData().fields ?? [];
	}

	/**
	 * for kanban api v2
	 * @returns {Object}
	 */
	getItemsConfigData()
	{
		return this.getGridData().itemsConfig ?? {};
	}

	/**
	 * @param field
	 * @property {string} code
	 * @property {boolean} html
	 * @property {string} icon
	 * @property {boolean} isMultiple
	 * @property {string} title
	 * @property {string} type
	 * @property {Object} value
	 * @property {string | null} valueDelimiter
	 * @returns {Object}
	 */
	getFieldParams(field)
	{
		const type = field.type ?? 'string';

		let params = {
			props: {
				className: 'crm-kanban-item-fields-item-value',
			},
		};

		if (type === 'user')
		{
			params = {
				...params,
				...this.getUserTypeFieldParams(field),
			};
		}
		else if (
			field.value.includes('data-mini-card="true"')
			|| (
				Type.isArray(field.value)
				&& field.value.every((fieldValue) => fieldValue.includes('data-mini-card="true"'))
			)
		)
		{
			const fieldValues = Type.isArray(field.value)
				? field.value
				: [field.value];

			const miniCardListContainer = Tag.render`<div class="crm-mini-card-list-container"></div>`;

			fieldValues.forEach((fieldValue) => {
				const element = Tag.render`${fieldValue}`;

				const entityTypeId = Number(element.dataset.entityTypeId);
				const entityId = Number(element.dataset.entityId);

				void Runtime
					.loadExtension('crm.mini-card')
					.then(({ EntityMiniCard }) => {
						new EntityMiniCard({
							bindElement: element,
							entityTypeId,
							entityId,
						});
					})
				;

				Dom.append(element, miniCardListContainer);
			});

			params.children = [
				miniCardListContainer,
			];
		}
		else if (field.type === 'money' || field.html === true)
		{
			const delimiter = field.valueDelimiter ?? '<br>';
			params.html = Type.isArray(field.value) ? field.value.join(delimiter) : field.value;

			if (params.html.includes('<b>'))
			{
				params.props.className = `${params.props.className} --normal-weight`;
			}
		}
		else
		{
			params.text = Type.isArray(field.value) ? field.value.join(', ') : field.value;
		}

		return params;
	}

	getUserTypeFieldParams(field)
	{
		const params = {};

		// for api v2
		if (!Type.isPlainObject(field.value) || Type.isArray(field.value))
		{
			if (Type.isArray(field.value))
			{
				const results = [];
				field.value.forEach((userId) => {
					const userTypeFieldConfigData = (this.getItemsConfigData().users?.find((user) => user.id === Number(userId)) ?? null);
					if (Type.isPlainObject(userTypeFieldConfigData))
					{
						const info = this.getInfoFromUserTypeFieldValue(userTypeFieldConfigData);
						results.push(info.balloon);
					}
				});

				params.html = results.join(', ');

				return params;
			}

			const userTypeFieldConfigData = this.getItemsConfigData().users?.find((user) => user.id === Number(field.value)) ?? null;
			const info = this.getInfoFromUserTypeFieldValue(userTypeFieldConfigData);

			params.html = info.balloon;
		}

		if (field.html !== true)
		{
			params.text = this.getMessage('noname');

			return params;
		}

		if (Type.isPlainObject(field.value))
		{
			const info = this.getInfoFromUserTypeFieldValue(field.value);

			if (field.code === 'ASSIGNED_BY_ID')
			{
				params.html = `
					<div class="crm-kanban-item-fields-item-value-user">
						${info.picture}
						${info.name}
					</div>
				`;
			}
			else
			{
				const html = info.balloon ?? `${info.picture}\n${info.name}`;
				params.html = `
					<div class="crm-kanban-item-fields-item-value-user">
						${html}
					</div>
				`;
			}
		}
		else
		{
			params.html = Type.isArray(field.value) ? field.value.join(', ') : field.value;
		}

		return params;
	}

	getInfoFromUserTypeFieldValue(value)
	{
		if (!Type.isPlainObject(value))
		{
			return {};
		}

		let itemUserPic = '';
		let itemUserName = '';
		if (value.link === '')
		{
			itemUserPic = '<span class="crm-kanban-item-fields-item-value-userpic"></span>';
			itemUserName = `<span class="crm-kanban-item-fields-item-value-name">${value.title}</span>`;
		}
		else
		{
			let userPic = '';
			if (value.picture)
			{
				userPic = ` style="background-image: url('${encodeURI(Text.encode(value.picture))}')"`;
			}

			const tooltip = (
				value.id
					? `bx-tooltip-user-id="${Text.toInteger(value.id)}" bx-tooltip-context="b24"`
					: null
			);

			itemUserPic = `<a class="crm-kanban-item-fields-item-value-userpic" ${tooltip} href="${value.link}"${userPic}></a>`;
			itemUserName = `<a class="crm-kanban-item-fields-item-value-name" ${tooltip} href="${value.link}">${value.title}</a>`;
		}

		return {
			picture: itemUserPic,
			name: itemUserName,
			balloon: value.balloon,
		};
	}

	layoutBadges()
	{
		Dom.clean(this.badgesWrapper);

		const badges = this.getBadges();
		for (let i = 0; i < badges.length; i++)
		{
			const badgeData = badges[i];

			const labelNode = (new Label({
				value: badgeData.textValue,
				style: badgeData.style,
			})).render();

			const valueWrapper = Tag.render`
				<div class="crm-kanban-item-badges-item-value">${labelNode}</div>
			`;

			const item = Tag.render`
				<div class="crm-kanban-item-badges-item">
					<div class="crm-kanban-item-badges-item-title">
						<div class="crm-kanban-item-badges-item-title-text">${badgeData.fieldName}</div>
					</div>
					${valueWrapper}
				</div>
			`;

			Dom.append(item, this.badgesWrapper);

			if (Type.isStringFilled(badgeData?.hint))
			{
				const badge = new Badge(valueWrapper);
				badge.init({
					hint: badgeData.hint,
				});
			}
		}
	}

	layoutFooter()
	{
		Dom.clean(this.footerWrapper);

		const elements = [{
			id: 'planner',
			node: this.createPlanner(),
		}];

		if (this.isShowLastActivityTime() || this.isShowLastActivityUser())
		{
			elements.push({
				id: 'activityBlock',
				node: this.createLastActivityBlock(),
			});
		}

		const data = {
			elements,
			item: this,
		};

		BX.Event.EventEmitter.emit('BX.Crm.Kanban.Item::onBeforeFooterCreate', data);

		data.elements.forEach((element) => {
			Dom.append(element.node, this.footerWrapper);
		});
	}

	/**
	 * Get close icon for demo-block.
	 * @return {Element}
	 */
	getCloseStartLayout()
	{
		return BX.create('div', {
			props: {
				className: 'crm-kanban-item-contact-center-close',
			},
			events: {
				click: function(e)
				{
					this.grid.toggleCC();
					e.stopPropagation(e);
				}.bind(this),
			},
		});
	}

	/**
	 * Keyboard selection is available for real cards only: the special
	 * import/rest placeholders render without a checkbox.
	 *
	 * @returns {boolean}
	 */
	isSelectionAvailable()
	{
		return Boolean(this.checkedButton);
	}

	/**
	 * Routes keyboard selection through the grid so it mirrors the mouse flow
	 * (checkbox state, action panel) and manages focus board<->panel.
	 */
	toggleSelection()
	{
		// The grid can defer the selection (an open quick form editor is closed
		// first), so the announcement is chained onto the promise it returns: a
		// timer would fire before the promise continuation and announce the state
		// the card had before the toggle. Nothing is announced when the selection
		// has not changed after all.
		this.getGrid().toggleItemSelectionFromKeyboard(this).then((toggled) => {
			if (toggled)
			{
				this.announceSelection();
			}
		});
	}

	/**
	 * Announces the new selection state of the card and the size of the current
	 * selection: keyboard selection moves focus to the group actions panel, so
	 * the change itself has to be reported through the live region.
	 */
	announceSelection()
	{
		const name = this.getUnescapedName();
		const state = (
			this.isChecked()
				? Loc.getMessage('CRM_KANBAN_A11Y_ITEM_SELECTED', { '#NAME#': name })
				: Loc.getMessage('CRM_KANBAN_A11Y_ITEM_UNSELECTED', { '#NAME#': name })
		);

		const count = this.getGrid().getChecked().length;
		const total = (
			count > 0
				? Loc.getMessagePlural('CRM_KANBAN_A11Y_SELECTED_COUNT', count, { '#COUNT#': count })
				: Loc.getMessage('CRM_KANBAN_A11Y_SELECTED_NONE')
		);

		LiveAnnouncer.announce(`${state}, ${total}`);
	}

	selectItem()
	{
		this.checked = true;
		// BX.onCustomEvent("BX.CRM.Kanban.Item.select", [this]);
		Dom.addClass(this.checkedButton, 'crm-kanban-item-checkbox-checked');
		Dom.addClass(this.container, 'crm-kanban-item-selected');
	}

	unSelectItem()
	{
		this.checked = false;
		// BX.onCustomEvent("BX.CRM.Kanban.Item.unSelect", [this]);
		Dom.removeClass(this.checkedButton, 'crm-kanban-item-checkbox-checked');
		Dom.removeClass(this.container, 'crm-kanban-item-selected');
	}

	createLayout()
	{
		const container = this.createContainer();

		const elements = [
			this.createTitleLink(),
			this.createLine(),
			this.createRepeated(),
			this.createTotalPrice(),
			this.createClientName(),
			this.createDate(),
			this.createCheckedButton(),
			this.hasFields() ? this.getItemFields() : null,
			this.createBadgesWrapper(),
			this.createAside(),
			this.createFooterWrapper(),
			this.createShadow(),
		];

		if (!this.isLayoutFooterEveryRender())
		{
			this.layoutFooter();
		}

		elements.forEach((element) => {
			Dom.append(element, container);
		});
	}

	isLayoutFooterEveryRender()
	{
		return Boolean(this.getPerformanceSettings().layoutFooterEveryItemRender === 'Y');
	}

	getPerformanceSettings()
	{
		return this.getGrid().getData().performance;
	}

	createContainer()
	{
		let containerClassname = this.getGrid().getTypeInfoParam('kanbanItemClassName');
		if (this.useAnimation)
		{
			containerClassname += ` ${containerClassname}-new`;
		}

		this.container = Tag.render`
			<div
				class="${containerClassname} --ui-context-content-light"
				onclick="${this.onContainerClick.bind(this)}"
				ondblclick="${this.onContainerDblClick.bind(this)}"
				onmouseenter="${this.onContainerMouseEnter.bind(this)}"
				onmouseleave="${this.onContainerMouseLeave.bind(this)}"
			></div>
		`;

		Event.bind(this.container, 'animationend', () => {
			Dom.removeClass(this.layout.container, 'main-kanban-item-new');
		});

		return this.container;
	}

	onContainerClick(event)
	{
		const target = event.target;

		const classNames = this.container.className.replaceAll(' ', '.');
		const parent = target.closest(`.${classNames}`);

		if (
			(target !== this.container && !parent)
			|| (parent && target.tagName === 'A')
			|| (
				parent
				&& target.tagName === 'SPAN'
				&& !Dom.hasClass(target, 'crm-kanban-item-contact')
			)
			|| (parent && target.closest('.crm-kanban-item-activity'))
		)
		{
			return;
		}

		const grid = this.getGrid();

		if (this.checked)
		{
			grid.unCheckItem(this);

			if (!Type.isArrayFilled(grid.getChecked()))
			{
				grid.resetMultiSelectMode();
				grid.stopActionPanel();
			}
		}
		else
		{
			const openColumn = grid.getColumnWithOpenEditor();
			const editorClosePromise = openColumn
				? openColumn.closeQuickFormEditor()
				: Promise.resolve(true);

			editorClosePromise.then((closed) => {
				if (!closed)
				{
					return;
				}

				// Defer to next tick: confirmation dialog's click event bubbles and resets selected items
				setTimeout(() => {
					grid.checkItem(this);
					grid.onMultiSelectMode();
					grid.startActionPanel();
					grid.calculateTotalCheckItems();
				}, 0);
			});

			return;
		}

		grid.calculateTotalCheckItems();
	}

	onContainerDblClick()
	{
		this.link.click();
	}

	onContainerMouseLeave()
	{
		this.hideUfTooltips();
		this.removeHoverClass(this.container);
	}

	onContainerMouseEnter()
	{
		this.showUfTooltips();
	}

	hideUfTooltips()
	{
		this.scheduleHideFieldHint();

		this.ufTooltipNodes.forEach((node, idx) => {
			this.ufTooltipNodes[idx].classList.add('--hidden');
		});
	}

	showUfTooltips()
	{
		this.clearFieldHintCloseTimeout();

		this.ufTooltipNodes.forEach((node, idx) => {
			this.ufTooltipNodes[idx].classList.remove('--hidden');
		});
	}

	createTitleLink()
	{
		// The link is the focus node of the card, and the board moves a single
		// tabindex="0" over its cards. Like the card and column containers, the
		// link starts out of the Tab order, so a card added to a drawn board does
		// not become an extra tab stop before the board normalizes the matrix.
		this.link = Tag.render`
			<a
				class="crm-kanban-item-title"
				tabindex="-1"
				data-testid="crm-kanban-item-title-link"
				style="${this.getBlockStyleBasedOnFields()}"
			></a>
		`;

		return this.link;
	}

	createLine()
	{
		return Tag.render`<div class="crm-kanban-item-line"></div>`;
	}

	createRepeated()
	{
		const optionsData = this.options.data;

		if (!optionsData.return && !optionsData.returnApproach)
		{
			return null;
		}

		const entityType = this.getGridData().entityType;
		const text = optionsData.returnApproach
			? Loc.getMessage(`CRM_KANBAN_REPEATED_APPROACH_${entityType}`)
			: Loc.getMessage(`CRM_KANBAN_REPEATED_${entityType}`)
		;

		return Tag.render`<div class="crm-kanban-item-repeated">${text}</div>`;
	}

	createTotalPrice()
	{
		this.totalPrice = Tag.render`<div class="crm-kanban-item-total-price"></div>`;
		this.total = Tag.render`
			<div class="crm-kanban-item-total" style="${this.getBlockStyleBasedOnFields()}">${this.totalPrice}</div>
		`;

		return this.total;
	}

	createClientName()
	{
		this.clientName = Tag.render`<span class="crm-kanban-item-contact"></span>`;

		return this.clientName;
	}

	createDate()
	{
		this.date = Tag.render`
			<div class="crm-kanban-item-date" style="${this.getBlockStyleBasedOnFields()}"></div>
		`;

		return this.date;
	}

	getBlockStyleBasedOnFields()
	{
		return this.hasFields() ? 'display: none' : '';
	}

	hasFields()
	{
		return Type.isArrayFilled(this.data.fields);
	}

	createCheckedButton()
	{
		this.checkedButton = Tag.render`
			<div class="crm-kanban-item-checkbox" onclick="${this.onCheckedButtonClick.bind(this)}"></div>
		`;

		// The mark is a decoration: it has pointer-events: none and selection is
		// made by clicking the card or pressing Space on it. A widget role here
		// would announce a control that cannot be reached or operated, so the
		// selection state is carried by the accessible name of the card instead.
		this.checkedButton.setAttribute('aria-hidden', 'true');

		return this.checkedButton;
	}

	onCheckedButtonClick()
	{
		this.checked = !this.checked;

		const className = 'crm-kanban-item-checkbox-checked';
		if (this.checked)
		{
			Dom.addClass(this.checkedButton, className);
		}
		else
		{
			Dom.removeClass(this.checkedButton, className);
		}
	}

	/**
	 * Makes a card action drawn as a clickable span or div operable with the
	 * keyboard and nameable for assistive tech: button semantics, focusability
	 * and Enter/Space activation through the same click handler the mouse uses.
	 *
	 * @param {HTMLElement} node
	 * @param {?string} ariaLabel Skipped for actions named by their visible text.
	 * @returns {HTMLElement}
	 */
	makeCardActionAccessible(node, ariaLabel = null)
	{
		if (!Type.isDomNode(node))
		{
			return node;
		}

		node.setAttribute('role', 'button');
		node.setAttribute('tabindex', '0');

		if (Type.isStringFilled(ariaLabel))
		{
			node.setAttribute('aria-label', ariaLabel);
		}

		Event.bind(node, 'keydown', (event) => {
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')
			{
				event.preventDefault();
				node.click();
			}
		});

		return node;
	}

	createBadgesWrapper()
	{
		this.badgesWrapper = Tag.render`<div class="crm-kanban-item-badges"></div>`;

		return this.badgesWrapper;
	}

	// runs only once and is not subsequently redrawn
	// BX.Crm.Kanban.Item::onBeforeAsideCreate is sent only once when the item is created,
	// so an element that follows the data of the card is refreshed by its own extension
	// on BX.Crm.Kanban.Item::onAfterRender
	createAside()
	{
		const limitExceededIcon = (
			this.isActivityLimitIsExceeded()
				? Tag.render`<span class="crm-kanban-item-activity">${this.getActivityCounterHtml()}</span>`
				: null
		);

		const elements = [{
			id: 'limitExceededIcon',
			node: limitExceededIcon,
		}];

		if (this.isShowActivity())
		{
			this.activityExist = Tag.render`
				<span
					class="crm-kanban-item-activity"
					data-testid="crm-kanban-item-activity-show-btn"
					onclick="${this.showCurrentPlan.bind(this)}"
				></span>
			`;
			this.makeCardActionAccessible(
				this.activityExist,
				Loc.getMessage('CRM_KANBAN_ITEM_ACTIVITY_SHOW_ARIA_LABEL'),
			);

			elements.push({
				id: 'activityExist',
				node: this.activityExist,
			});

			this.activityEmpty = Tag.render`
				<span
					class="crm-kanban-item-activity"
					data-testid="crm-kanban-item-activity-empty-btn"
					onclick="${this.onActivityEmptyClick.bind(this)}"
				></span>
			`;
			this.makeCardActionAccessible(
				this.activityEmpty,
				Loc.getMessage('CRM_KANBAN_ITEM_ACTIVITY_EMPTY_ARIA_LABEL'),
			);

			elements.push({
				id: 'activityEmpty',
				node: this.activityEmpty,
			});
		}

		this.contactPhone = this.createContactItemNode('phone');
		elements.push({
			id: 'contactPhone',
			node: this.contactPhone,
		});

		this.contactEmail = this.createContactItemNode('email');
		elements.push({
			id: 'contactEmail',
			node: this.contactEmail,
		});

		this.contactIm = this.createContactItemNode('im');
		elements.push({
			id: 'contactIm',
			node: this.contactIm,
		});

		const data = {
			elements,
			item: this,
		};

		BX.Event.EventEmitter.emit('BX.Crm.Kanban.Item::onBeforeAsideCreate', data);

		this.aside = Tag.render`<div class="crm-kanban-item-aside"></div>`;

		data.elements.forEach((element) => {
			Dom.append(element.node, this.aside);
		});

		return this.aside;
	}

	/**
	 * The right column of the card, for the extensions that draw their own elements in it.
	 *
	 * @returns {?HTMLElement}
	 */
	getAside()
	{
		return this.aside ?? null;
	}

	createContactItemNode(type)
	{
		return Tag.render`
			<span
				class="crm-kanban-item-contact-${type} crm-kanban-item-contact-${type}-disabled"
				data-type="${type}"
			></span>
		`;
	}

	onActivityEmptyClick(event)
	{
		const activityMessage = this.getActivityMessage(this.getGridData().entityType);
		this.showTooltip(activityMessage, event.target, true);
	}

	createFooterWrapper()
	{
		this.footerWrapper = Tag.render`<div class="crm-kanban-item-footer"></div>`;

		return this.footerWrapper;
	}

	createPlanner()
	{
		if (!this.isShowActivity())
		{
			return null;
		}

		this.activityPlan = Tag.render`
			<span
				class="crm-kanban-item-plan"
				data-testid="crm-kanban-item-activity-plan-btn"
				onclick="${this.showPlannerMenu.bind(this)}"
			>
				+ ${Loc.getMessage('CRM_KANBAN_ACTIVITY_TO_PLAN2')}
			</span>
		`;
		// The visible text of the control is its accessible name.
		this.makeCardActionAccessible(this.activityPlan);

		this.planner = Tag.render`<div class="crm-kanban-item-planner">${this.activityPlan}</div>`;

		return this.planner;
	}

	isShowActivity()
	{
		return this.getGridData().showActivity;
	}

	createLastActivityBlock()
	{
		this.lastActivityTime = Tag.render`<div class="crm-kanban-item-last-activity-time"></div>`;
		this.lastActivityBy = Tag.render`<div class="crm-kanban-item-last-activity-by"></div>`;

		this.lastActivityBlock = Tag.render`
			<div class="crm-kanban-item-last-activity">${this.lastActivityTime}${this.lastActivityBy}</div>
		`;

		return this.lastActivityBlock;
	}

	/**
	 * @returns {Boolean}
	 */
	isChecked()
	{
		return this.checked;
	}

	isHiddenPrice()
	{
		return this.getColumn()?.isHiddenTotalSum();
	}

	/**
	 * Get message for activity popup.
	 * @param {String} type of entity.
	 * @returns {String}
	 */
	getActivityMessage(type)
	{
		const content = BX.create('span');
		const typeTranslateCode = /DYNAMIC_(\d+)/.test(type) ? 'DYNAMIC' : type;
		content.innerHTML = Loc.getMessage(`CRM_KANBAN_ACTIVITY_CHANGE_${typeTranslateCode}_MSGVER_1`)
			|| Loc.getMessage(`CRM_KANBAN_ACTIVITY_CHANGE_${typeTranslateCode}_MSGVER_2`);

		const eventLink = content.querySelector('.crm-kanban-item-activity-link');
		eventLink.textContent = eventLink.textContent.replace(/\s+$/, '');

		const previousSibling = eventLink.previousSibling;
		if (previousSibling?.nodeType === Node.TEXT_NODE && /\S$/.test(previousSibling.textContent))
		{
			previousSibling.textContent = `${previousSibling.textContent} `;
		}

		Event.bind(eventLink, 'click', () => {
			this.showPlannerMenu(this.activityPlan);
			this.popupTooltip.destroy();
		});

		return content;
	}

	/**
	 * Get preloader for popup.
	 * @returns {String}
	 */
	getPreloader()
	{
		// eslint-disable-next-line no-multi-str
		return '\
			<div class="crm-kanban-preloader-wrapper">\n\
				<div class="crm-kanban-preloader">\n\
					<svg class="crm-kanban-circular" viewBox="25 25 50 50">\n\
						<circle class="crm-kanban-path" cx="50" cy="50" r="20" fill="none" stroke-width="1" stroke-miterlimit="10"/>\n\
					</svg>\n\
				</div>\n\
			</div>\
		';
	}

	loadCurrentPlan()
	{
		this.getGrid().ajax(
			{
				action: 'activities',
				entity_id: this.getId(),
			},
			(data) => {
				this.plannerCurrent.setContent(data);
				this.plannerCurrent.adjustPosition();
			},
			(error) => {
				BX.Kanban.Utils.showErrorDialog(`Error: ${error}`, true);
			},
			'html',
		);
	}

	showCurrentPlan(event)
	{
		this.plannerCurrent = PopupManager.create(
			'kanban_planner_current',
			event.target,
			{
				closeIcon: false,
				autoHide: true,
				className: 'crm-kanban-popup-plan',
				closeByEsc: true,
				focusTrap: true,
				ariaLabel: Loc.getMessage('CRM_KANBAN_ITEM_PLANNER_POPUP_ARIA_LABEL', {
					'#NAME#': this.getUnescapedName(),
				}),
				contentColor: 'white',
				angle: true,
				offsetLeft: 15,
				overlay: {
					backgroundColor: 'transparent',
					opacity: '0',
				},
				events: {
					onAfterPopupShow: this.loadCurrentPlan.bind(this),
					onPopupClose: () => {
						this.plannerCurrent.destroy();
						Dom.removeClass(this.container, 'crm-kanban-item-hover');
						Event.unbind(window, 'scroll', this.adjustPopup);
					},
				},
			},
		);
		this.plannerCurrent.setContent(this.getPreloader());
		this.plannerCurrent.show();

		Event.bind(window, 'scroll', this.adjustPopup.bind(this));
	}

	getCommunicationRecords(rawValue)
	{
		const data = this.getData();
		const gridData = this.getGridData();
		const records = [];
		const appendRecords = (fields, category) => {
			const values = Type.isArray(fields) ? fields : [fields];
			values.forEach((field) => {
				const value = Type.isString(field) ? field : field?.value;
				if (!Type.isStringFilled(value))
				{
					return;
				}

				let owner = {
					entityTypeId: Text.toInteger(field.owner?.entityTypeId),
					id: Text.toInteger(field.owner?.id),
				};
				const ownerFromServer = owner.entityTypeId > 0 && owner.id > 0;
				if (!ownerFromServer)
				{
					owner = {
						entityTypeId: Text.toInteger(gridData.entityTypeInt),
						id: Text.toInteger(data.id),
					};
					if (category === 'contact')
					{
						owner = { entityTypeId: 3, id: Text.toInteger(this.getContactId()) };
					}
					else if (category === 'company')
					{
						owner = { entityTypeId: 4, id: Text.toInteger(this.getCompanyId()) };
					}
				}

				if (this.getCommunicationOwnerTypeName(owner) !== '')
				{
					records.push({ value, title: field.title ?? '', category, owner, ownerFromServer });
				}
			});
		};

		if (Type.isArray(rawValue) || Type.isString(rawValue))
		{
			appendRecords(rawValue, 'own');
		}
		else if (Type.isObject(rawValue))
		{
			if (Type.isArray(rawValue.own))
			{
				appendRecords(rawValue.own, 'own');
			}
			Object.keys(rawValue).forEach((key) => {
				if (/^\d+$/.test(key))
				{
					appendRecords(rawValue[key], 'own');
				}
			});
			['contact', 'company'].forEach((category) => {
				if (Type.isArray(rawValue[category]))
				{
					appendRecords(rawValue[category], category);
				}
			});
		}

		return records;
	}

	getCommunicationOwnerTypeName(owner)
	{
		const gridData = this.getGridData();
		if (owner.entityTypeId === Text.toInteger(gridData.entityTypeInt))
		{
			return gridData.entityType;
		}

		return { 3: 'CONTACT', 4: 'COMPANY' }[owner.entityTypeId] ?? '';
	}

	clickContact(type, bindElement)
	{
		const contactInfo = this.getContactInfo(type);
		const records = this.getCommunicationRecords(contactInfo);

		if (records.length > 1)
		{
			this.showManyContacts(contactInfo, type, bindElement);
		}
		else if (records.length === 1)
		{
			this.clickContactItem({ ...records[0], type });
		}
	}

	// The default communication entity is the card owner: type and id must belong to the same CRM entity (Mantis 142500).
	getDefaultCommunicationEntity()
	{
		const type = this.getContactType();
		const id = (type === 'CRM_COMPANY') ? this.getCompanyId() : this.getContactId();

		return { type, id };
	}

	clickContactItem(item)
	{
		// eslint-disable-next-line no-undef
		if (item.type === 'phone' && !Type.isUndefined(BXIM))
		{
			let entity = item.clientType
				? { type: item.clientType, id: item.clientId }
				: this.getDefaultCommunicationEntity();
			if (item.owner)
			{
				entity = { type: `CRM_${this.getCommunicationOwnerTypeName(item.owner)}`, id: item.owner.id };
			}

			// eslint-disable-next-line no-undef
			BXIM.phoneTo(item.value, {
				ENTITY_TYPE: entity.type,
				ENTITY_ID: entity.id,
			});
		}
		// eslint-disable-next-line no-undef
		else if (item.type === 'im' && !Type.isUndefined(BXIM))
		{
			// eslint-disable-next-line no-undef
			BXIM.openMessengerSlider(item.value, { RECENT: 'N', MENU: 'N' });
		}
		else if (item.type === 'email')
		{
			const hasActivityEditor = BX.CrmActivityEditor && BX.CrmActivityEditor.items.kanban_activity_editor;
			const hasSlider = top.BX.SidePanel && top.BX.SidePanel.Instance;
			if (hasActivityEditor && BX.CrmActivityProvider && hasSlider)
			{
				const gridData = this.getGridData();

				// @TODO: fix communication entity for records without a server owner
				BX.CrmActivityEditor.items.kanban_activity_editor.addEmail({
					ownerType: gridData.entityType,
					ownerID: this.getData().id,
					communications: [this.getEmailCommunication(item)],
					communicationsLoaded: true,
				});
			}
			else
			{
				// @tmp
				top.location.href = `mailto:${item.value}`;
			}
		}
	}

	getEmailCommunication(item)
	{
		const data = this.getData();
		const gridData = this.getGridData();
		const communication = {
			type: 'EMAIL',
			value: item.value,
			entityId: data.id,
			entityType: gridData.entityType,
			entityTitle: data.name,
		};
		if (item.owner && item.ownerFromServer)
		{
			communication.entityId = item.owner.id;
			communication.entityType = this.getCommunicationOwnerTypeName(item.owner);
			if (item.owner.entityTypeId !== Text.toInteger(gridData.entityTypeInt))
			{
				communication.entityTitle = (item.owner.entityTypeId === 3
					? data.contactName
					: data.companyName) ?? '';
			}
		}

		return communication;
	}

	prepareContactMenuItems(records, type)
	{
		const menuItems = [];
		const categories = new Set();
		records.forEach((record) => {
			if (record.category !== 'own' && !categories.has(record.category))
			{
				menuItems.push({ delimiter: true, text: this.getMessage(record.category) });
			}
			categories.add(record.category);

			const item = {
				value: record.value,
				type,
				owner: record.owner,
				ownerFromServer: record.ownerFromServer,
			};
			menuItems.push({
				...item,
				text: `${record.value} (${record.title})`,
				onclick: (event, menuItem) => {
					menuItem?.getMenuWindow()?.close();
					this.clickContactItem(item);
				},
			});
		});

		return menuItems;
	}

	showManyContacts(contactCategories, type, bindElement)
	{
		const menuItems = this.prepareContactMenuItems(this.getCommunicationRecords(contactCategories), type);
		const menuId = `kanban_contact_menu_${type}${this.getId()}`;
		// A closed menu stays cached, and a re-rendered card is a new Item with the same id.
		// destroy() skips onPopupClose, so close first to unbind the previous Item's scroll handler.
		const previousPopup = PopupManager.getPopupById(`menu-popup-${menuId}`);
		previousPopup?.close();
		previousPopup?.destroy();

		const menu = new Menu(
			menuId,
			bindElement,
			menuItems,
			{
				autoHide: true,
				zIndex: 1200,
				offsetLeft: 20,
				angle: true,
				closeByEsc: true,
				events: {
					onPopupClose: () => {
						Dom.removeClass(this.container, 'crm-kanban-item-hover');
						BX.unbind(window, 'scroll', BX.proxy(this.adjustPopup, this));
					},
				},
			},
		);

		menu.show();

		BX.bind(window, 'scroll', BX.proxy(this.adjustPopup, this));
	}

	showSingleContact(contactInfo, type)
	{
		const records = this.getCommunicationRecords(contactInfo);
		if (records.length > 0)
		{
			this.clickContactItem({ ...records[0], type });
		}
	}

	/**
	 * @param {string} title
	 * @returns {string}
	 */
	getMessage(title)
	{
		return (Item.messages[title] || '');
	}

	/**
	 * Click one the item of plan menu
	 * @param {Integer} i
	 * @param {Object} item
	 * @returns {void}
	 */
	selectPlannerMenu(i, item)
	{
		BX.onCustomEvent('Crm.Kanban:selectPlannerMenu');
		const gridData = this.getGridData();

		switch (item.type)
		{
			case 'meeting':
			case 'call': {
				(new BX.Crm.Activity.Planner()).showEdit({
					TYPE_ID: BX.CrmActivityType[item.type],
					OWNER_TYPE: gridData.entityType,
					OWNER_ID: this.getId(),
				});

				break;
			}

			case 'task': {
				const taskData = {
					UF_CRM_TASK: [`${BX.CrmOwnerTypeAbbr.resolve(gridData.entityType)}_${this.getId()}`],
					TITLE: 'CRM: ',
					TAGS: 'crm',
				};

				let taskCreatePath = Loc.getMessage('CRM_TASK_CREATION_PATH');
				taskCreatePath = taskCreatePath.replace('#user_id#', Loc.getMessage('USER_ID'));
				taskCreatePath = BX.util.add_url_param(
					taskCreatePath,
					taskData,
				);

				if (SidePanel)
				{
					SidePanel.Instance.open(taskCreatePath);
				}
				else
				{
					window.top.location.href = taskCreatePath;
				}

				break;
			}

			case 'visit': {
				const visitParams = gridData.visitParams;
				visitParams.OWNER_TYPE = gridData.entityType;
				visitParams.OWNER_ID = this.getId();
				BX.CrmActivityVisit.create(visitParams).showEdit();

				break;
			}

			default: // Do nothing
		}

		const menu = MenuManager.getCurrentMenu();
		if (menu)
		{
			menu.close();
		}
	}

	/**
	 * Get menu for planner.
	 * @returns {Object}
	 */
	getPlannerMenu()
	{
		const gridData = this.getGrid().getData();

		return [
			{
				type: 'call',
				text: Loc.getMessage('CRM_KANBAN_ACTIVITY_PLAN_CALL'),
				onclick: this.selectPlannerMenu.bind(this),
			},
			{
				type: 'meeting',
				text: Loc.getMessage('CRM_KANBAN_ACTIVITY_PLAN_MEETING'),
				onclick: this.selectPlannerMenu.bind(this),
			},
			gridData.rights.canUseVisit ? (
				BX.getClass('BX.Crm.Restriction.Bitrix24') && BX.Crm.Restriction.Bitrix24.isRestricted('visit')
					? {
						type: 'visit',
						text: Loc.getMessage('CRM_KANBAN_ACTIVITY_PLAN_VISIT'),
						className: 'crm-tariff-lock-behind',
						onclick: BX.Crm.Restriction.Bitrix24.getHandler('visit'),
					} : {
						type: 'visit',
						text: Loc.getMessage('CRM_KANBAN_ACTIVITY_PLAN_VISIT'),
						onclick: this.selectPlannerMenu.bind(this),
					}
			) : null,
			{
				type: 'task',
				text: Loc.getMessage('CRM_KANBAN_ACTIVITY_PLAN_TASK'),
				onclick: this.selectPlannerMenu.bind(this),
			},
		];
	}

	showPlannerMenu(node, mode = BX.Crm.Activity.TodoEditorMode.ADD, disableItem = false)
	{
		if (Restriction.Instance.isTodoActivityCreateAvailable())
		{
			this.prepareAndShowActivityAddingPopup(node, mode, disableItem);
		}
		else if (mode === BX.Crm.Activity.TodoEditorMode.ADD)
		{
			this.prepareAndShowPlannerPopup(node);
		}
	}

	prepareAndShowActivityAddingPopup(node, mode, disableItem)
	{
		const id = this.getId();

		if (disableItem)
		{
			this.disabledItem();
		}

		const data = this.getData();
		const gridData = this.getGridData();

		const pingSettings = data.pingSettings || gridData.itemsConfig?.pingSettings;
		const colorSettings = data.colorSettings || gridData.itemsConfig?.colorSettings;
		const calendarSettings = data.calendarSettings || gridData.itemsConfig?.calendarSettings;
		const actionMenuSettings = data.actionMenuSettings || gridData.itemsConfig?.actionMenuSettings;

		const settings = {
			pingSettings,
			colorSettings,
			calendarSettings,
			actionMenuSettings,
		};

		const params = {
			context: this.getToDoEditorContext(),
			events: {
				onSave: () => {
					void this.animate({
						duration: this.grid.animationDuration,
						draw: (progress) => {
							Dom.style(this.layout.container, 'opacity', `${100 - progress * 50}%`);
						},
						useAnimation: (Dom.style(this.layout.container, 'opacity') === '1'),
					}).then(() => {
						void this.animate({
							duration: this.grid.animationDuration,
							draw: (progress) => {
								Dom.style(this.layout.container, 'opacity', `${progress * 100}%`);
							},
							useAnimation: true,
						});
					});
				},
			},
		};

		if (!this.activityAddingPopup)
		{
			this.activityAddingPopup = new AddingPopup(
				this.getGridData().entityTypeInt,
				id,
				this.getCurrentUser(),
				settings,
				params,
			);
		}

		this.activityAddingPopup.show(mode);
		if (disableItem)
		{
			this.unDisabledItem();
		}
	}

	getToDoEditorContext()
	{
		return {
			analytics: this.grid.getData().analytics,
		};
	}

	prepareAndShowPlannerPopup(node)
	{
		const id = this.getId();
		const popupId = `kanban_planner_menu_${id}`;
		const bindElement = node.isNode ? node : this.activityPlan;

		const popupMenu = new Menu(
			popupId,
			bindElement,
			this.getPlannerMenu(),
			{
				className: 'crm-kanban-planner-popup-window',
				autoHide: true,
				offsetLeft: 50,
				angle: true,
				overlay: {
					backgroundColor: 'transparent',
					opacity: '0',
				},
				events: {
					onPopupClose: () => {
						Dom.removeClass(this.container, 'crm-kanban-item-hover');
						Event.unbind(window, 'scroll', this.adjustPopup);
						popupMenu.destroy();
					},
				},
			},
		);

		BX.addCustomEvent(window, 'Crm.Kanban:selectPlannerMenu', () => {
			popupMenu.destroy();
		});

		popupMenu.show();
		Event.bind(window, 'scroll', this.adjustPopup.bind(this));
	}

	switchPlanner()
	{
		const data = this.getData();
		const column = this.getColumn();
		const columnData = column.getData();

		if (this.getActivityProgress() > 0)
		{
			this.switchVisible(this.activityExist, true);
			this.switchVisible(this.activityEmpty, false);
			this.setActivityExistInnerHtml();
		}
		else
		{
			const gridData = this.getGrid().getData();
			this.switchVisible(this.activityExist, false);
			this.switchVisible(this.activityPlan, true);
			this.switchVisible(this.activityEmpty, true);

			let activityEmptyHtml = '';
			if (gridData.reckonActivitylessItems && gridData.userId === parseInt(data.assignedBy, 10))
			{
				activityEmptyHtml = (columnData.type === 'PROGRESS' ? this.getActivityCounterHtml(1, BX.UI.CounterStyle.FILLED_ALERT) : '');
			}
			else
			{
				activityEmptyHtml = this.getActivityCounterHtml();
			}

			this.activityEmpty.innerHTML = activityEmptyHtml;
		}
	}

	/**
	 * Description what the counter fields mean you can see
	 * at crm/lib/kanban/entityactivitycounter.php::appendToEntityItems
	 */
	setActivityExistInnerHtml()
	{
		if (Type.isUndefined(this.activityExist))
		{
			return;
		}

		Dom.removeClass(this.activityExist, ...this.activityExist.classList);
		Dom.addClass(this.activityExist, 'crm-kanban-item-activity');

		const gridData = this.getGrid().getData();
		const errorCounterByActivityResponsible = gridData.showErrorCounterByActivityResponsible || false;
		const userId = gridData.userId;

		const html = errorCounterByActivityResponsible
			? this.makeCounterHtmlByActivityResponsible(userId)
			: this.makeCounterHtmlByEntityResponsible(userId)
		;

		if (Type.isStringFilled(html))
		{
			this.activityExist.innerHTML = html;
		}
	}

	makeCounterHtmlByActivityResponsible(userId)
	{
		const userActStat = this.getActivitiesByUser()[userId] || {};

		const userActivityError = userActStat.activityError || 0;
		const userActivityIncoming = userActStat.incoming || 0;
		const userActivityProgress = userActStat.activityProgress || 0;
		const userActivityCounterTotal = userActStat.activityCounterTotal || 0;

		let html = '';
		if (userActivityIncoming > 0 && userActivityError > 0)
		{
			html = this.getActivityCounterHtml(
				userActivityCounterTotal,
				BX.UI.CounterStyle.FILLED_ALERT,
				true
			);
		}
		else if (userActivityError > 0)
		{
			html = this.getActivityCounterHtml(
				userActivityError,
				BX.UI.CounterStyle.FILLED_ALERT
			);
		}
		else if (userActivityIncoming > 0)
		{
			html = this.getActivityCounterHtml(
				userActivityIncoming,
				BX.UI.CounterStyle.FILLED_SUCCESS,
			);
		}
		else if (userActivityProgress > 0)
		{
			html = this.getActivityCounterHtml(0);
			html += '<span class="crm-kanban-item-activity-indicator"></span>';
		}
		else
		{
			if (this.getActivityCounterTotal() > 0)
			{
				html = this.getActivityCounterHtml(this.getActivityCounterTotal());
			}
			else
			{
				html = this.getActivityCounterHtml(0);
				html += '<span class="crm-kanban-item-activity-indicator crm-kanban-item-activity-indicator--grey"></span>';
			}
		}

		return html;
	}

	makeCounterHtmlByEntityResponsible(userId)
	{
		const isCurrentUserResponsibleToElement = userId === BX.prop.getNumber(this.data, 'assignedBy', 0);

		const activityProgress = this.getActivityProgress();
		const activityError = this.getActivityError();
		const activityIncomingTotal = this.getActivityIncomingTotal();
		const activityCounterTotal = this.getActivityCounterTotal();

		let html = '';
		if (isCurrentUserResponsibleToElement)
		{
			if (activityIncomingTotal > 0 && activityError > 0)
			{
				html = this.getActivityCounterHtml(
					activityCounterTotal,
					BX.UI.CounterStyle.FILLED_ALERT,
					true
				);
			}
			else if (activityError > 0)
			{
				html = this.getActivityCounterHtml(
					activityError,
					BX.UI.CounterStyle.FILLED_ALERT
				);
			}
			else if (activityIncomingTotal > 0)
			{
				html = this.getActivityCounterHtml(
					activityIncomingTotal,
					BX.UI.CounterStyle.FILLED_SUCCESS,
				);
			}
			else if (activityProgress > 0)
			{
				html = this.getActivityCounterHtml(0);
				html += '<span class="crm-kanban-item-activity-indicator"></span>';
			}
			else
			{
				html = this.getActivityCounterHtml(0);
			}

			return html;
		}

		if (activityCounterTotal > 0)
		{
			html = this.getActivityCounterHtml(this.getActivityCounterTotal());
		}
		else if (activityProgress > 0)
		{
			html = this.getActivityCounterHtml(0);
			html += '<span class="crm-kanban-item-activity-indicator crm-kanban-item-activity-indicator--grey"></span>';
		}
		else
		{
			html = this.getActivityCounterHtml(0);
		}

		return html;
	}

	getActivityCounterHtml(value = 0, style = BX.UI.CounterStyle.FILLED_NO_ACCENT, isDouble = false)
	{
		if (this.isActivityLimitIsExceeded())
		{
			const label = (new Label({
				value: `?`,
				style: LabelStyle.FILLED_NO_ACCENT,
			})).render();
			label.setAttribute('title', Loc.getMessage('CRM_KANBAN_ITEM_COUNTER_LIMIT_IS_EXCEEDED'));

			return label.outerHTML;
		}

		if (value === 0)
		{
			style = BX.UI.CounterStyle.FILLED_NO_ACCENT;
		}

		const counterNode = (new BX.UI.Counter({
			value: value,
			maxValue: 99,
			useAirDesign: true,
			style,
			isDouble,
		}).render());

		counterNode.setAttribute('data-testid', 'crm-kanban-item-activity-counter');

		const ariaLabel = this.getActivityCounterAriaLabel(value, style, isDouble);
		if (ariaLabel !== '')
		{
			// role=img makes the screen reader read the meaningful label instead of
			// the bare number, so the counter's meaning is conveyed without colour.
			counterNode.setAttribute('role', 'img');
			counterNode.setAttribute('aria-label', ariaLabel);
		}

		return counterNode.outerHTML;
	}

	/**
	 * Meaningful accessible name for the activity counter, derived from its
	 * style so the type (incoming / overdue / total) is distinguishable without
	 * relying on colour. Empty string for the neutral empty counter.
	 *
	 * @param {number} value
	 * @param {string} style
	 * @param {boolean} isDouble
	 * @returns {string}
	 */
	getActivityCounterAriaLabel(value, style, isDouble)
	{
		if (value <= 0)
		{
			return '';
		}

		if (style === BX.UI.CounterStyle.FILLED_SUCCESS)
		{
			return Loc.getMessagePlural('CRM_KANBAN_ACTIVITY_COUNTER_INCOMING', value, { '#COUNT#': value });
		}

		if (style === BX.UI.CounterStyle.FILLED_ALERT)
		{
			if (isDouble)
			{
				return `${Loc.getMessagePlural('CRM_KANBAN_ACTIVITY_COUNTER_TOTAL', value, { '#COUNT#': value })}. `
					+ Loc.getMessage('CRM_KANBAN_ACTIVITY_COUNTER_INCOMING_AND_OVERDUE');
			}

			return Loc.getMessagePlural('CRM_KANBAN_ACTIVITY_COUNTER_OVERDUE', value, { '#COUNT#': value });
		}

		return Loc.getMessagePlural('CRM_KANBAN_ACTIVITY_COUNTER_TOTAL', value, { '#COUNT#': value });
	}

	isActivityLimitIsExceeded()
	{
		return this.getGridData().isActivityLimitIsExceeded;
	}

	showTooltip(content, target, white)
	{
		this.hideTooltip();

		const blackOverlay = {
			background: 'black',
			opacity: 0,
		};
		const overlay = white ? blackOverlay : null;
		const className = `crm-kanban-without-tooltip ${white ? 'crm-kanban-without-tooltip-white' : 'crm-kanban-tooltip-animate'}`;

		this.popupTooltip = new Popup(
			`kanban_tooltip_${this.id}`,
			target,
			{
				className,
				content,
				overlay,
				focusTrap: false,
				offsetLeft: 14,
				darkMode: !white,
				closeByEsc: true,
				angle: true,
				autoHide: true,
				events: {
					onPopupClose: () => {
						Event.unbind(window, 'scroll', this.adjustPopup.bind(this));
					},
				},
			},
		);

		this.popupTooltip.show();

		Event.bind(window, 'scroll', this.adjustPopup.bind(this));
	}

	hideTooltip()
	{
		this.popupTooltip?.destroy();
	}

	createShadow()
	{
		return Tag.render`<div class="crm-kanban-item-shadow"></div>`;
	}

	removeHoverClass(itemBlock)
	{
		Dom.removeClass(itemBlock, 'crm-kanban-item-event');
		Dom.removeClass(itemBlock, 'crm-kanban-item-hover');
	}

	adjustPopup()
	{
		const popup = PopupManager.getCurrentPopup();

		if (popup && popup.isShown())
		{
			popup.adjustPosition();
		}
	}

	onDragDrop(itemNode)
	{
		this.dropChangedInPullRequest();
		this.dropColumnChangedInPullRequest();
		this.hideDragTarget();

		const draggableItem = this.getGrid().getItemByElement(itemNode);
		draggableItem.dropChangedInPullRequest();
		draggableItem.dropColumnChangedInPullRequest();

		const event = new BX.Kanban.DragEvent();
		event.setItem(draggableItem);
		event.setTargetColumn(this.getColumn());
		event.setTargetItem(this);

		BX.onCustomEvent(this.getGrid(), 'Kanban.Grid:onBeforeItemMoved', [event]);
		if (!event.isActionAllowed())
		{
			return;
		}

		void this.getGrid()
			.moveItem(draggableItem, this.getColumn(), this, true)
			.then((result) => {
				if (draggableItem.getColumn().getId() === this.getColumn().getId())
				{
					this.getGrid().resetMultiSelectMode();
					this.getGrid().cleanSelectedItems();
				}
			})
		;
	}

	onDragStart()
	{
		// this.grid.resetMultiSelectMode();

		if (this.dragElement)
		{
			return;
		}

		const openColumn = this.getGrid().getColumnWithOpenEditor();
		if (openColumn && openColumn.editor && openColumn.editor.hasChangedControls())
		{
			openColumn.closeQuickFormEditor();

			return;
		}

		if (!this.checked || this.grid.getChecked().length === 1)
		{
			this.grid.resetMultiSelectMode();
		}

		if (this.grid.getChecked().length > 1)
		{
			const moveItems = this.grid.getChecked().reverse();

			this.dragElement = BX.create('div', {
				props: {
					className: 'main-kanban-item-drag-multi',
				},
			});

			for (let i = 0; i < moveItems.length; i++)
			{
				BX.onCustomEvent(this.getGrid(), 'Kanban.Grid:onItemDragStart', [moveItems[i]]);

				const itemNode = moveItems[i].getContainer().cloneNode(true);
				Dom.style(itemNode, 'width', `${moveItems[i].getContainer().offsetWidth}px`);
				this.getContainer().maxHeight = `${moveItems[0].getContainer().offsetHeight}px`;
				Dom.append(itemNode, this.dragElement);
			}

			for (const moveItem of moveItems)
			{
				Dom.addClass(moveItem.getContainer(), 'main-kanban-item-disabled');
			}

			Dom.append(this.dragElement, document.body);

			return;
		}

		BX.onCustomEvent(this.getGrid(), 'Kanban.Grid:onItemDragStart', [this]);

		const container = this.getContainer();
		Dom.addClass(container, 'main-kanban-item-disabled');

		this.dragElement = container.cloneNode(true);

		Dom.style(this.dragElement, {
			position: 'absolute',
			width: `${this.getBodyContainer().offsetWidth}px`,
		});
		Dom.addClass(this.dragElement, 'main-kanban-item main-kanban-item-drag');

		Dom.append(this.dragElement, document.body);
	}

	makeDroppable()
	{
		if (!this.isDroppable())
		{
			return;
		}

		const itemContainer = this.getContainer();

		itemContainer.onbxdestdraghover = this.onDragEnter.bind(this);
		itemContainer.onbxdestdraghout = this.onDragLeave.bind(this);
		itemContainer.onbxdestdragfinish = this.onDragDrop.bind(this);
		itemContainer.onbxdestdragstop = this.onItemDragEnd.bind(this);

		jsDD.registerDest(itemContainer, 5);

		if (this.getGrid().getDragMode() !== BX.Kanban.DragMode.ITEM)
		{
			// when we load new items in drag mode
			this.disableDropping();
		}
	}

	getContactInfo(type)
	{
		const data = this.getData();

		return data[type];
	}

	getStageId()
	{
		return this.getData().stageId;
	}

	animate(params)
	{
		const duration = params.duration;
		const draw = params.draw;

		// linear function by default, you can set non-linear animation function in timing key
		const timing = (params.timing || function(timeFraction) {
			return timeFraction;
		});

		const useAnimation = ((params.useAnimation && !this.isAnimationInProgress) || false);

		const start = performance.now();

		return new Promise(
			(resolve) => {
				if (!useAnimation)
				{
					this.isAnimationInProgress = false;

					resolve();

					return;
				}

				// eslint-disable-next-line unicorn/no-this-assignment
				const item = this;
				item.isAnimationInProgress = true;

				requestAnimationFrame(function animate(time)
				{
					let timeFraction = (time - start) / duration;
					if (timeFraction > 1)
					{
						timeFraction = 1;
					}

					const progress = timing(timeFraction);
					draw(progress);

					if (timeFraction < 1)
					{
						requestAnimationFrame(animate);
					}

					if (progress === 1)
					{
						item.isAnimationInProgress = false;
						resolve();
					}
				});
			},
		);
	}

	setChangedInPullRequest()
	{
		this.changedInPullRequest = true;
	}

	dropChangedInPullRequest()
	{
		this.changedInPullRequest = false;
	}

	isChangedInPullRequest()
	{
		return (this.changedInPullRequest === true);
	}

	setColumnChangedInPullRequest()
	{
		this.columnChangedInPullRequest = true;
	}

	dropColumnChangedInPullRequest()
	{
		this.columnChangedInPullRequest = false;
	}

	isColumnChangedInPullRequest()
	{
		return (this.columnChangedInPullRequest === true);
	}

	/**
	 * Remembers the stages a drop zone capture works with: the one the card came from and the one
	 * the capture is moving it to. Both are needed to tell an outside stage change from the echo of
	 * the capture itself, and neither can be derived from the grid: the stage of a drop zone may
	 * also be a column of the grid (Kanban::isAlwaysShowInDropzone with the closed deals filter).
	 * @param {string|number} sourceStageId
	 * @param {string|number} targetStageId
	 * @returns {void}
	 */
	setCapturedStages(sourceStageId, targetStageId)
	{
		this.capturedStages = {
			sourceStageId: String(sourceStageId),
			targetStageId: String(targetStageId),
		};
	}

	/**
	 * @returns {?{sourceStageId: string, targetStageId: string}}
	 */
	getCapturedStages()
	{
		return this.capturedStages;
	}

	/**
	 * Ends the capture: the card is neither captured nor marked any more.
	 * @returns {void}
	 */
	dropCapturedStages()
	{
		this.capturedStages = null;
		this.stageChangedOutsideCapture = false;
	}

	setStageChangedOutsideCapture()
	{
		this.stageChangedOutsideCapture = true;
	}

	isStageChangedOutsideCapture()
	{
		return (this.stageChangedOutsideCapture === true);
	}

	setSettlingFromDropZone(stageId)
	{
		this.settlingFromDropZoneStage = String(stageId);
		this.reloadAfterSettlingFromDropZone = false;
	}

	isSettlingFromDropZone()
	{
		return (this.settlingFromDropZoneStage !== null);
	}

	getSettlingFromDropZoneStage()
	{
		return this.settlingFromDropZoneStage;
	}

	deferReloadAfterSettlingFromDropZone()
	{
		this.reloadAfterSettlingFromDropZone = true;
	}

	shouldReloadAfterSettlingFromDropZone()
	{
		return (this.reloadAfterSettlingFromDropZone === true);
	}

	dropSettlingFromDropZone()
	{
		this.settlingFromDropZoneStage = null;
		this.reloadAfterSettlingFromDropZone = false;
	}

	/**
	 * The undo took the card out of this drop zone stage: while the mark lives, a pull event that
	 * puts the card back into that very stage is the echo of the move the undo has already
	 * cancelled, and PullOperation ignores it. The mark dies on its own, so nothing has to be
	 * cleaned up on the paths the undo does not reach.
	 * @param {string} stageId
	 * @param {number} [ttl] milliseconds
	 * @returns {void}
	 */
	setRestoredFromDropZoneStage(stageId, ttl = Item.RESTORED_FROM_DROP_ZONE_TTL)
	{
		this.dropRestoredFromDropZoneStage();

		this.restoredFromDropZoneStage = String(stageId);
		this.restoredFromDropZoneTimeout = setTimeout(() => this.dropRestoredFromDropZoneStage(), ttl);
	}

	/**
	 * @returns {?string}
	 */
	getRestoredFromDropZoneStage()
	{
		return this.restoredFromDropZoneStage;
	}

	/**
	 * @returns {void}
	 */
	dropRestoredFromDropZoneStage()
	{
		if (this.restoredFromDropZoneTimeout)
		{
			clearTimeout(this.restoredFromDropZoneTimeout);
		}

		this.restoredFromDropZoneStage = null;
		this.restoredFromDropZoneTimeout = null;
	}

	/**
	 * Remembers the move of the card between columns (Grid.movePromisedItem) until it lands: the
	 * card leaves its column at once but joins the target one only when the animation of the
	 * removal ends, so meanwhile neither its column nor the totals are final.
	 * @param {Promise} promise
	 * @param {BX.CRM.Kanban.Column} targetColumn
	 * @returns {void}
	 */
	setMovePromise(promise, targetColumn)
	{
		this.movePromise = promise;
		this.moveTargetColumn = targetColumn;

		const forgetMove = () => {
			if (this.movePromise === promise)
			{
				this.movePromise = null;
				this.moveTargetColumn = null;
			}
		};
		promise.then(forgetMove).catch(forgetMove);
	}

	/**
	 * @returns {boolean}
	 */
	isItemMoveDisabled()
	{
		const grid = this.getGrid();

		if (!grid.options.canChangeItemStage)
		{
			return true;
		}

		if (
			grid.getData().viewMode === ViewMode.MODE_ACTIVITIES
			&& this.getActivityIncomingTotal() > 0
		)
		{
			return true;
		}

		const itemColumnData = this.getColumn().getData();

		return (grid.getTypeInfoParam('disableMoveToWin') && itemColumnData.type === 'WIN');
	}

	/**
	 * @returns {boolean}
	 */
	isCountable()
	{
		return (this.countable ?? true);
	}

	/**
	 * @returns {boolean}
	 */
	isDraggable()
	{
		return ((this.draggable ?? true) && this.getGrid().canSortItems());
	}

	/**
	 * @returns {boolean}
	 */
	isDroppable()
	{
		return (this.droppable ?? true);
	}

	/**
	 * @returns {{PHONE: (boolean), EMAIL: (boolean), IM: (boolean), WEB: (boolean)}}
	 */
	getRequiredFm()
	{
		return {
			PHONE: this.isRequiredFmField('PHONE'),
			EMAIL: this.isRequiredFmField('EMAIL'),
			IM: this.isRequiredFmField('IM'),
			WEB: this.isRequiredFmField('WEB'),
		};
	}

	/**
	 * @param {string} fieldName
	 * @returns {boolean}
	 */
	isRequiredFmField(fieldName)
	{
		const data = this.getData();

		if (fieldName === 'PHONE')
		{
			return data.required_fm?.PHONE ?? true;
		}

		if (fieldName === 'EMAIL')
		{
			return data.required_fm?.EMAIL ?? true;
		}

		if (fieldName === 'IM')
		{
			return data.required_fm?.IM ?? true;
		}

		if (fieldName === 'WEB')
		{
			return data.required_fm?.WEB ?? true;
		}

		return false;
	}

	isValidFmFieldName(fieldName)
	{
		const fieldNames = ['PHONE', 'EMAIL', 'IM', 'WEB'];

		return fieldNames.includes(fieldName);
	}

	getCurrentUser()
	{
		const userId = this.getGrid().getData().userId;
		const currentUser = this.getGridData().currentUser;
		if (Type.isObject(currentUser) && userId > 0)
		{
			currentUser.userId = userId;
		}

		return currentUser;
	}

	/**
	 * @returns {number}
	 */
	getActivityIncomingTotal()
	{
		return this.getData().activityIncomingTotal ?? 0;
	}

	/**
	 * @returns {number}
	 */
	getActivityCounterTotal()
	{
		return this.getData().activityCounterTotal ?? 0;
	}

	/**
	 * @returns {number}
	 */
	getActivityErrorTotal()
	{
		return this.getData().activityErrorTotal ?? 0;
	}

	/**
	 * @returns {number}
	 */
	getActivityProgress()
	{
		return this.getData().activityProgress ?? 0;
	}

	/**
	 * @returns {number}
	 */
	getActivityError()
	{
		return this.getData().activityError ?? 0;
	}

	/**
	 * @returns {Object}
	 */
	getActivitiesByUser()
	{
		return this.getData().activitiesByUser ?? {};
	}

	/**
	 * @returns {Object[]}
	 */
	getBadges()
	{
		return this.getData().badges ?? [];
	}

	/**
	 * @returns {string}
	 */
	getContactId()
	{
		return this.getData().contactId ?? '';
	}

	/**
	 * @returns {string}
	 */
	getCompanyId()
	{
		return this.getData().companyId ?? '';
	}

	/**
	 * @returns {string}
	 */
	getContactType()
	{
		return this.getData().contactType ?? '';
	}

	/**
	 * @returns {BX.CRM.Kanban.Grid}
	 */
	getGrid()
	{
		return super.getGrid();
	}

	/**
	 * @returns {Object}
	 * @property {Object[]} activitiesByUser
	 * @property {number} activityCounterTotal
	 * @property {number} activityError
	 * @property {number} activityIncomingTotal
	 * @property {number} activityProgress
	 * @property {number} activityErrorTotal
	 * @property {string} activityStageId
	 * @property {string} assignedBy
	 * @property {Object[]} badges
	 * @property {Object} calendarSettings
	 * @property {Object} colorSettings
	 * @property {string} columnId
	 * @property {string} companyId
	 * @property {string} contactId
	 * @property {string} contactType
	 * @property {string} currency
	 * @property {string} date
	 * @property {string} dateCreate
	 * @property {boolean} draggable
	 * @property {string} entity_currency
	 * @property {string} entity_price
	 * @property {Object[]} fields
	 * @property {string} id
	 * @property {boolean} isAutomationDebugItem
	 * @property {Object} lastActivity
	 * @property {string} link
	 * @property {string} modifyById
	 * @property {string} name
	 * @property {number} page
	 * @property {string} pingSettings
	 * @property {number} price
	 * @property {string} price_formatted
	 * @property {Object[]} required
	 * @property {Object[]} required_fm
	 * @property {boolean} return
	 * @property {boolean} returnApproach
	 * @property {Object} sort
	 * @property {string | null} special_type
	 * @property {string | null} contactTooltip
	 * @property {string | null} companyTooltip
	 */
	getData()
	{
		return super.getData();
	}
}
