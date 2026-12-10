/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_popupcomponentsmaker, main_loader, ui_progressround, ui_buttons, ui_iconSet_api_core, ui_infoHelper, ui_system_typography, main_popup, ui_popupWithHeader) {
	'use strict';

	class RoundPlayer {
		static PLAY_STATE_BACKGROUND = 'background';
		static PLAY_STATE_USER = 'user';
		#pausePlayerWidth;
		#scale;
		#videos;
		#loop;
		#autoplay;
		#muted;
		#content;
		#videoNode;
		#playerNode;
		#progressBar;
		#barPadding = 3;
		#posterUrl;
		#loader;
		#currentPlayState = RoundPlayer.PLAY_STATE_BACKGROUND;
		#playButton;
		#stopButton;
		#wrapper;
		#hasAutoPlayed = false;
		#analyticsCallback;
		constructor(options) {
			this.#wrapper = options.wrapper;
			this.#pausePlayerWidth = options.width ?? 86;
			this.#scale = main_core.Type.isNumber(options.scale) ? options.scale : 1;
			this.#videos = main_core.Type.isArrayFilled(options.videos) ? options.videos : [];
			this.#loop = main_core.Type.isBoolean(options.loop) ? options.loop : true;
			this.#autoplay = main_core.Type.isBoolean(options.autoplay) ? options.autoplay : true;
			this.#muted = main_core.Type.isBoolean(options.muted) ? options.muted : true;
			this.#posterUrl = options.posterUrl;
			this.#analyticsCallback = main_core.Type.isFunction(options.analyticsCallback) ? options.analyticsCallback : null;
			this.#playerNode = main_core.Tag.render`<div class="ui-popupcomponentmaker__round-player"></div>`;
			this.#playButton = main_core.Tag.render`<div class="ui-popupcomponentmaker__round-player-btn"></div>`;
			this.#stopButton = main_core.Tag.render`<div class="ui-popupcomponentmaker__round-player-btn --stop-btn"></div>`;
			let poster = '';
			if (main_core.Type.isStringFilled(this.#posterUrl)) {
				this.#playerNode.style.backgroundImage = 'url("' + main_core.Text.encode(this.#posterUrl) + '")';
				poster = 'poster="' + main_core.Text.encode(this.#posterUrl) + '"';
			}
			const autoplay = this.#autoplay ? 'autoplay' : '';
			const muted = this.#muted ? 'muted' : '';
			this.#videoNode = main_core.Tag.render`<video ${poster} ${autoplay} ${muted}></video>`;
			this.#videoNode.muted = this.#muted;
			this.#videoNode.autoplay = this.#autoplay;
			// this.#videoNode.loop = this.#loop;

			this.#loader = new main_loader.Loader({
				size: 40
			});
			this.#playerNode.style.width = this.#pausePlayerWidth + 'px';
			this.#videoNode.addEventListener('timeupdate', this.#onTick.bind(this));
			this.#videoNode.addEventListener('loadedmetadata', this.#onInitVideoMetadata.bind(this));
			this.#playerNode.addEventListener('click', this.#onClickPlayer.bind(this));
			this.#videoNode.addEventListener('ended', this.#onVideoEnded.bind(this));
			this.#videoNode.addEventListener('play', this.#onPlay.bind(this));
			this.#videoNode.addEventListener('pause', this.#onPause.bind(this));
			this.#playButton.addEventListener('click', this.#onClickPlayer.bind(this));
			this.#stopButton.addEventListener('click', this.#onClickStopButton.bind(this));
			this.#videoNode.addEventListener('canplay', () => {
				this.#loader.hide();
			});
			this.#videoNode.addEventListener('waiting', () => {
				this.#loader.show(this.#playerNode);
			});
		}
		render() {
			if (this.#content) {
				return this.#content;
			}
			this.#videos.forEach(video => {
				main_core.Dom.append(main_core.Tag.render`<source src="${video.url}" type="${video.type}">`, this.#videoNode);
			});
			main_core.Dom.append(this.#videoNode, this.#playerNode);
			main_core.Dom.append(this.#playButton, this.#wrapper);
			main_core.Dom.append(this.#stopButton, this.#wrapper);
			main_core.Dom.append(this.#playerNode, this.#wrapper);
			this.#content = this.#wrapper;
			return this.#content;
		}
		renderTo(wrapper) {
			main_core.Dom.append(wrapper, this.render());
			return wrapper;
		}
		#onInitVideoMetadata(event) {
			this.#progressBar = new ui_progressround.ProgressRound({
				width: this.#pausePlayerWidth - 2 * this.#barPadding,
				lineSize: 2,
				maxValue: this.#videoNode.duration,
				value: this.#videoNode.currentTime,
				colorBar: '#fff',
				colorTrack: 'rgba(0, 0, 0, 0)'
			});
			if (this.#autoplay) {
				this.play();
			}
		}
		#onTick() {
			this.#progressBar.update(this.#videoNode.currentTime);
		}
		#onClickPlayer() {
			if (this.#currentPlayState === RoundPlayer.PLAY_STATE_BACKGROUND) {
				this.userPlay();
				main_core.Dom.removeClass(this.render(), '--stop');
			} else {
				this.#videoNode.paused ? this.play() : this.pause();
			}
			if (this.#analyticsCallback) {
				this.#analyticsCallback('click-player');
			}
		}
		#onClickStopButton() {
			if (this.#analyticsCallback) {
				this.#analyticsCallback('click-player');
			}
			this.stop();
		}
		#onVideoEnded() {
			if (this.#analyticsCallback && (!this.#videoNode.muted || !this.#hasAutoPlayed)) {
				this.#analyticsCallback('video_finished', `isMuted_${this.#videoNode.muted ? 'Y' : 'N'}`);
			}
			if (!this.#hasAutoPlayed) {
				this.#hasAutoPlayed = this.#videoNode.muted;
			}
			this.stop();
			main_core.Dom.remove(this.#progressBar.getContainer());
			this.setMute(true);
			if (this.#loop) {
				this.play();
			}
		}
		#scaleTo(x) {
			this.#playerNode.style.transform = `scale(${x})`;
		}
		#onPause() {
			this.#scaleTo(1);
			if (this.#analyticsCallback && (!this.#videoNode.muted || !this.#hasAutoPlayed)) {
				this.#analyticsCallback('on-pause');
			}
		}
		#onPlay() {
			this.#scaleTo(this.#scale);
			if (this.#analyticsCallback && (!this.#videoNode.muted || !this.#hasAutoPlayed)) {
				this.#analyticsCallback('on-play');
			}
		}
		play() {
			this.#videoNode.play();
			main_core.Dom.removeClass(this.render(), '--stop');
		}
		setMute(mute) {
			this.#videoNode.muted = mute;
		}
		getPlayState() {
			return this.#currentPlayState;
		}
		pause() {
			this.#videoNode.pause();
		}
		stop() {
			this.pause();
			this.#currentPlayState = RoundPlayer.PLAY_STATE_BACKGROUND;
			this.#videoNode.currentTime = 0;
			main_core.Dom.addClass(this.render(), '--stop');
		}
		userPlay() {
			this.stop();
			this.#currentPlayState = RoundPlayer.PLAY_STATE_USER;
			this.#progressBar.setValue(0);
			main_core.Dom.remove(this.#progressBar.getContainer());
			this.#progressBar.renderTo(this.#playerNode);
			this.setMute(false);
			this.play();
		}
	}

	class HeaderBuilder {
		#options = null;
		#content;
		#player;
		constructor(options) {
			this.#options = options;
		}
		buildPlayer(playerOptions) {
			return new RoundPlayer({
				wrapper: playerOptions.wrapper,
				pausePlayerWidth: playerOptions.width,
				scale: playerOptions.scale,
				posterUrl: playerOptions.posterUrl,
				videos: playerOptions.videos,
				loop: playerOptions.loop,
				autoplay: playerOptions.autoplay,
				muted: playerOptions.muted,
				analyticsCallback: this.#options.analyticsCallback
			});
		}
		renderPlayer(playerOptions) {
			if (this.#player) {
				return this.#player;
			}
			const wrapper = main_core.Tag.render`<div class="ui-popupcomponentsmaker__round-player-box"/>`;
			this.#player = this.buildPlayer({
				...playerOptions,
				wrapper
			});
			if (this.#player) {
				return this.#player.render();
			}
			return main_core.Tag.render``;
		}
		getPlayer() {
			return this.#player;
		}
		renderTitle(titleOptions) {
			const title = main_core.Tag.render`
			<div class="ui-popupcomponentsmaker-header-tariff__header-content"></div>
		`;
			if (!main_core.Type.isNil(titleOptions.title)) {
				main_core.Dom.append(main_core.Tag.render`<div class="ui-popupcomponentsmaker-header-tariff__title">${titleOptions.title}</div>`, title);
			}
			if (!main_core.Type.isNil(titleOptions.subtitle)) {
				main_core.Dom.append(main_core.Tag.render`<div class="ui-popupcomponentsmaker-header-tariff__subtitle">${titleOptions.subtitle}</div>`, title);
			}
			if (!main_core.Type.isNil(titleOptions.headTitle)) {
				const headTitle = ui_system_typography.Text.render(titleOptions.headTitle, {
					size: '4xs',
					transform: 'uppercase',
					accent: true,
					className: 'ui-popupcomponentsmaker-header-tariff__uppertitle'
				});
				main_core.Dom.append(headTitle, title);
			}
			return title;
		}
		renderDescription(descriptionOptions) {
			const descriptionText = main_core.Tag.render`
			<div class="ui-popupcomponentsmaker-header-tariff__box"></div>
		`;
			if (!main_core.Type.isNil(descriptionOptions.headTitle)) {
				const headTitle = ui_system_typography.Headline.render(descriptionOptions.headTitle, {
					size: 'sm',
					accent: true,
					className: 'ui-popupcomponentsmaker-header-tariff__headtitle'
				});
				main_core.Dom.append(headTitle, descriptionText);
			}
			let moreLink = main_core.Tag.render``;
			if (!main_core.Type.isNil(descriptionOptions.code) || !main_core.Type.isNil(descriptionOptions.moreHelperCode)) {
				const onclick = e => {
					e.stopPropagation();
					if (descriptionOptions.code) {
						ui_infoHelper.FeaturePromotersRegistry.getPromoter({
							code: descriptionOptions.code
						}).show();
					} else if (descriptionOptions.moreHelperCode && top.BX && top.BX.Helper) {
						top.BX.Helper.show(`redirect=detail&code=${descriptionOptions.moreHelperCode}`);
					}
				};
				moreLink = main_core.Tag.render`<a onclick="${onclick}" target="_blank" class="ui-popupcomponentsmaker-header-tariff__more">${descriptionOptions.moreLabel}</a>`;
			}
			if (!main_core.Type.isNil(descriptionOptions.title)) {
				const descTitle = main_core.Tag.render`<div class="ui-popupcomponentsmaker-header-tariff__title">
				${`${descriptionOptions.title} `}
				${moreLink}
			</div>`;
				main_core.Dom.append(descTitle, descriptionText);
			}
			if (!main_core.Type.isNil(descriptionOptions.subtitle)) {
				main_core.Dom.append(main_core.Tag.render`<div class="ui-popupcomponentsmaker-header-tariff__subtitle">${descriptionOptions.subtitle}</div>`, descriptionText);
			}
			if (!main_core.Type.isNil(descriptionOptions.subtitleDescription)) {
				main_core.Dom.append(main_core.Tag.render`<div class="ui-popupcomponentsmaker-header-tariff__text">${descriptionOptions.subtitleDescription}</div>`, descriptionText);
			}
			let roundContent = '';
			if (main_core.Type.isPlainObject(descriptionOptions.roundContent)) {
				roundContent = this.renderPlayer(descriptionOptions.roundContent);
			} else if (main_core.Type.isStringFilled(descriptionOptions.roundContent)) {
				roundContent = this.renderIcon(descriptionOptions.roundContent, '--with-bg');
			} else if (main_core.Type.isDomNode(descriptionOptions.roundContent)) {
				roundContent = this.embedIcon(descriptionOptions.roundContent, '--with-bg');
			} else if (descriptionOptions?.avatarUrl) {
				roundContent = this.renderAvatar(descriptionOptions.avatarUrl);
			}
			const descriptionBlock = main_core.Tag.render`
			<div class="ui-popupcomponentsmaker-header-tariff__message-wrapper">
				${roundContent}
				${descriptionText}
			</div>
		`;
			const description = new ui_popupcomponentsmaker.PopupComponentsMakerItem({
				html: descriptionBlock,
				withoutBackground: false
			});
			main_core.Dom.addClass(description.getContainer(), 'ui-popupcomponentsmaker-header-tariff__section-message-wrapper');
			if (!main_core.Type.isNil(descriptionOptions.subtitleDescription)) {
				description.getContainer().style.marginTop = '14px';
			}
			description.getContainer().classList.add('--transparent');
			return description.getContainer();
		}
		renderBtn(btnOptions) {
			const btn = btnOptions instanceof ui_buttons.Button ? btnOptions : new ui_buttons.Button({
				text: btnOptions.label,
				color: ui_buttons.ButtonColor.LIGHT_BORDER,
				size: ui_buttons.ButtonSize.SMALL,
				link: btnOptions.url,
				onclick: () => {
					if (this.#options.analyticsCallback) {
						this.#options.analyticsCallback('click-button-header', btnOptions.url);
					}
				},
				round: true,
				noCaps: true
			});
			btn.addClass('ui-popupcomponentsmaker-header-tariff__button ui-btn-themes');
			return btn.render();
		}
		renderIcon(iconClass, wrapperClass = '') {
			if (main_core.Type.isStringFilled(iconClass)) {
				return main_core.Tag.render`
				<div class="ui-popupcomponentsmaker-header-tariff__icon ${wrapperClass}">
					<div class="ui-icon-set ${iconClass}"></div>
				</div>
			`;
			}
			return main_core.Tag.render``;
		}
		embedIcon(icon, wrapperClass = '') {
			if (main_core.Type.isDomNode(icon)) {
				return main_core.Tag.render`
				<div class="ui-popupcomponentsmaker-header-tariff__icon ${wrapperClass}">
					${icon}
				</div>
			`;
			}
			return main_core.Tag.render``;
		}
		renderAvatar(avatarUrl) {
			if (main_core.Type.isStringFilled(avatarUrl)) {
				const avatar = main_core.Tag.render`<div class="ui-popupcomponentsmaker-header-tariff__avatar"</div>`;
				main_core.Dom.style(avatar, 'background-image', `url("${avatarUrl}")`);
				return main_core.Tag.render`
				<div style="align-self: flex-start;">
					${avatar}
				</div>
			`;
			}
			return main_core.Tag.render``;
		}
		render() {
			if (this.#content) {
				return this.#content;
			}
			let btnContent = '';
			if (this.#options.button) {
				btnContent = main_core.Tag.render`
				<div class="ui-popupcomponentsmaker-header-tariff__button-bar">
					${this.renderBtn(this.#options.button)}
				</div>
			`;
			}
			this.#content = main_core.Tag.render`
			<div class="ui-popupcomponentsmaker-header-tariff__wrapper">
				<div class="ui-popupcomponentsmaker-header-tariff__title-section">
					${this.#options.icon instanceof HTMLElement ? this.embedIcon(this.#options.icon) : this.renderIcon(this.#options.iconClass, this.#options.top?.headTitle ? '--icon-small' : '')}
					${this.renderTitle(this.#options.top)}
				</div>
	
				${this.renderDescription(this.#options.info)}
				${btnContent}
	
			</div>
		`;
			return this.#content;
		}
	}

	class PopupHeader extends ui_popupcomponentsmaker.PopupComponentsMakerItem {
		constructor(options = {}) {
			options.withoutBackground = true;
			options.backgroundColor = null;
			options.backgroundImage = null;
			super(options);
		}
		getContainer() {
			if (!this.layout.container) {
				const theme = this.#getThemePicker()?.getAppliedTheme();
				this.layout.container = main_core.Tag.render`<div class="ui-popupcomponentsmaker__header">${this.getContent()}</div>`;
				this.bacgroundNode = main_core.Tag.render`<div class="ui-popupcomponentsmaker__header-background"></div>`;
				main_core.Dom.append(this.bacgroundNode, this.layout.container);
				if (theme) {
					this.#applyTheme(this.bacgroundNode, theme);
				}
				main_core_events.EventEmitter.subscribe('BX.Intranet.Bitrix24:ThemePicker:onThemeApply', event => {
					this.#applyTheme(this.bacgroundNode, event.data.theme);
				});
			}
			return super.getContainer();
		}
		#getThemePicker() {
			return BX.Intranet?.Bitrix24?.ThemePicker.Singleton ?? top.BX.Intranet?.Bitrix24?.ThemePicker.Singleton;
		}
		#applyTheme(container, theme) {
			const previewImage = `url('${main_core.Text.encode(theme.previewImage)}')`;
			main_core.Dom.style(container, 'backgroundImage', previewImage);
			if (theme.previewColor) {
				main_core.Dom.style(container, 'backgroundColor', theme.previewColor);
			}
			main_core.Dom.removeClass(this.layout.container, 'bitrix24-dark-theme bitrix24-light-theme bitrix24-default-theme');
			let themeClass = 'bitrix24-default-theme';
			if (theme.id !== 'default') {
				themeClass = String(theme.id).indexOf('dark:') === 0 ? '--ui-context-edge-light' : '--ui-context-edge-dark';
			}
			main_core.Dom.addClass(this.layout.container, themeClass);
		}
		static createByJson(popupId, options) {
			const builder = new HeaderBuilder(options);
			const header = new PopupHeader({
				html: builder.render()
			});
			main_core_events.EventEmitter.subscribe('BX.Main.Popup:onClose', event => {
				if (popupId === event.target.uniquePopupId) {
					builder.getPlayer()?.stop();
				}
			});
			return header;
		}
	}

	class Skeleton {
		#height;
		#width;
		constructor(height = 447, width = 344) {
			this.#height = height;
			this.#width = width;
		}
		get() {
			return main_core.Tag.render`
			<div style="height: ${this.#height}px; width: ${this.#width}px;" class="popup-with-header-skeleton__wrap">
				<div class="popup-with-header-skeleton__header">
					<div class="popup-with-header-skeleton__header-top">
						<div class="popup-with-header-skeleton__header-circle">
							<div class="popup-with-header-skeleton__header-circle-inner"></div>
						</div>
						<div style="width: 100%;">
							<div style="margin-bottom: 12px; max-width: 219px; height: 6px; background: rgba(255,255,255,.8);" class="popup-with-header-skeleton__line"></div>
							<div style="max-width: 119px; height: 4px;" class="popup-with-header-skeleton__line"></div>
						</div>
					</div>
					<div class="popup-with-header-skeleton__header-bottom">
						<div class="popup-with-header-skeleton__header-bottom-circle-box">
							<div class="popup-with-header-skeleton__header-bottom-circle"></div>
						</div>
						<div style="width: 100%;">
							<div style="margin-bottom: 9px; max-width: 193px; height: 5px;" class="popup-with-header-skeleton__line"></div>
							<div style="margin-bottom: 15px; max-width: 163px; height: 5px;" class="popup-with-header-skeleton__line"></div>
							<div style="margin-bottom: 9px; max-width: 156px; height: 2px;" class="popup-with-header-skeleton__line"></div>
							<div style="margin-bottom: 9px; max-width: 93px; height: 2px;" class="popup-with-header-skeleton__line"></div>
						</div>
					</div>
				</div>
				<div class="popup-with-header-skeleton__bottom">
					${this.#getInnerBlock()}
					${this.#getInnerBlock('--green')}
				</div>
			</div>
		`;
		}
		#getInnerBlock(btnClass = '') {
			return main_core.Tag.render`
			<div class="popup-with-header-skeleton__bottom-inner">
				<div class="popup-with-header-skeleton__bottom-title">
					<div class="popup-with-header-skeleton__bottom-left">
						<div style="margin-top: 9px; max-width: 183px; height: 5px;" class="popup-with-header-skeleton__line"></div>
					</div>
					<div class="popup-with-header-skeleton__bottom-right">
						<div class="popup-with-header-skeleton-btn ${btnClass}"></div>
					</div>
				</div>
				<div class="popup-with-header-skeleton__bottom-desc">
					<div style="margin-bottom: 9px; max-width: 238px; height: 3px; background: rgba(149,156,164,.23);" class="popup-with-header-skeleton__line --dark-animation"></div>
					<div style="margin-bottom: 9px; max-width: 201px; height: 3px; background: rgba(149,156,164,.23);" class="popup-with-header-skeleton__line --dark-animation"></div>
					<div style="margin-bottom: 9px; max-width: 220px; height: 3px; background: rgba(149,156,164,.23);" class="popup-with-header-skeleton__line --dark-animation"></div>
				</div>
			</div>
		`;
		}
	}

	class PopupWithHeader extends ui_popupcomponentsmaker.PopupComponentsMaker {
		#popupOptions;
		constructor(options) {
			super(options);
			this.header = options.header instanceof PopupHeader ? options.header : null;
			this.template = options.template instanceof ui_popupWithHeader.BaseTemplate ? options.template : null;
			this.asyncData = options.asyncData instanceof BX.Promise || options.asyncData instanceof Promise ? options.asyncData : null;
			this.animationTemplate = options.animationTemplate ?? true;
			this.skeletonHeight = options.skeletonHeight ?? 447;
			this.skeletonWidth = options.skeletonWidth ?? 344;
			this.analyticsCallback = main_core.Type.isFunction(options.analyticsCallback) ? options.analyticsCallback : null;
			this.#popupOptions = main_core.Type.isPlainObject(options.popupOptions) ? options.popupOptions : {};
		}
		getPopup() {
			if (!this.popup) {
				const popupWidth = this.width ? this.width : 344;
				const popupId = this.id ? `${this.id}-popup` : null;
				let content = [];
				if (!this.asyncData) {
					content = main_core.Tag.render`
					<div>
						${this.getHeaderWrapper()}
					<div>
				`;
					if (this.content.length > 0) {
						content.append(main_core.Tag.render`<div style="padding: 0 ${this.padding}px ${this.padding}px ${this.padding}px">${this.getContentWrapper()}</div>`);
					}
				}
				this.popup = new main_popup.Popup(popupId, this.target, {
					className: 'ui-popupcomponentmaker',
					contentBackground: 'transparent',
					contentPadding: this.contentPadding,
					angle: this.useAngle ? {
						offset: popupWidth / 2 - 16
					} : false,
					offsetTop: this.offsetTop,
					width: popupWidth,
					offsetLeft: -(popupWidth / 2) + (this.target ? this.target.offsetWidth / 2 : 0) + 40,
					autoHide: true,
					closeByEsc: true,
					padding: 0,
					animation: 'fading-slide',
					content,
					cacheable: this.cacheable,
					...this.#popupOptions
				});
				if (this.asyncData) {
					const container = this.popup.getContentContainer();
					main_core.Dom.clean(container);
					main_core.Dom.append(this.getSkeleton(), container);
					this.preparePopupAngly(container);
					if (main_core.Type.isDomNode(container.parentNode)) {
						main_core.Dom.addClass(container.parentNode, '--with-header');
					}
					this.asyncData.then(response => {
						main_core.Dom.clean(container);
						response.data.header.analyticsCallback = this.analyticsCallback;
						this.header = PopupHeader.createByJson(popupId, response.data.header);
						let hasContent = response.data.items && this.template;
						content = main_core.Tag.render`
						<div ${hasContent ? 'class="ui-popupcomponentmaker-wrap --with-border-radius-content"' : ''}>
							${this.getHeaderWrapper()}
						<div>
					`;
						if (hasContent) {
							this.template.setOptions({
								items: response.data.items,
								analyticsCallback: this.analyticsCallback
							});
							this.content = this.template.getContent();
							this.contentWrapper = null;
							if (main_core.Dom.hasClass(this.getHeaderWrapper(), '--empty-content')) {
								main_core.Dom.removeClass(this.getHeaderWrapper(), '--empty-content');
							}
							if (!this.getHeaderWrapper().querySelector('.ui-popupcomponentsmaker__round-player-box') && !main_core.Dom.hasClass(this.getHeaderWrapper(), '--without-video')) {
								main_core.Dom.addClass(this.getHeaderWrapper(), '--without-video');
							}
							main_core.Dom.addClass(this.getHeaderWrapper(), '--with-border-radius-wrap');
							if (this.content.length > 0) {
								content.append(main_core.Tag.render`<div class="ui-popupcomponentmaker__content-wrap-round"><div class="ui-popupcomponentmaker__content-wrap">${this.getContentWrapper()}</div></div>`);
							} else {
								hasContent = false;
							}
						}
						main_core.Dom.append(content, container);
						if (hasContent) {
							if (this.popup.isShown()) {
								this.#prepareItemsContent(content);
							} else {
								this.popup.subscribeOnce('onShow', () => {
									this.#prepareItemsContent(content);
								});
							}
						}
						this.popup.adjustPosition({
							forceBindPosition: true,
							position: this.popup.isBottomAngle() ? 'top' : 'bottom'
						});
					});
				}
				this.popup.getContentContainer().style.overflowX = null;
			}
			return this.popup;
		}
		#prepareItemsContent(content) {
			main_core.Dom.addClass(this.getContentWrapper(), 'ui-popup-with-header__content');
			if (this.popup.isBottomAngle() || !this.animationTemplate) {
				main_core.Dom.style(this.getContentWrapper(), 'transition', 'none');
			}
			if (this.getContentWrapper().scrollHeight > 287 && !main_core.Dom.hasClass(this.getContentWrapper(), '--active-scroll')) {
				main_core.Dom.style(this.getContentWrapper(), 'height', '287px');
				main_core.Dom.style(this.getContentWrapper(), 'overflow-y', 'scroll');
				main_core.Dom.addClass(content, 'active-scroll');
			} else {
				main_core.Dom.style(this.getContentWrapper(), 'height', `${this.getContentWrapper().scrollHeight}px`);
			}
		}
		getSkeleton() {
			if (!this.skeleton) {
				this.skeleton = new Skeleton(this.skeletonHeight, this.skeletonWidth).get();
				const theme = this.#getThemePicker()?.getAppliedTheme();
				if (!theme) {
					return this.skeleton;
				}
				const headerContainer = this.skeleton.querySelector('.popup-with-header-skeleton__header');
				this.#applyTheme(headerContainer, theme);
				main_core_events.EventEmitter.subscribe('BX.Intranet.Bitrix24:ThemePicker:onThemeApply', event => {
					this.#applyTheme(headerContainer, event.data.theme);
				});
			}
			return this.skeleton;
		}
		preparePopupAngly(popupContainer) {
			const angly = popupContainer?.parentNode?.querySelector('.popup-window-angly--arrow');
			if (main_core.Type.isDomNode(angly)) {
				const theme = this.#getThemePicker()?.getAppliedTheme();
				if (theme) {
					this.#applyTheme(angly, theme);
					main_core_events.EventEmitter.subscribe('BX.Intranet.Bitrix24:ThemePicker:onThemeApply', event => {
						this.#applyTheme(angly, event.data.theme);
					});
				}
				main_core.Dom.style(angly, 'background-position', 'center top');
				main_core.Dom.addClass(popupContainer?.parentNode, '--with-header');
			}
		}
		#getThemePicker() {
			return BX.Intranet?.Bitrix24?.ThemePicker.Singleton ?? top.BX.Intranet?.Bitrix24?.ThemePicker.Singleton;
		}
		#applyTheme(container, theme) {
			const previewImage = `url('${main_core.Text.encode(theme.previewImage)}')`;
			main_core.Dom.style(container, 'backgroundImage', previewImage);
			if (theme.previewColor) {
				main_core.Dom.style(container, 'backgroundColor', theme.previewColor);
			}
			main_core.Dom.removeClass(container, 'bitrix24-dark-theme bitrix24-light-theme bitrix24-default-theme');
			let themeClass = 'bitrix24-default-theme';
			if (theme.id !== 'default') {
				themeClass = String(theme.id).indexOf('dark:') === 0 ? '--ui-context-edge-light' : '--ui-context-edge-dark';
			}
			main_core.Dom.addClass(container, themeClass);
		}
		getHeaderWrapper() {
			if (!this.header) {
				return null;
			}
			if (!this.headerWrapper) {
				this.headerWrapper = main_core.Tag.render`
				<div class="ui-popupcomponentmaker__header-content"></div>
			`;
				if (this.content.length <= 0) {
					this.headerWrapper.classList.add('--empty-content');
				}
				const sectionNode = this.getSection();
				if (this.header?.marginBottom) {
					main_core.Type.isNumber(this.header.marginBottom) ? sectionNode.style.marginBottom = `${this.header.marginBottom}px` : null;
				}
				if (this.header?.className) {
					main_core.Dom.addClass(sectionNode, this.header.className);
				}
				if (main_core.Type.isDomNode(this.header?.html)) {
					sectionNode.appendChild(this.getItem(this.header).getContainer());
					this.headerWrapper.appendChild(sectionNode);
				}
				if (main_core.Type.isFunction(this.header?.html?.then)) {
					this.adjustPromise(this.header, sectionNode);
					this.headerWrapper.appendChild(sectionNode);
				}
			}
			return this.headerWrapper;
		}
	}

	class BaseTemplate {
		getContent() {
			throw new Error('Must be implemented in a child class');
		}
		setOptions(options) {
			this.options = options;
		}
	}

	class SaleTemplate extends BaseTemplate {
		#cache = new main_core.Cache.MemoryCache();
		#analyticsCallback;
		constructor(options = {}) {
			super();
			this.options = options;
			this.#analyticsCallback = main_core.Type.isFunction(options.analyticsCallback) ? options.analyticsCallback : null;
		}
		getContent() {
			return this.#cache.remember('popup-content', () => {
				const content = [];
				this.options.items.forEach((item, index) => {
					const itemContent = this.#getItemContent(item);
					if (item.styles?.color) {
						main_core.Dom.style(itemContent, 'color', item.styles.color);
					}
					content.push({
						html: itemContent,
						background: item.styles?.background,
						margin: index === 0 ? '12px 0 0 0' : null,
						borderColor: item.styles?.borderColor
					});
				});
				return content;
			});
		}
		#getItemContent(config) {
			return main_core.Tag.render`
			<div class="ui-popupconstructor-content-item-wrapper --noflex">
				<div class="ui-popupconstructor-content-item-wrapper__header">
					<div class="ui-popupconstructor-content-item-wrapper-title">
						${config.icon ? this.#getIcon(config.icon) : null}
						${config.title ? this.#getTitle(config.title) : null}
					</div>
					<div class="ui-popupconstructor-content-item__header-button">
						${config.button ? this.#getButton(config.button) : null}
					</div>
				</div>
				<div>
					${config.description ? this.#getDescription(config.description) : null}
					${config.more ? this.#getMoreLink(config.more, config.button) : null}
				</div>
			</div>
		`;
		}
		#getTitle(config) {
			const title = main_core.Tag.render`
			<div class="ui-popupconstructor-content-item__title">${config.text}</div>
		`;
			this.#setTextStyles(title, config);
			return title;
		}
		#getIcon(config) {
			const icon = main_core.Tag.render`
			<div class="ui-popupconstructor-content-item__icon ui-icon-set --${config.name}"></div>
		`;
			if (config.color) {
				main_core.Dom.style(icon, 'background-color', config.color);
			}
			return icon;
		}
		#getDescription(config) {
			const description = main_core.Tag.render`
			<div class="ui-popupconstructor-content-item__description">
				${config.text}
			</div>
		`;
			this.#setTextStyles(description, config);
			return description;
		}
		#getMoreLink(config, configMainButton) {
			const onclick = () => {
				if (config.code) {
					ui_infoHelper.FeaturePromotersRegistry.getPromoter({
						code: config.code
					}).show();
				} else if (config.articleId) {
					top.BX.Helper.show(`redirect=detail&code=${config.articleId}`);
				}
				if (this.#analyticsCallback) {
					this.#analyticsCallback('click-more', configMainButton.url);
				}
			};
			const moreLink = main_core.Tag.render`
			<div class="ui-popupconstructor-content-item__more-link" onclick="${onclick}">${config.text.text}</div>
		`;
			this.#setTextStyles(moreLink, config.text);
			return moreLink;
		}
		#getButton(config) {
			const buttonTag = config.target || config.action ? ui_buttons.ButtonTag.BUTTON : ui_buttons.ButtonTag.LINK;
			const button = new ui_buttons.Button({
				text: config.text,
				size: ui_buttons.Button.Size.EXTRA_SMALL,
				useAirDesign: true,
				style: config?.airStyle ?? ui_buttons.AirButtonStyle.FILLED,
				color: ui_buttons.ButtonColor.PRIMARY,
				noCaps: true,
				tag: buttonTag,
				link: config.target || config.action ? null : config.url,
				wide: true,
				events: {
					mousedown: () => {
						if (this.#analyticsCallback) {
							this.#analyticsCallback(config?.analyticsEvent ?? 'click-button', config.url);
						}
					}
				},
				onclick: () => {
					if (config.target) {
						window.open(config.url, config.target);
					} else if (config.action && config.action === 'activateDemo') {
						button.setState(ui_buttons.ButtonState.WAITING);
						return ui_infoHelper.InfoHelper.activateDemoLicense().finally(() => button.setWaiting(false));
					}
					return null;
				}
			});
			if (config.backgroundColor) {
				main_core.Dom.style(button.render(), 'background-color', config.backgroundColor);
				button.setColor(ui_buttons.Button.Color.LIGHT);
			}
			return button.render();
		}
		#getButtonDescription(config) {
			const buttonDescription = main_core.Tag.render`
			<div class="ui-popupconstructor-content-item__button-description">
				${config.text}
			</div>
		`;
			this.#setTextStyles(buttonDescription, config);
			return buttonDescription;
		}
		#setTextStyles(element, config) {
			if (config.color) {
				main_core.Dom.style(element, 'color', config.color);
			}
			if (config.fontSize) {
				main_core.Dom.style(element, 'font-size', config.fontSize);
			}
			if (config.weight) {
				main_core.Dom.style(element, 'font-weight', config.weight);
			}
		}
	}

	exports.BaseTemplate = BaseTemplate;
	exports.PopupHeader = PopupHeader;
	exports.PopupWithHeader = PopupWithHeader;
	exports.SaleTemplate = SaleTemplate;

})(this.BX.UI = this.BX.UI || {}, BX, BX.Event, BX.UI, BX, BX.UI, BX.UI, BX.UI.IconSet, BX.UI, BX.UI.System.Typography, BX.Main, BX.UI);
//# sourceMappingURL=popup-with-header.bundle.js.map
