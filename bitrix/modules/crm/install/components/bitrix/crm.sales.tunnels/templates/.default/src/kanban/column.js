import {Dom, Type, Tag, Event, Loc} from 'main.core';
import { getStageTextColor } from 'crm.stage.color';
import {Kanban} from 'main.kanban';
import { Hint } from 'ui.hint';
import createStub from './internal/create-stub';
import Marker from '../marker/marker';
import isLinkInSameCategory from '../internal/is-link-in-same-category';
import isCycleLink from '../internal/is-cycle-link';
import {
	canOpenStageEditorFromEvent,
	clearLegacyStageTitleHint,
	finalizeStageTitleRender,
	getStageEditorInteractionNode,
	getStageTooltipBindElement,
	getStageTooltipInteractionNode,
	getStageDescription,
	loadStageDescriptionTooltipForColumn,
	openStageEditorForColumn,
	shouldShowStageTooltipForControl,
	shouldRestoreStageTooltipAfterControl,
} from '../manager/internal/stage-editor-adapter';

if (BX.Kanban.Pagination)
{
	BX.Kanban.Pagination.prototype.adjust = () => {};
}

export default class Column extends Kanban.Column
{
	constructor(options)
	{
		super(options);

		this.currentName = this.getName();
		this.stageDescriptionTooltip = null;
		this.stageDescriptionTooltipRequestId = 0;
		this.handleStageTitleMouseEnter = this.handleStageTitleMouseEnter.bind(this);
		this.handleStageTitleMouseLeave = this.handleStageTitleMouseLeave.bind(this);
		this.handleStageTitleFocusIn = this.handleStageTitleFocusIn.bind(this);
		this.handleStageTitleFocusOut = this.handleStageTitleFocusOut.bind(this);
		this.handleStageTitleMouseDown = this.handleStageTitleMouseDown.bind(this);
		this.handleStageTitleClick = this.handleStageTitleClick.bind(this);
		this.handleStageTitleKeyDown = this.handleStageTitleKeyDown.bind(this);
		this.handleAddColumnButtonMouseEnter = this.handleAddColumnButtonMouseEnter.bind(this);
		this.handleAddColumnButtonMouseLeave = this.handleAddColumnButtonMouseLeave.bind(this);

		this.marker = new Marker({
			dispatcher: this.getDot(),
			receiver: this.getHeader(),
			point: this.getDot(),
			container: this.getData().appContainer,
			intermediateXPoints: () => this.getIntermediateXPoints(),
			name: `${this.getData().categoryName} (${this.getName()})`,
			data: {
				column: this,
			},
		});

		this.marker
			.subscribe('Marker:dragStart', this.onMarkerDragStart.bind(this))
			.subscribe('Marker:receiver:dragOver', this.onMarkerDragOver.bind(this))
			.subscribe('Marker:receiver:dragOut', this.onMarkerDragOut.bind(this))
			.subscribe('Marker:dragEnd', this.onMarkerDragEnd.bind(this))
			.subscribe('Marker:linkFrom', this.onMarkerLinkFrom.bind(this))
			.subscribe('Marker:stubLinkFrom', this.onMarkerStubLinkFrom.bind(this))
			.subscribe('Marker:linkTo', this.onMarkerLinkTo.bind(this))
			.subscribe('Marker:stubLinkTo', this.onMarkerStubLinkTo.bind(this))
			.subscribe('Marker:removeLinkFrom', this.onRemoveLinkFrom.bind(this))
			.subscribe('Marker:changeRobotAction', this.onChangeRobotAction.bind(this))
			.subscribe('Marker:editLink', this.onEditLink.bind(this))
			.subscribe('Marker:unlink', this.onMarkerUnlink.bind(this))
			.subscribe('Marker:unlinkStub', this.onMarkerUnlinkStub.bind(this))
			.subscribe('Marker:error', this.onMarkerError.bind(this));


		this.handleStageMouseEnter = this.handleStageMouseEnter.bind(this);
		this.handleStageMouseLeave = this.handleStageMouseLeave.bind(this);
		this.onTransitionStart = this.onTransitionStart.bind(this);
		this.onTransitionEnd = this.onTransitionEnd.bind(this);
	}

	isAllowedTransitionProperty(propertyName)
	{
		return [
			'width',
			'min-width',
			'max-width',
			'transform',
		].includes(propertyName);
	}

