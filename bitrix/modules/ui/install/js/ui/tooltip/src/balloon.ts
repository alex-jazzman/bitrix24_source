import { Type, Text, ajax, Loc, Event, Dom } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';

import { Tooltip } from './tooltip';
import {
	type ElementCoords,
	type TooltipAnchorParams,
	type TooltipBalloonParams,
	type TooltipDataResponse,
	type TooltipFailedResponse,
	type TooltipInfo,
	type TrackPoint,
} from './types';

export class TooltipBalloon
{
	declare node: HTMLElement;
	private declare userId: string;
	private declare loader: string;
	private declare version: number;
	private declare tracking: boolean | number;
	private declare active: false | TrackPoint;
	private declare width: number;
	private declare height: number;
	private declare realAnchor: HTMLElement | null;
	private declare coordsLeft: number;
	private declare coordsTop: number;
	private declare anchorRight: number;
	private declare anchorTop: number;
	private declare hMirror: boolean;
	private declare vMirror: boolean;
	private declare rootClassName: string | null;
	private declare INFO: TooltipInfo | null;
	private declare DIV: HTMLElement | null;
	private declare ROOT_DIV: HTMLElement | null;
	private declare params: TooltipAnchorParams;
	private declare trackMouseHandle: (e: MouseEvent) => void;
	private declare tickTimeout: ReturnType<typeof setTimeout> | null;
	private declare loadError: false | 'transient' | 'permanent';
	private declare elCoords: ElementCoords;
	private declare classNameAnim: string;
	private declare classNameFixed: string;

	constructor(params: TooltipBalloonParams)
	{
		this.tracking = false;
		this.active = false;
		this.width = 364; // 393
		this.height = 215; // 302
		this.realAnchor = null;
		this.coordsLeft = 0;
		this.coordsTop = 0;
		this.anchorRight = 0;
		this.anchorTop = 0;
		this.hMirror = false;
		this.vMirror = false;
		this.rootClassName = '';
		this.INFO = null;
		this.DIV = null;
		this.ROOT_DIV = null;
		this.params = {};
		this.trackMouseHandle = this.trackMouse.bind(this);
		this.tickTimeout = null;
		this.loadError = false;

		this.init(params);
		this.create();
		return this;
	}

	init(params: TooltipBalloonParams): void
	{
		this.node = params.node;
		this.userId = params.userId;
		this.loader = (Type.isStringFilled(params.loader) ? params.loader : '');

		this.version = (
			!Type.isUndefined(params.version)
			&& Text.toInteger(params.version) > 0
				? Text.toInteger(params.version)
				: (Type.isStringFilled(this.loader) ? 2 : 3)
		);

		this.readAnchorAttributes();

		EventEmitter.subscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
	}

	create(): void
	{
		this.readAnchorAttributes();

		if (!Tooltip.getDisabledStatus())
		{
			this.startTrackMouse();
		}

		Event.bind(this.node, 'mouseout', this.handleMouseOut);
	}

	destroy(): void
	{
		this.stopTrackMouse();

		EventEmitter.unsubscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
		Event.unbind(this.node, 'mouseout', this.handleMouseOut);
		Event.unbind(this.node, 'click', this.handleClick);

		if (this.ROOT_DIV)
		{
			BX.ZIndexManager.unregister(this.ROOT_DIV);
			this.ROOT_DIV.remove();
		}

		this.ROOT_DIV = null;
		this.DIV = null;
	}

	private readAnchorAttributes(): void
	{
		this.rootClassName = this.node.getAttribute('bx-tooltip-classname');

		const params = this.parseAnchorParams(this.node.getAttribute('bx-tooltip-params'));
		if (this.DIV && JSON.stringify(params) !== JSON.stringify(this.params))
		{
			// The loaded card belongs to the context of the previous anchor.
			this.DIV.innerHTML = '';
			this.INFO = null;
			this.loadError = false;
		}

		this.params = params;
	}

	private parseAnchorParams(paramsString: string | null): TooltipAnchorParams
	{
		if (!Type.isStringFilled(paramsString))
		{
			return {};
		}

		try
		{
			const params = JSON.parse(paramsString);

			return (Type.isPlainObject(params) ? params : {});
		}
		catch
		{
			return {};
		}
	}

	private handleSliderOpen = (): void => {
		this.onSliderOpen();
	};

	onSliderOpen(): void
	{
		if (this.tracking)
		{
			this.stopTrackMouse();
		}
		else
		{
			this.hideTooltip();
		}
	}

