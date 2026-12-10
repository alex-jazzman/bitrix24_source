/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const Context = Object.freeze({
		B24: 'b24'
	});
	class Interceptor {
		static try(context, userId, node) {
			if (context !== Context.B24) {
				return false;
			}
			if (!main_core.Type.isStringFilled(userId) || !main_core.Type.isNumber(Number(userId))) {
				return false;
			}
			if (BX.Intranet?.User?.UserMiniProfileManager) {
				const direction = node.getAttribute('bx-tooltip-mini-profile-direction');
				BX.Intranet.User.UserMiniProfileManager.create({
					id: userId,
					userId: Number(userId),
					bindElement: node,
					direction: direction === 'viewport' ? 'viewport' : null
				});
				return true;
			}
			return false;
		}
	}

	class Tooltip {
		static disabled = false;
		static tooltipsList = {};
		static disable() {
			this.disabled = true;
		}
		static enable() {
			this.disabled = false;
		}
		static getDisabledStatus() {
			return this.disabled;
		}
		static getLoader() {
			return '/bitrix/tools/tooltip.php';
		}
		static getIdPrefix() {
			return 'bx-ui-tooltip-';
		}
	}

	class TooltipBalloon {
		constructor(params) {
			this.tracking = false;
			this.active = false;
			this.width = 364;
			this.height = 215;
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
		init(params) {
			this.node = params.node;
			this.userId = params.userId;
			this.loader = main_core.Type.isStringFilled(params.loader) ? params.loader : '';
			this.version = !main_core.Type.isUndefined(params.version) && main_core.Text.toInteger(params.version) > 0 ? main_core.Text.toInteger(params.version) : main_core.Type.isStringFilled(this.loader) ? 2 : 3;
			this.readAnchorAttributes();
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
		}
		create() {
			this.readAnchorAttributes();
			if (!Tooltip.getDisabledStatus()) {
				this.startTrackMouse();
			}
			main_core.Event.bind(this.node, 'mouseout', this.handleMouseOut);
		}
		destroy() {
			this.stopTrackMouse();
			main_core_events.EventEmitter.unsubscribe('SidePanel.Slider:onOpen', this.handleSliderOpen);
			main_core.Event.unbind(this.node, 'mouseout', this.handleMouseOut);
			main_core.Event.unbind(this.node, 'click', this.handleClick);
			if (this.ROOT_DIV) {
				BX.ZIndexManager.unregister(this.ROOT_DIV);
				this.ROOT_DIV.remove();
			}
			this.ROOT_DIV = null;
			this.DIV = null;
		}
		readAnchorAttributes() {
			this.rootClassName = this.node.getAttribute('bx-tooltip-classname');
			const params = this.parseAnchorParams(this.node.getAttribute('bx-tooltip-params'));
			if (this.DIV && JSON.stringify(params) !== JSON.stringify(this.params)) {
				this.DIV.innerHTML = '';
				this.INFO = null;
				this.loadError = false;
			}
			this.params = params;
		}
		parseAnchorParams(paramsString) {
			if (!main_core.Type.isStringFilled(paramsString)) {
				return {};
			}
			try {
				const params = JSON.parse(paramsString);
				return main_core.Type.isPlainObject(params) ? params : {};
			} catch {
				return {};
			}
		}
		handleSliderOpen = () => {
			this.onSliderOpen();
		};
		onSliderOpen() {
			if (this.tracking) {
				this.stopTrackMouse();
			} else {
				this.hideTooltip();
			}
		}
		startTrackMouse() {
			if (this.tracking) {
				return;
			}
			if (this.loadError === 'transient') {
				this.loadError = false;
			}
			this.elCoords = BX.pos(this.node);
			this.realAnchor = this.node;
			this.coordsLeft = this.elCoords.width < 40 ? this.elCoords.left - 35 : this.elCoords.left + 0;
			this.coordsTop = this.elCoords.top - 245;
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
		handleClick = () => {
			this.stopTrackMouse();
			this.hideTooltip();
		};
		handleMouseOut = () => {
			this.stopTrackMouse();
		};
		stopTrackMouse() {
			if (!this.tracking) {
				return;
			}
			document.removeEventListener('mousemove', this.trackMouseHandle);
			clearTimeout(this.tickTimeout ?? undefined);
			this.tickTimeout = null;
			this.active = false;
			setTimeout(() => {
				this.hideTooltip();
			}, 100);
			this.tracking = false;
		}
		trackMouse(e) {
			if (!this.tracking) {
				return;
			}
			const current = e && e.pageX ? {
				x: e.pageX,
				y: e.pageY
			} : {
				x: e.clientX + document.body.scrollLeft,
				y: e.clientY + document.body.scrollTop
			};
			if (current.x < 0) {
				current.x = 0;
			}
			if (current.y < 0) {
				current.y = 0;
			}
			current.time = this.tracking;
			if (!this.active) {
				this.active = current;
			} else {
				if (this.active.x >= current.x - 1 && this.active.x <= current.x + 1 && this.active.y >= current.y - 1 && this.active.y <= current.y + 1) {
					if (this.active.time + 20  <= current.time) {
						this.showTooltip();
					}
				} else {
					this.active = current;
				}
			}
		}
		tickTimer() {
			if (!this.tracking) {
				return;
			}
			this.tracking = this.tracking + 1;
			if (this.active) {
				if (this.active.time + 3  <= this.tracking) {
					this.showTooltip();
				}
			}
			this.tickTimeout = setTimeout(() => {
				this.tickTimer();
			}, 100);
		}
		hideTooltip() {
			if (this.tracking) {
				return;
			}
			this.showOpacityEffect(1);
		}
		showOpacityEffect(bFade) {
			const steps = 3;
			const period = 1;
			const delta = 1 / steps;
			let i = 0;
			const intId = setInterval(() => {
				i++;
				if (i > steps) {
					clearInterval(intId);
					return;
				}
				const op = bFade ? 1 - i * delta : i * delta;
				if (this.DIV != null) {
					try {
						this.DIV.style.opacity = String(op);
					} catch (e) {} finally {
						if (!bFade && i == 1) {
							this.DIV.classList.add('ui-tooltip-info-shadow-show');
							this.DIV.style.display = 'block';
						}
						if (bFade && i == steps && this.DIV) {
							const wasShown = main_core.Dom.hasClass(this.DIV, 'ui-tooltip-info-shadow-show');
							this.DIV.classList.remove('ui-tooltip-info-shadow-show');
							this.DIV.classList.add('ui-tooltip-info-shadow-hide');
							setTimeout(() => {
								if (this.DIV) {
									this.DIV.style.display = 'none';
								}
							}, 500);
							if (wasShown) {
								main_core_events.EventEmitter.emit('onTooltipHide', new main_core_events.BaseEvent({
									compatData: [this]
								}));
							}
						}
					}
				}
			}, period);
		}
		showTooltip() {
			if (Tooltip.getDisabledStatus() || this.loadError || this.DIV && main_core.Dom.hasClass(this.DIV, 'ui-tooltip-info-shadow-show')) {
				return;
			}
			if (null == this.DIV && null == this.ROOT_DIV) {
				this.ROOT_DIV = document.body.appendChild(document.createElement('DIV'));
				this.ROOT_DIV.style.position = 'absolute';
				BX.ZIndexManager.register(this.ROOT_DIV);
				this.DIV = this.ROOT_DIV.appendChild(document.createElement('DIV'));
				this.DIV.className = 'bx-ui-tooltip-info-shadow';
				this.DIV.style.width = `${this.width}px`;
				this.ROOT_DIV.addEventListener('click', e => {
					e.stopPropagation();
				});
			}
			const rootDiv = this.ROOT_DIV;
			const div = this.DIV;
			let left = this.coordsLeft;
			const top = this.coordsTop + 30;
			const arScroll = BX.GetWindowScrollPos();
			const body = document.body;
			this.hMirror = false;
			this.vMirror = top - arScroll.scrollTop - 50 < 0;
			if (body.clientWidth + arScroll.scrollLeft < left + this.width) {
				left = this.anchorRight - this.width;
				this.hMirror = true;
			}
			rootDiv.style.left = `${main_core.Text.toInteger(left)}px`;
			rootDiv.style.top = `${main_core.Text.toInteger(top)}px`;
			BX.ZIndexManager.bringToFront(rootDiv);
			rootDiv.className = main_core.Type.isStringFilled(this.rootClassName) ? this.rootClassName : '';
			const loader = main_core.Type.isStringFilled(this.loader) ? this.loader : Tooltip.getLoader();
			if ('' == div.innerHTML) {
				if (this.version >= 3) {
					main_core.ajax.runComponentAction('bitrix:ui.tooltip', 'getData', {
						mode: 'ajax',
						data: {
							userId: this.userId,
							params: !main_core.Type.isUndefined(this.params) ? this.params : {}
						}
					}).then(response => {
						const detailUrl = main_core.Type.isStringFilled(response.data.user.detailUrl) ? response.data.user.detailUrl : '';
						let cardUserName = '';
						if (main_core.Type.isStringFilled(response.data.user.nameFormatted)) {
							const {
								nameFormatted = ''
							} = response.data.user;
							if (main_core.Type.isStringFilled(detailUrl)) {
								cardUserName = `
											<a
												class="bx-ui-tooltip-user-name"
												title="${nameFormatted}"
												href="${detailUrl}"
											>
												${response.data.user.nameFormatted}
											</a>`;
							} else {
								cardUserName = `
											<span 
												class="bx-ui-tooltip-user-name"
												title="${nameFormatted}"
											>
												${response.data.user.nameFormatted}
											</span>`;
							}
						}
						let cardFields = '<div class="bx-ui-tooltip-info-data-info">';
						Object.keys(response.data.user.cardFields).forEach(fieldCode => {
							cardFields += `<span class="bx-ui-tooltip-field-row bx-ui-tooltip-field-row-${fieldCode.toLowerCase()}"><span class="bx-ui-tooltip-field-name">${response.data.user.cardFields[fieldCode].name}</span>: <span class="bx-ui-tooltip-field-value">${response.data.user.cardFields[fieldCode].value}</span></span>`;
						});
						cardFields += '</div>';
						const cardFieldsClassName = main_core.Text.toInteger(main_core.Loc.getMessage('USER_ID')) > 0 && response.data.currentUserPerms.operations.videocall ? 'bx-ui-tooltip-info-data-cont-video' : 'bx-ui-tooltip-info-data-cont';
						cardFields = `<div id="bx_user_info_data_cont_${response.data.user.id}" class="${cardFieldsClassName}">${cardFields}</div>`;
						let photo = '';
						let photoClassName = 'bx-ui-tooltip-info-data-photo no-photo';
						if (main_core.Type.isStringFilled(response.data.user.photo)) {
							photo = response.data.user.photo;
							photoClassName = 'bx-ui-tooltip-info-data-photo';
						}
						photo = main_core.Type.isStringFilled(detailUrl) ? `<a href="${detailUrl}" class="${photoClassName}">${photo}</a>` : `<span class="${photoClassName}">${photo}</span>`;
						let toolbar = '';
						let toolbar2 = '';
						if (main_core.Text.toInteger(main_core.Loc.getMessage('USER_ID')) > 0 && response.data.user.active && response.data.user.id != main_core.Loc.getMessage('USER_ID') && response.data.currentUserPerms.operations.message) {
							const userId = response.data.user.id;
							const openChat = `return top.BX.Messenger.Public.openChat(${userId});`;
							toolbar2 += `<li class="bx-icon bx-icon-message"><span onclick="${openChat}">` + `${main_core.Loc.getMessage('MAIN_UL_TOOLBAR_MESSAGES_CHAT')}</span></li>`;
							const videoCall = `top.BX.Messenger.Public.startVideoCall(${userId}); return false;`;
							toolbar2 += `<li id="im-video-call-button${response.data.user.id}"` + ` class="bx-icon bx-icon-video"><span onclick="${videoCall}">` + `${main_core.Loc.getMessage('MAIN_UL_TOOLBAR_VIDEO_CALL')}</span></li>`;
						}
						toolbar2 = main_core.Type.isStringFilled(toolbar2) ? `<div class="bx-ui-tooltip-info-data-separator"></div><ul>${toolbar2}</ul>` : '';
						if (response.data.user.hasBirthday) {
							toolbar += `<li class="bx-icon bx-icon-birth">${main_core.Loc.getMessage('MAIN_UL_TOOLBAR_BIRTHDAY')}</li>`;
						}
						if (response.data.user.hasHonour) {
							toolbar += `<li class="bx-icon bx-icon-featured">${main_core.Loc.getMessage('MAIN_UL_TOOLBAR_HONORED')}</li>`;
						}
						if (response.data.user.hasAbsence) {
							toolbar += `<li class="bx-icon bx-icon-away">${main_core.Loc.getMessage('MAIN_UL_TOOLBAR_ABSENT')}</li>`;
						}
						toolbar = main_core.Type.isStringFilled(toolbar) ? `<ul>${toolbar}</ul>` : '';
						this.insertData({
							RESULT: {
								Name: cardUserName,
								Position: main_core.Type.isStringFilled(response.data.user.position) ? response.data.user.position : '',
								Card: cardFields,
								Photo: photo,
								Toolbar: toolbar,
								Toolbar2: toolbar2
							}
						});
						this.adjustPosition();
					}, response => {
						const isNetworkError = (response?.errors ?? []).some(error => error.code === 'NETWORK_ERROR');
						this.failLoading(isNetworkError ? 'transient' : 'permanent');
					});
				} else {
					const url = loader + (loader.indexOf('?') >= 0 ? '&' : '?') + `MODE=UI&MUL_MODE=INFO&USER_ID=${encodeURIComponent(this.userId)}` + `&site=${encodeURIComponent(main_core.Loc.getMessage('SITE_ID') || '')}` + `&version=${this.version}` + (!main_core.Type.isUndefined(this.params) && !main_core.Type.isUndefined(this.params.entityType) && main_core.Type.isStringFilled(this.params.entityType) ? `&entityType=${encodeURIComponent(this.params.entityType)}` : '') + (!main_core.Type.isUndefined(this.params) && !main_core.Type.isUndefined(this.params.entityId) && main_core.Text.toInteger(this.params.entityId) > 0 ? `&entityId=${main_core.Text.toInteger(this.params.entityId)}` : '');
					main_core.ajax.promise({
						method: 'GET',
						dataType: 'html',
						url
					}).then(data => {
						this.insertData(data);
						this.adjustPosition();
					}).catch(() => {
						this.failLoading('transient');
					});
				}
				div.id = `${Tooltip.getIdPrefix()}${this.userId}`;
				div.innerHTML = '<div class="bx-ui-tooltip-info-wrap">' + '<div class="bx-ui-tooltip-info-leftcolumn">' + `<div class="bx-ui-tooltip-photo" id="${Tooltip.getIdPrefix()}photo-${this.userId}"><div class="bx-ui-tooltip-info-data-loading">${main_core.Loc.getMessage('JS_CORE_LOADING')}</div></div>` + '</div>' + '<div class="bx-ui-tooltip-info-data">' + `<div id="${Tooltip.getIdPrefix()}data-card-${this.userId}"></div>` + '<div class="bx-ui-tooltip-info-data-tools">' + `<div class="bx-ui-tooltip-tb-control bx-ui-tooltip-tb-control-left" id="${Tooltip.getIdPrefix()}toolbar-${this.userId}"></div>` + `<div class="bx-ui-tooltip-tb-control bx-ui-tooltip-tb-control-right" id="${Tooltip.getIdPrefix()}toolbar2-${this.userId}"></div>` + '<div class="bx-ui-tooltip-info-data-clear"></div>' + '</div>' + '</div>' + '</div><div class="bx-ui-tooltip-info-bottomarea"></div>';
			}
			div.className = 'bx-ui-tooltip-info-shadow';
			this.classNameAnim = 'bx-ui-tooltip-info-shadow-anim';
			this.classNameFixed = 'bx-ui-tooltip-info-shadow';
			if (this.hMirror && this.vMirror) {
				div.className = 'bx-ui-tooltip-info-shadow-hv';
				this.classNameAnim = 'bx-ui-tooltip-info-shadow-hv-anim';
				this.classNameFixed = 'bx-ui-tooltip-info-shadow-hv';
			} else {
				if (this.hMirror) {
					div.className = 'bx-ui-tooltip-info-shadow-h';
					this.classNameAnim = 'bx-ui-tooltip-info-shadow-h-anim';
					this.classNameFixed = 'bx-ui-tooltip-info-shadow-h';
				}
				if (this.vMirror) {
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
			main_core_events.EventEmitter.emit('onTooltipShow', new main_core_events.BaseEvent({
				compatData: [this]
			}));
		}
		failLoading(kind) {
			this.loadError = kind;
			if (this.DIV) {
				this.DIV.innerHTML = '';
				this.showOpacityEffect(1);
			}
		}
		adjustPosition() {
			const tooltipCoords = BX.pos(this.DIV);
			const rootDiv = this.ROOT_DIV;
			if (this.vMirror) {
				rootDiv.style.top = `${main_core.Text.toInteger(this.anchorTop + this.elCoords.height)}px`;
			} else {
				rootDiv.style.top = `${main_core.Text.toInteger(this.anchorTop - tooltipCoords.height - 13 + 12)}px`;
			}
		}
		insertData(data) {
			if (null != data && (this.version >= 3 || data.length > 0)) {
				if (this.version >= 3) {
					this.INFO = data;
				} else {
					eval(`this.INFO = ${data}`);
				}
				const info = this.INFO;
				const cardEl = this.getCardPart('data-card-');
				cardEl.innerHTML = '';
				if (main_core.Type.isStringFilled(info.RESULT.Name)) {
					cardEl.innerHTML += `<div class="bx-ui-tooltip-user-name-block">${info.RESULT.Name}</div>`;
				}
				if (main_core.Type.isStringFilled(info.RESULT.Position)) {
					cardEl.innerHTML += `<div class="bx-ui-tooltip-user-position">${info.RESULT.Position}</div>`;
				}
				cardEl.innerHTML += info.RESULT.Card;
				const photoEl = this.getCardPart('photo-');
				photoEl.innerHTML = info.RESULT.Photo;
				const toolbarEl = this.getCardPart('toolbar-');
				toolbarEl.innerHTML = info.RESULT.Toolbar;
				const toolbar2El = this.getCardPart('toolbar2-');
				toolbar2El.innerHTML = info.RESULT.Toolbar2;
				if (main_core.Type.isArray(info.RESULT.Scripts)) {
					info.RESULT.Scripts.forEach(script => {
						eval(script);
					});
				}
				main_core_events.EventEmitter.emit('onTooltipInsertData', new main_core_events.BaseEvent({
					compatData: [this]
				}));
			}
		}
		getCardPart(part) {
			const id = `${Tooltip.getIdPrefix()}${part}${this.userId}`;
			return this.DIV.querySelector(`#${CSS.escape(id)}`);
		}
	}

	main_core.Event.ready(() => {
		if (main_core.Browser.isAndroid() || main_core.Browser.isIOS()) {
			return;
		}
		main_core.Event.bind(document, 'mouseover', e => {
			const node = e.target;
			if (!main_core.Type.isElementNode(node)) {
				return;
			}
			const userId = node.getAttribute('bx-tooltip-user-id');
			const loader = node.getAttribute('bx-tooltip-loader');
			const context = node.getAttribute('bx-tooltip-context');
			if (main_core.Type.isStringFilled(context) && Interceptor.try(context, userId, node)) {
				return;
			}
			let tooltipId = userId;
			if (main_core.Type.isStringFilled(loader)) {
				let loaderHash = 0;
				[...loader].forEach((c, i) => {
					loaderHash = 31 * loaderHash + loader.charCodeAt(i) << 0;
				});
				tooltipId = loaderHash + userId;
			}
			if (main_core.Type.isStringFilled(userId)) {
				if (null == Tooltip.tooltipsList[tooltipId]) {
					Tooltip.tooltipsList[tooltipId] = new TooltipBalloon({
						userId: userId,
						node: node,
						loader: loader
					});
				} else {
					Tooltip.tooltipsList[tooltipId].node = node;
					Tooltip.tooltipsList[tooltipId].create();
				}
				e.preventDefault();
			}
		});
	});

	exports.Tooltip = Tooltip;
	exports.TooltipBalloon = TooltipBalloon;

})(this.BX.UI = this.BX.UI || {}, BX, BX.Event);
//# sourceMappingURL=tooltip.bundle.js.map