	onTransitionStart(event)
	{
		if (
			event.srcElement === this.getContainer()
			&& this.isAllowedTransitionProperty(event.propertyName)
		)
		{
			cancelAnimationFrame(this.transitionFrameId);
			const adjustLinks = () => {
				Marker.adjustLinks();
				this.transitionFrameId = requestAnimationFrame(adjustLinks);
			};
			this.transitionFrameId = requestAnimationFrame(adjustLinks);
		}
	}

	onTransitionEnd(event)
	{
		if (
			event.srcElement === this.getContainer()
			&& this.isAllowedTransitionProperty(event.propertyName)
		)
		{
			cancelAnimationFrame(this.transitionFrameId);
			this.transitionFrameId = null;
			if (this.stageHoverStyles)
			{
				this.layout.container.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			}
			this.releaseStageWidths();
			Marker.adjustLinks();
		}
	}

	setOptions(options: {name?: string; color?: string; data?: {[p: string]: any}; total?: number})
	{
		super.setOptions(options);

		if (Type.isFunction(options.data.onLink))
		{
			this.onLinkHandler = options.data.onLink;
		}

		if (Type.isFunction(options.data.onRemoveLinkFrom))
		{
			this.onRemoveLinkFromHandler = options.data.onRemoveLinkFrom;
		}

		if (Type.isFunction(options.data.onChangeRobotAction))
		{
			this.onChangeRobotAction = options.data.onChangeRobotAction;
		}

		if (Type.isFunction(options.data.onEditLink))
		{
			this.onEditLinkhandler = options.data.onEditLink;
		}

		if (Type.isFunction(options.data.onNameChange))
		{
			this.onNameChangeHandler = options.data.onNameChange;
		}

		if (Type.isFunction(options.data.onColorChange))
		{
			this.onColorChangeHandler = options.data.onColorChange;
		}

		if (Type.isFunction(options.data.onAddColumn))
		{
			this.onAddColumnHandler = options.data.onAddColumn;
		}

		if (Type.isFunction(options.data.onEdit))
		{
			this.onEditHandler = options.data.onEdit;
		}

		if (Type.isFunction(options.data.onRemove))
		{
			this.onRemoveHandler = options.data.onRemove;
		}

		if (Type.isFunction(options.data.onChange))
		{
			this.onChangeHandler = options.data.onChange;
		}

		if (Type.isFunction(options.data.onError))
		{
			this.onErrorHandler = options.data.onError;
		}

		if (this.marker)
		{
			this.marker.container = this.getData().appContainer;
			if (Type.isFunction(this.marker.cache.clear))
			{
				this.marker.cache.clear();
			}
		}
	}

	onMarkerError(event)
	{
		this.onErrorHandler(event.data);
	}

	onEditLink(event)
	{
		this.onEditLinkhandler(event.data);
	}

	onMarkerLinkFrom(event)
	{
		this.onLinkHandler(event.data);
		this.activateDot();
	}

	onMarkerStubLinkFrom()
	{
		this.activateStubDot();
	}

	onMarkerStubLinkTo()
	{
		this.activateStubDot();
	}

	onRemoveLinkFrom(event)
	{
		this.onRemoveLinkFromHandler(event.data);
	}

	onMarkerLinkTo()
	{
		this.activateDot();
	}

	getIntermediateXPoints()
	{
		const {
			progressStagesGroup,
			successStagesGroup,
			failStagesGroup,
		} = this.getData().stagesGroups;

		const progressRect = progressStagesGroup.getBoundingClientRect();
		const successRect = successStagesGroup.getBoundingClientRect();
		const failRect = failStagesGroup.getBoundingClientRect();

		const offset = 15;

		return [
			progressRect.left + offset,
			successRect.left - offset,
			successRect.left + offset,
			successRect.right - offset,
			successRect.right + offset,
			failRect.right - (offset / 2),
		];
	}

	onMarkerDragStart()
	{
		this.activateDot();
	}

	onMarkerDragOver(event: Event.BaseEvent)
	{
		if (isLinkInSameCategory(event) || isCycleLink(event))
		{
			event.preventDefault();
			this.disallowDot();
			return;
		}

		this.allowDot();
		this.highlightDot();
	}

	onMarkerDragOut()
	{
		this.allowDot();
		this.unhighlightDot();
	}