	startTrackMouse(): void
	{
		if (this.tracking)
		{
			return;
		}

		if (this.loadError === 'transient')
		{
			this.loadError = false;
		}

		this.elCoords = BX.pos(this.node);
		this.realAnchor = this.node;

		this.coordsLeft = (
			this.elCoords.width < 40
				? (this.elCoords.left - 35)
				: (this.elCoords.left + 0)
		);
		this.coordsTop = this.elCoords.top - 245; // 325
		this.anchorRight = this.elCoords.right;
		this.anchorTop = this.elCoords.top;

		this.tracking = true;

		document.addEventListener('mousemove', this.trackMouseHandle);

		this.tickTimeout = setTimeout(() => {
			this.tickTimer();
		}, 500);

		this.node.addEventListener('mouseout', this.handleMouseOut);
		this.node.removeEventListener('click', this.handleClick);
		this.node.addEventListener('click', this.handleClick);
	}

	private handleClick = (): void => {
		this.stopTrackMouse();
		this.hideTooltip();
	};

	private handleMouseOut = (): void => {
		this.stopTrackMouse();
	};

	stopTrackMouse(): void
	{
		if (!this.tracking)
		{
			return;
		}
		document.removeEventListener('mousemove', this.trackMouseHandle);
		clearTimeout(this.tickTimeout ?? undefined);
		this.tickTimeout = null;

		this.active = false;
		setTimeout(() => {
			this.hideTooltip()
		}, 100);
		this.tracking = false;
	}

	trackMouse(e: MouseEvent): void
	{
		if (!this.tracking)
		{
			return;
		}

		const current: TrackPoint = (
			e && e.pageX
				? {
					x: e.pageX,
					y: e.pageY,
				}
				: {
					x: e.clientX + document.body.scrollLeft,
					y: e.clientY + document.body.scrollTop,
				}
		);

		if (current.x < 0)
		{
			current.x = 0;
		}

		if (current.y < 0)
		{
			current.y = 0;
		}

		current.time = this.tracking;

		if (!this.active)
		{
			this.active = current;
		}
		else
		{
			if (
				this.active.x >= (current.x - 1) && this.active.x <= (current.x + 1)
				&& this.active.y >= (current.y - 1) && this.active.y <= (current.y + 1)
			)
			{
				if (((this.active.time as number) + 20/*2sec*/) <= (current.time as number))
				{
					this.showTooltip();
				}
			}
			else
			{
				this.active = current;
			}
		}
	}

	tickTimer(): void
	{
		if (!this.tracking)
		{
			return;
		}

		// tracking is true until the first tick, which makes it 2.
		this.tracking = (this.tracking as number) + 1;
		if (this.active)
		{
			if (((this.active.time as number) + 3/*0.3sec*/) <= this.tracking)
			{
				this.showTooltip();
			}
		}

		this.tickTimeout = setTimeout(() => {
			this.tickTimer();
		}, 100);
	}

	hideTooltip(): void
	{
		if (this.tracking)
		{
			return;
		}

		this.showOpacityEffect(1);
	}

	showOpacityEffect(bFade: number): void
	{
		const steps = 3;
		const period = 1;
		const delta = 1 / steps;
		let i = 0;

		const intId = setInterval(() => {
			i++;
			if (i > steps)
			{
				clearInterval(intId);
				return;
			}

			const op = (
				bFade
					? 1 - i * delta
					: i * delta
			);

			if (this.DIV != null)
			{
				try
				{
					this.DIV.style.opacity = String(op);
				}
				catch(e)
				{
				}
				finally
				{
					if (
						!bFade
						&& i == 1
					)
					{
						this.DIV.classList.add('ui-tooltip-info-shadow-show');
						this.DIV.style.display = 'block';
					}

					if (
						bFade
						&& i == steps
						&& this.DIV
					)
					{
						const wasShown = Dom.hasClass(this.DIV, 'ui-tooltip-info-shadow-show');
						this.DIV.classList.remove('ui-tooltip-info-shadow-show');
						this.DIV.classList.add('ui-tooltip-info-shadow-hide');
						setTimeout(() => {
							if (this.DIV)
							{
								this.DIV.style.display = 'none';
							}
						}, 500);

						if (wasShown)
						{
							EventEmitter.emit('onTooltipHide', new BaseEvent({
								compatData: [ this ],
							}));
						}
					}
				}
			}
		}, period);
	}