	onMarkerDragEnd(event: Event.BaseEvent)
	{
		if (!this.marker.isLinked())
		{
			this.deactivateDot();
		}

		if (event.data.from && event.data.to)
		{
			if (isLinkInSameCategory(event) || isCycleLink(event))
			{
				event.preventDefault();
			}
		}
	}

	onMarkerUnlink()
	{
		this.deactivateDot();
		this.deactivateStubDot();
	}

	onMarkerUnlinkStub()
	{
		this.deactivateStubDot();
	}

	activateDot()
	{
		Dom.addClass(this.getDot(), 'crm-st-kanban-column-dot-active');
	}

	deactivateDot()
	{
		Dom.removeClass(this.getDot(), 'crm-st-kanban-column-dot-active');
	}

	activateStubDot()
	{
		Dom.addClass(this.getDot(), 'crm-st-kanban-column-dot-active-stub');
	}

	deactivateStubDot()
	{
		Dom.removeClass(this.getDot(), 'crm-st-kanban-column-dot-active-stub');
	}

	highlightDot()
	{
		Dom.addClass(this.getDot(), 'crm-st-kanban-column-dot-highlight');
	}

	unhighlightDot()
	{
		Dom.removeClass(this.getDot(), 'crm-st-kanban-column-dot-highlight');
	}

	allowDot()
	{
		Dom.removeClass(this.getDot(), 'crm-st-kanban-column-dot-disallow');
	}

	disallowDot()
	{
		Dom.addClass(this.getDot(), 'crm-st-kanban-column-dot-disallow');
	}

	getBody()
	{
		return createStub();
	}

	getDot()
	{
		if (!Type.isDomNode(this.dot))
		{
			const title = Loc.getMessage('CRM_ST_DOT_TITLE');
			this.dot = Tag.render`<div class="crm-st-kanban-column-dot"
				data-testid="crm-sales-tunnels-stage-dot" title="${title}">
				<span class="crm-st-kanban-column-dot-disallow-icon"> </span>
				<span class="crm-st-kanban-column-dot-pulse"> </span>
			</div>`;
		}

		return this.dot;
	}

	getHeader()
	{
		const header = super.getHeader();

		if (!this.headerDotted)
		{
			this.headerDotted = true;

			const dot = this.getDot();

			Event.bind(dot, 'mousedown', (event) => event.stopPropagation());
			Event.bind(dot, 'mouseup', (event) => event.stopPropagation());
			Event.bind(dot, 'mousemove', (event) => event.stopPropagation());

			Dom.append(dot, header);
		}

		return header;
	}

	renderTitle()
	{
		const title = super.renderTitle();
		Dom.style(this.layout.titleArrow, 'pointer-events', 'none');
		Dom.style(this.layout.editForm, 'pointer-events', 'none');

		return finalizeStageTitleRender(this, title, getStageTextColor(this.getColor()));
	}

	bindStageInteractions()
	{
		const titleNode = this.layout?.info;
		const editorInteractionNode = getStageEditorInteractionNode(this);
		const tooltipInteractionNode = getStageTooltipInteractionNode(this);
		if (
			!Type.isElementNode(titleNode)
			|| !Type.isElementNode(editorInteractionNode)
			|| !Type.isElementNode(tooltipInteractionNode)
		)
		{
			return;
		}

		Event.unbind(titleNode, 'mouseenter', this.handleStageTitleMouseEnter);
		Event.unbind(titleNode, 'mouseleave', this.handleStageTitleMouseLeave);
		Event.unbind(titleNode, 'mousedown', this.handleStageTitleMouseDown);
		Event.unbind(titleNode, 'click', this.handleStageTitleClick);
		Event.unbind(titleNode, 'keydown', this.handleStageTitleKeyDown);
		Event.unbind(tooltipInteractionNode, 'mouseenter', this.handleStageTitleMouseEnter);
		Event.unbind(tooltipInteractionNode, 'mouseleave', this.handleStageTitleMouseLeave);
		Event.unbind(tooltipInteractionNode, 'focusin', this.handleStageTitleFocusIn);
		Event.unbind(tooltipInteractionNode, 'focusout', this.handleStageTitleFocusOut);
		Event.unbind(tooltipInteractionNode, 'mousedown', this.handleStageTitleMouseDown);
		Event.unbind(editorInteractionNode, 'click', this.handleStageTitleClick);
		Event.unbind(editorInteractionNode, 'keydown', this.handleStageTitleKeyDown);
		Event.bind(tooltipInteractionNode, 'mouseenter', this.handleStageTitleMouseEnter);
		Event.bind(tooltipInteractionNode, 'mouseleave', this.handleStageTitleMouseLeave);
		Event.bind(tooltipInteractionNode, 'focusin', this.handleStageTitleFocusIn);
		Event.bind(tooltipInteractionNode, 'focusout', this.handleStageTitleFocusOut);
		Event.bind(tooltipInteractionNode, 'mousedown', this.handleStageTitleMouseDown);
		Event.bind(editorInteractionNode, 'click', this.handleStageTitleClick);
		Event.bind(editorInteractionNode, 'keydown', this.handleStageTitleKeyDown);

		titleNode.removeAttribute('title');
		editorInteractionNode.removeAttribute('role');
		editorInteractionNode.removeAttribute('tabindex');
		editorInteractionNode.removeAttribute('aria-haspopup');
		this.clearDefaultStageTitleHint();
		editorInteractionNode.dataset.testid = `crm-sales-tunnels-stage-title-${this.getId()}`;
		if (this.getData().areStagesEditable)
		{
			editorInteractionNode.setAttribute('role', 'button');
			editorInteractionNode.setAttribute('tabindex', '0');
			editorInteractionNode.setAttribute('aria-haspopup', 'dialog');
		}
		else if (Type.isStringFilled(getStageDescription(this)) || this.isStageTitleCropped())
		{
			tooltipInteractionNode.setAttribute('tabindex', '0');
		}
	}

	handleStageTitleMouseEnter()
	{
		this.clearDefaultStageTitleHint();
		if (this.stageEditorOpened)
		{
			this.closeStageDescriptionTooltip();

			return;
		}

		this.showStageDescriptionTooltip();
	}

	addTitleHint(element)
	{
		this.clearDefaultStageTitleHint(element);
	}

	clearDefaultStageTitleHint(element = this.layout?.info)
	{
		clearLegacyStageTitleHint(element, Hint);
	}

	handleStageTitleMouseLeave()
	{
		this.stageDescriptionTooltipRequestId++;
		this.stageDescriptionTooltip?.hide();
	}

	handleStageTitleFocusIn()
	{
		this.handleStageTitleMouseEnter();
	}

	handleStageTitleFocusOut()
	{
		this.handleStageTitleMouseLeave();
	}

	handleStageTitleMouseDown()
	{
		this.closeStageDescriptionTooltip();
	}

	handleAddColumnButtonMouseEnter(event)
	{
		if (shouldShowStageTooltipForControl(this, event.target))
		{
			this.handleStageTitleMouseEnter();
		}
	}

	handleAddColumnButtonMouseLeave(event)
	{
		if (shouldRestoreStageTooltipAfterControl(this, event.relatedTarget))
		{
			this.handleStageTitleMouseEnter();
		}
	}

	handleStageTitleClick(event)
	{
		if (
			!this.getData().areStagesEditable
			|| !Type.isFunction(this.onEditHandler)
			|| !canOpenStageEditorFromEvent(this, event)
		)
		{
			return;
		}

		this.closeStageDescriptionTooltip();
		event.preventDefault();
		event.stopPropagation();
		this.onEditHandler(this);
	}

	handleStageTitleKeyDown(event)
	{
		if (!['Enter', ' '].includes(event.key))
		{
			return;
		}

		this.handleStageTitleClick(event);
	}

	showStageDescriptionTooltip()
	{
		const requestId = ++this.stageDescriptionTooltipRequestId;
		loadStageDescriptionTooltipForColumn(this).then((Tooltip) => {
			if (requestId !== this.stageDescriptionTooltipRequestId || !Tooltip)
			{
				return;
			}

			this.stageDescriptionTooltip ??= new Tooltip();
			this.stageDescriptionTooltip.show({
				bindElement: this.getStageDescriptionTooltipBindElement(),
				focusElement: getStageTooltipInteractionNode(this),
				name: this.getName(),
				description: getStageDescription(this),
				showName: this.isStageTitleCropped(),
			});
		});
	}

	getStageDescriptionTooltipBindElement()
	{
		return getStageTooltipBindElement(this);
	}

	isStageTitleCropped()
	{
		const titleText = this.layout?.nameInner;

		return Type.isElementNode(titleText) && titleText.offsetWidth < titleText.scrollWidth;
	}

	closeStageDescriptionTooltip()
	{
		this.stageDescriptionTooltipRequestId++;
		this.stageDescriptionTooltip?.hideImmediately();
	}