	showTooltip(): void
	{
		if (
			Tooltip.getDisabledStatus()
			|| this.loadError
			|| (this.DIV && Dom.hasClass(this.DIV, 'ui-tooltip-info-shadow-show'))
		)
		{
			return;
		}

		if (
			null == this.DIV
			&& null == this.ROOT_DIV
		)
		{
			this.ROOT_DIV = document.body.appendChild(document.createElement('DIV'));
			this.ROOT_DIV.style.position = 'absolute';

			BX.ZIndexManager.register(this.ROOT_DIV);

			this.DIV = this.ROOT_DIV.appendChild(document.createElement('DIV'));
			this.DIV.className = 'bx-ui-tooltip-info-shadow';

			this.DIV.style.width = `${this.width}px`;

			this.ROOT_DIV.addEventListener('click', (e) => {
				e.stopPropagation();
			});
		}

		const rootDiv = this.ROOT_DIV as HTMLElement;
		const div = this.DIV as HTMLElement;

		let left = this.coordsLeft;
		const top = this.coordsTop + 30;
		const arScroll = BX.GetWindowScrollPos();
		const body = document.body;

		this.hMirror = false;
		this.vMirror = ((top - arScroll.scrollTop - 50) < 0);

		if ((body.clientWidth + arScroll.scrollLeft) < (left + this.width))
		{
			left = this.anchorRight - this.width;
			this.hMirror = true;
		}

		rootDiv.style.left = `${Text.toInteger(left)}px`;
		rootDiv.style.top = `${Text.toInteger(top)}px`;

		BX.ZIndexManager.bringToFront(rootDiv);

		rootDiv.className = (Type.isStringFilled(this.rootClassName) ? this.rootClassName : '');

		const loader = (
			Type.isStringFilled(this.loader)
				? this.loader
				: Tooltip.getLoader()
		);

		// create stub
		if ('' == div.innerHTML)
		{
			if (this.version >= 3)
			{
				ajax.runComponentAction('bitrix:ui.tooltip', 'getData', {
					mode: 'ajax',
					data: {
						userId: this.userId,
						params: (!Type.isUndefined(this.params) ? this.params : {}),
					}
				}).then((response: TooltipDataResponse) => {

					const detailUrl = (Type.isStringFilled(response.data.user.detailUrl) ? response.data.user.detailUrl : '');
					let cardUserName = '';

					if (Type.isStringFilled(response.data.user.nameFormatted))
					{
						const {nameFormatted = ''} = response.data.user;

						if (Type.isStringFilled(detailUrl))
						{
							cardUserName = `
											<a
												class="bx-ui-tooltip-user-name"
												title="${nameFormatted}"
												href="${detailUrl}"
											>
												${response.data.user.nameFormatted}
											</a>`
							;
						}
						else
						{
							cardUserName = `
											<span 
												class="bx-ui-tooltip-user-name"
												title="${nameFormatted}"
											>
												${response.data.user.nameFormatted}
											</span>`
							;
						}
					}

					let cardFields = '<div class="bx-ui-tooltip-info-data-info">';
					Object.keys(response.data.user.cardFields).forEach((fieldCode) => {
						cardFields += `<span class="bx-ui-tooltip-field-row bx-ui-tooltip-field-row-${fieldCode.toLowerCase()}"><span class="bx-ui-tooltip-field-name">${response.data.user.cardFields[fieldCode].name}</span>: <span class="bx-ui-tooltip-field-value">${response.data.user.cardFields[fieldCode].value}</span></span>`;
					});
					cardFields += '</div>';

					const cardFieldsClassName = (
						Text.toInteger(Loc.getMessage('USER_ID')) > 0
						&& response.data.currentUserPerms.operations.videocall
							? 'bx-ui-tooltip-info-data-cont-video'
							: 'bx-ui-tooltip-info-data-cont'
					);
					cardFields = `<div id="bx_user_info_data_cont_${response.data.user.id}" class="${cardFieldsClassName}">${cardFields}</div>`;

					let photo = '';
					let photoClassName = 'bx-ui-tooltip-info-data-photo no-photo';

					if (Type.isStringFilled(response.data.user.photo))
					{
						photo = response.data.user.photo;
						photoClassName = 'bx-ui-tooltip-info-data-photo';
					}

					photo = (
						Type.isStringFilled(detailUrl)
							? `<a href="${detailUrl}" class="${photoClassName}">${photo}</a>`
							: `<span class="${photoClassName}">${photo}</span>`
					);

					let toolbar = '';
					let toolbar2 = '';

					if (
						Text.toInteger(Loc.getMessage('USER_ID')) > 0
						&& response.data.user.active
						&& response.data.user.id != Loc.getMessage('USER_ID')
						&& response.data.currentUserPerms.operations.message
					)
					{
						// Cards inside a slider frame reach the messenger of the top window.
						const userId = response.data.user.id;
						const openChat = `return top.BX.Messenger.Public.openChat(${userId});`;
						toolbar2 += `<li class="bx-icon bx-icon-message"><span onclick="${openChat}">`
							+ `${Loc.getMessage('MAIN_UL_TOOLBAR_MESSAGES_CHAT')}</span></li>`
						;
						const videoCall = `top.BX.Messenger.Public.startVideoCall(${userId}); return false;`;
						toolbar2 += `<li id="im-video-call-button${response.data.user.id}"`
							+ ` class="bx-icon bx-icon-video"><span onclick="${videoCall}">`
							+ `${Loc.getMessage('MAIN_UL_TOOLBAR_VIDEO_CALL')}</span></li>`
						;
					}

					toolbar2 = (Type.isStringFilled(toolbar2) ? `<div class="bx-ui-tooltip-info-data-separator"></div><ul>${toolbar2}</ul>` : '');

					if (response.data.user.hasBirthday)
					{
						toolbar += `<li class="bx-icon bx-icon-birth">${Loc.getMessage('MAIN_UL_TOOLBAR_BIRTHDAY')}</li>`;
					}

					if (response.data.user.hasHonour)
					{
						toolbar += `<li class="bx-icon bx-icon-featured">${Loc.getMessage('MAIN_UL_TOOLBAR_HONORED')}</li>`;
					}

					if (response.data.user.hasAbsence)
					{
						toolbar += `<li class="bx-icon bx-icon-away">${Loc.getMessage('MAIN_UL_TOOLBAR_ABSENT')}</li>`;
					}

					toolbar = (Type.isStringFilled(toolbar) ? `<ul>${toolbar}</ul>` : '');

					this.insertData({
						RESULT: {
							Name: cardUserName,
							Position: (Type.isStringFilled(response.data.user.position) ? response.data.user.position : ''),
							Card: cardFields,
							Photo: photo,
							Toolbar: toolbar,
							Toolbar2: toolbar2,
						},
					});
					this.adjustPosition();

				}, (response: TooltipFailedResponse) => {
					const isNetworkError = (response?.errors ?? []).some((error) => error.code === 'NETWORK_ERROR');
					this.failLoading(isNetworkError ? 'transient' : 'permanent');
				});
			}
			else
			{
				const url = loader
					+ (loader.indexOf('?') >= 0 ? '&' : '?')
					+ `MODE=UI&MUL_MODE=INFO&USER_ID=${encodeURIComponent(this.userId)}`
					+ `&site=${encodeURIComponent(Loc.getMessage('SITE_ID') || '')}`
					+ `&version=${this.version}`
					+ (
						!Type.isUndefined(this.params)
						&& !Type.isUndefined(this.params.entityType)
						&& Type.isStringFilled(this.params.entityType)
							? `&entityType=${encodeURIComponent(this.params.entityType)}`
							: ''
					)
					+ (
						!Type.isUndefined(this.params)
						&& !Type.isUndefined(this.params.entityId)
						&& Text.toInteger(this.params.entityId) > 0
							? `&entityId=${Text.toInteger(this.params.entityId)}`
							: ''
					);

				ajax.promise({ method: 'GET', dataType: 'html', url }).then((data: string) => {
					this.insertData(data);
					this.adjustPosition();
				}).catch(() => {
					this.failLoading('transient');
				});
			}

			div.id = `${Tooltip.getIdPrefix()}${this.userId}`;

			div.innerHTML = '<div class="bx-ui-tooltip-info-wrap">'
				+ '<div class="bx-ui-tooltip-info-leftcolumn">'
				+ `<div class="bx-ui-tooltip-photo" id="${Tooltip.getIdPrefix()}photo-${this.userId}"><div class="bx-ui-tooltip-info-data-loading">${Loc.getMessage('JS_CORE_LOADING')}</div></div>`
				+ '</div>'
				+ '<div class="bx-ui-tooltip-info-data">'
				+ `<div id="${Tooltip.getIdPrefix()}data-card-${this.userId}"></div>`
				+ '<div class="bx-ui-tooltip-info-data-tools">'
				+ `<div class="bx-ui-tooltip-tb-control bx-ui-tooltip-tb-control-left" id="${Tooltip.getIdPrefix()}toolbar-${this.userId}"></div>`
				+ `<div class="bx-ui-tooltip-tb-control bx-ui-tooltip-tb-control-right" id="${Tooltip.getIdPrefix()}toolbar2-${this.userId}"></div>`
				+ '<div class="bx-ui-tooltip-info-data-clear"></div>'
				+ '</div>'
				+ '</div>'
				+ '</div><div class="bx-ui-tooltip-info-bottomarea"></div>';
		}

		div.className = 'bx-ui-tooltip-info-shadow';
		this.classNameAnim = 'bx-ui-tooltip-info-shadow-anim';
		this.classNameFixed = 'bx-ui-tooltip-info-shadow';

		if (this.hMirror && this.vMirror)
		{
			div.className = 'bx-ui-tooltip-info-shadow-hv';
			this.classNameAnim = 'bx-ui-tooltip-info-shadow-hv-anim';
			this.classNameFixed = 'bx-ui-tooltip-info-shadow-hv';
		}
		else
		{
			if (this.hMirror)
			{
				div.className = 'bx-ui-tooltip-info-shadow-h';
				this.classNameAnim = 'bx-ui-tooltip-info-shadow-h-anim';
				this.classNameFixed = 'bx-ui-tooltip-info-shadow-h';
			}

			if (this.vMirror)
			{
				div.className = 'bx-ui-tooltip-info-shadow-v';
				this.classNameAnim = 'bx-ui-tooltip-info-shadow-v-anim';
				this.classNameFixed = 'bx-ui-tooltip-info-shadow-v';
			}
		}

		div.style.display = 'block';

		this.adjustPosition();

		this.showOpacityEffect(0);

		div.onmouseover = () => {
			this.startTrackMouse();
		};

		div.onmouseout = () => {
			this.stopTrackMouse();
		};

		EventEmitter.emit('onTooltipShow', new BaseEvent({
			compatData: [ this ],
		}));
	}