	getSubTitle()
	{
		return createStub();
	}

	getContainer()
	{
		const container = super.getContainer();
		Dom.addClass(container, 'crm-st-kanban-column');

		Event.bind(container, 'transitionstart', this.onTransitionStart);
		Event.bind(container, 'transitionend', this.onTransitionEnd);
		Event.bind(container, 'transitioncancel', this.onTransitionEnd);
		Event.bind(container, 'mouseenter', this.handleStageMouseEnter);
		Event.bind(container, 'mouseleave', this.handleStageMouseLeave);

		return container;
	}

	onGridRender(event)
	{
		super.onGridRender(event);
		const grid = event.getData()[0];
		if (grid !== this.getGrid() || grid.getColumns()[0] !== this)
		{
			return;
		}

		const container = this.getContainer();
		const group = Object.values(this.getData().stagesGroups).find((stageGroup) => stageGroup.contains(container));
		const content = grid.getGridContainer();
		if (group && content.scrollWidth > content.clientWidth)
		{
			const listStyle = getComputedStyle(group.querySelector('.crm-st-category-stages-list'));
			const minWidth = content.scrollWidth + parseFloat(listStyle.paddingLeft) + parseFloat(listStyle.paddingRight);
			const groupMinWidth = getComputedStyle(group).minWidth;
			Dom.style(group, 'min-width', `max(${groupMinWidth === 'auto' ? '0px' : groupMinWidth}, ${minWidth}px)`);
		}
	}

	handleStageMouseEnter()
	{
		const container = this.getContainer();
		Dom.style(this.layout.addColumnButton, 'pointer-events', 'auto');
		const name = this.layout.nameInner;
		const info = this.layout.info;
		if (
			!this.getData().areStagesEditable
			|| !Type.isElementNode(name)
			|| !Type.isElementNode(info)
			|| this.stageHoverStyles
		)
		{
			return;
		}

		if (container.closest('.crm-st-category-stages-group-success'))
		{
			this.stageHoverMaxWidth = this.getInlineStyle(container, 'max-width');
			Dom.style(container, 'max-width', `${container.offsetWidth}px`);
		}

		if (this.layout.editButton)
		{
			this.stageHoverEditStyle = this.layout.editButton.getAttribute('style');
			Dom.style(this.layout.editButton, { width: '19px', flexShrink: 0, opacity: 0.4 });
		}

		const infoStyle = getComputedStyle(info);
		let rightMargin = parseFloat(infoStyle.marginRight);
		const addButton = this.layout.addColumnButton;
		if (Type.isElementNode(addButton) && addButton.offsetWidth > 0)
		{
			const addStyle = getComputedStyle(addButton);
			rightMargin = Math.max(rightMargin, parseFloat(addStyle.width) + parseFloat(addStyle.right) + 2);
		}

		const nameStyle = getComputedStyle(this.layout.name);
		const containerStyle = getComputedStyle(container);
		const titleStyle = getComputedStyle(this.layout.title);
		const horizontalPadding = parseFloat(containerStyle.paddingLeft) + parseFloat(containerStyle.paddingRight)
			+ parseFloat(titleStyle.paddingLeft) + parseFloat(titleStyle.paddingRight);
		const minWidth = Math.ceil(
			parseFloat(infoStyle.marginLeft) + rightMargin + parseFloat(nameStyle.marginRight) + 19 + horizontalPadding + 2,
		);
		if (minWidth <= container.offsetWidth || container.closest('.crm-st-category-stages-group-success'))
		{
			return;
		}

		const grid = this.getGrid();
		const owner = grid.stageHover?.owner;
		if (owner && owner !== this)
		{
			owner.handleStageMouseLeave();
		}
		const frozen = grid.stageHover?.columns ?? [];
		const stale = frozen.length > 0 && (
			!frozen.some((column) => column.node === container) || frozen.some((column) => !column.node.isConnected)
		);
		if (stale)
		{
			this.releaseStageWidths();
		}
		grid.stageHover ??= this.freezeStageWidths();
		const { columns, groupWidth } = grid.stageHover;
		const current = columns.find((column) => column.node === container);
		const room = columns.reduce((sum, column) => (
			column === current ? sum : sum + Math.max(0, column.width - column.floor)
		), 0);
		grid.stageHover.owner = this;
		this.stageHoverStyles = { marginRight: this.getInlineStyle(info, 'margin-right') };
		const shortage = Math.max(0, minWidth - current.width - room);
		this.resizeStageGroup(groupWidth + shortage);
		Dom.style(container, { flex: `0 0 ${current.width}px`, minWidth: `${minWidth}px` });
		Dom.style(info, 'margin-right', `${rightMargin}px`);
		Marker.adjustLinks();
	}

	resizeStageGroup(width: number): void
	{
		Dom.style(this.getGrid().stageHover.group, { minWidth: `${width}px`, maxWidth: `${width}px` });
	}

	// eslint-disable-next-line max-len
	freezeStageWidths(): { columns: Array<Object>, group: HTMLElement, groupStyles: Object, groupWidth: number, owner: ?Column, releaseTimeoutId?: number }
	{
		const group = Object.values(this.getData().stagesGroups)
			.find((stageGroup) => stageGroup.contains(this.getContainer()))
		;
		const groupStyles = {
			minWidth: this.getInlineStyle(group, 'min-width'),
			maxWidth: this.getInlineStyle(group, 'max-width'),
			transition: this.getInlineStyle(group, 'transition'),
		};
		const groupWidth = group.offsetWidth;
		const columns = this.getGrid().getColumns().map((column) => {
			const node = column.getContainer();
			const width = node.getBoundingClientRect().width;

			return {
				node,
				width,
				floor: Math.min(width, 30),
				flex: this.getInlineStyle(node, 'flex'),
				minWidth: this.getInlineStyle(node, 'min-width'),
				transition: this.getInlineStyle(node, 'transition'),
			};
		});
		Dom.style(group, { minWidth: `${groupWidth}px`, maxWidth: `${groupWidth}px` });
		columns.forEach(({ node, width, floor }) => {
			Dom.style(node, { flex: `0 1 ${width}px`, minWidth: `${floor}px`, transition: 'none' });
		});
		group.getBoundingClientRect();
		columns.forEach(({ node, transition }) => Dom.style(node, 'transition', transition));
		Dom.style(group, 'transition', 'min-width 200ms ease, max-width 200ms ease');

		return { columns, group, groupStyles, groupWidth, owner: null };
	}

	releaseStageWidths()
	{
		const state = this.getGrid().stageHover;
		if (!state || state.owner)
		{
			return;
		}

		state.columns.forEach(({ node, flex, minWidth }) => {
			Dom.style(node, { flex, minWidth, transition: 'none' });
		});
		Dom.style(state.group, state.groupStyles);
		state.group.getBoundingClientRect();
		state.columns.forEach(({ node, transition }) => Dom.style(node, 'transition', transition));
		clearTimeout(state.releaseTimeoutId);
		this.getGrid().stageHover = null;
		Marker.adjustLinks();
	}

	handleStageMouseLeave()
	{
		Dom.style(this.layout.addColumnButton, 'pointer-events', 'none');
		const state = this.getGrid()?.stageHover;
		if (this.stageHoverStyles)
		{
			const current = state.columns.find((column) => column.node === this.getContainer());
			Dom.style(this.getContainer(), { flex: `0 1 ${current.width}px`, minWidth: `${current.floor}px` });
			this.resizeStageGroup(state.groupWidth);
			Dom.style(this.layout.info, 'margin-right', this.stageHoverStyles.marginRight);
			this.stageHoverStyles = null;
			state.owner = null;
			Marker.adjustLinks();
			clearTimeout(state.releaseTimeoutId);
			state.releaseTimeoutId = setTimeout(() => this.releaseStageWidths(), 250);
		}

		if (this.stageHoverMaxWidth !== undefined)
		{
			Dom.style(this.getContainer(), 'max-width', this.stageHoverMaxWidth || null);
			this.stageHoverMaxWidth = undefined;
		}

		if (this.layout.editButton && this.stageHoverEditStyle !== undefined)
		{
			if (this.stageHoverEditStyle === null)
			{
				this.layout.editButton.removeAttribute('style');
			}
			else
			{
				this.layout.editButton.setAttribute('style', this.stageHoverEditStyle);
			}
			this.stageHoverEditStyle = undefined;
		}
	}

	getInlineStyle(element, property)
	{
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-style -- Preserve responsive inline overrides.
		return element.style.getPropertyValue(property);
	}