	// A transient failure is retried on the next hover, a refusal of the server is not.
	private failLoading(kind: 'transient' | 'permanent'): void
	{
		this.loadError = kind;
		if (this.DIV)
		{
			this.DIV.innerHTML = '';
			this.showOpacityEffect(1);
		}
	}

	adjustPosition(): void
	{
		const tooltipCoords: ElementCoords = BX.pos(this.DIV);
		const rootDiv = this.ROOT_DIV as HTMLElement;

		if (this.vMirror)
		{
			rootDiv.style.top = `${Text.toInteger(this.anchorTop + this.elCoords.height)}px`;
		}
		else
		{
			// 12 - bottom block
			rootDiv.style.top = `${Text.toInteger(this.anchorTop - tooltipCoords.height - 13 + 12)}px`;
		}
	}

	insertData(data: TooltipInfo | string | null): void
	{
		if (
			null != data
			&& (
				this.version >= 3
				|| (data as string).length > 0
			)
		)
		{
			if (this.version >= 3)
			{
				this.INFO = data as TooltipInfo;
			}
			else
			{
				eval(`this.INFO = ${data}`);
			}

			const info = this.INFO as TooltipInfo;
			const cardEl = this.getCardPart('data-card-');
			cardEl.innerHTML = '';
			if (Type.isStringFilled(info.RESULT.Name))
			{
				cardEl.innerHTML += `<div class="bx-ui-tooltip-user-name-block">${info.RESULT.Name}</div>`;
			}
			if (Type.isStringFilled(info.RESULT.Position))
			{
				cardEl.innerHTML += `<div class="bx-ui-tooltip-user-position">${info.RESULT.Position}</div>`;
			}
			cardEl.innerHTML += info.RESULT.Card;

			const photoEl = this.getCardPart('photo-');
			photoEl.innerHTML = info.RESULT.Photo;

			const toolbarEl = this.getCardPart('toolbar-');
			toolbarEl.innerHTML = info.RESULT.Toolbar;

			const toolbar2El = this.getCardPart('toolbar2-');
			toolbar2El.innerHTML = info.RESULT.Toolbar2;

			if (Type.isArray(info.RESULT.Scripts))
			{
				info.RESULT.Scripts.forEach((script: string) => {
					eval(script);
				});
			}

			EventEmitter.emit('onTooltipInsertData', new BaseEvent({
				compatData: [ this ],
			}));
		}
	}

	// Balloons of one user share element ids, so the lookup stays inside this balloon.
	private getCardPart(part: string): HTMLElement
	{
		const id = `${Tooltip.getIdPrefix()}${part}${this.userId}`;

		return (this.DIV as HTMLElement).querySelector(`#${CSS.escape(id)}`) as HTMLElement;
	}
}