	destroy()
	{
		this.handleStageMouseLeave();
		cancelAnimationFrame(this.transitionFrameId);
		Event.unbind(this.layout.container, 'transitionstart', this.onTransitionStart);
		Event.unbind(this.layout.container, 'transitionend', this.onTransitionEnd);
		Event.unbind(this.layout.container, 'transitioncancel', this.onTransitionEnd);
		Event.unbind(this.layout.container, 'mouseenter', this.handleStageMouseEnter);
		Event.unbind(this.layout.container, 'mouseleave', this.handleStageMouseLeave);
		this.closeStageDescriptionTooltip();
		super.destroy();
	}

	getTotalItem()
	{
		this.layout.total = createStub();
		return this.layout.total;
	}

	getAddColumnButton()
	{
		const button = super.getAddColumnButton();
		button.setAttribute('data-testid', 'crm-sales-tunnels-stage-add-btn');
		Dom.style(button, 'pointer-events', this.stageHoverStyles ? 'auto' : 'none');
		Event.unbind(button, 'mouseenter', this.handleAddColumnButtonMouseEnter);
		Event.unbind(button, 'mouseleave', this.handleAddColumnButtonMouseLeave);
		Event.bind(button, 'mouseenter', this.handleAddColumnButtonMouseEnter);
		Event.bind(button, 'mouseleave', this.handleAddColumnButtonMouseLeave);

		return button;
	}

	getEditButton()
	{
		const button = super.getEditButton();
		button.setAttribute('data-testid', 'crm-sales-tunnels-stage-edit-btn');

		return button;
	}

	handleTextBoxBlur(event)
	{
		super.handleTextBoxBlur(event);

		setTimeout(() => {
			if (this.currentName !== this.getName())
			{
				this.onNameChangeHandler(this);
				this.currentName = this.getName();

				Tag.attrs(this.getHeader())`
					title: ${this.getName()};
				`;
			}
		}, 500);
	}

	onColorSelected(color)
	{
		super.onColorSelected(color);
		this.onColorChangeHandler(this);
	}

	handleAddColumnButtonClick(event)
	{
		event?.preventDefault();
		this.closeStageDescriptionTooltip();
		this.onAddColumnHandler(this);
	}

	switchToEditMode()
	{
		if (openStageEditorForColumn(this))
		{
			return;
		}

		super.switchToEditMode();
		Dom.style(this.layout.editForm, 'pointer-events', 'auto');
	}

	handleRemoveButtonClick(event: any)
	{
		this.getConfirmDialog().setContent(Loc.getMessage('CRM_ST_CONFIRM_STAGE_REMOVE_TEXT'));
		super.handleRemoveButtonClick(event);
	}

	handleConfirmButtonClick() {
		// @todo refactoring

		const event = new Event.BaseEvent({
			data: {
				column: this,
				onConfirm: () => {
					Marker.getAllLinks()
						.forEach((link) => {
							if (String(link.to.data.column.id) === String(this.id))
							{
								link.from.removeLink(link);
							}

							if (String(link.from.data.column.id) === String(this.id))
							{
								link.from.removeLink(link);
							}
						});

					super.handleConfirmButtonClick();
					setTimeout(() => {
						Marker.removeAllLinks();
						Marker.restoreAllLinks();
					});
				},
				onCancel: () => {
					this.getConfirmDialog().close();
				}
			},
		});

		this.onRemoveHandler(event);
	}

	applyEditMode()
	{
		const title = BX.util.trim(this.getTitleTextBox().value);
		const colorChanged = this.colorChanged;
		let titleChanged = false;
		if (title.length > 0 && this.getName() !== title)
		{
			titleChanged = true;
		}

		super.applyEditMode();
		Dom.style(this.layout.editForm, 'pointer-events', 'none');

		if (titleChanged || colorChanged)
		{
			this.onChangeHandler(this);
		}

		Marker.adjustLinks();
	}

	onColumnDrag(x, y)
	{
		super.onColumnDrag(x, y);
		Marker.adjustLinks();
	}

	onColumnDragStart()
	{
		this.stageDragging = true;
		super.onColumnDragStart();
	}

	onColumnDragStop(x, y)
	{
		super.onColumnDragStop(x, y);
		setTimeout(() => {
			this.stageDragging = false;
		});
	}

	resetRectArea()
	{
		super.resetRectArea();

		clearTimeout(this.resetRectAreaTimeoutId);
		this.resetRectAreaTimeoutId = setTimeout(() => {
			Marker.adjustLinks();
		}, 200);
	}
}
