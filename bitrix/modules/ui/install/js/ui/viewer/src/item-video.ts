import {
	Browser,
	Dom,
	Type,
	Uri,
	ajax,
} from 'main.core';
import { EventEmitter } from 'main.core.events';

import { type Controller } from './controller';
import {
	Item,
	type ItemOptions,
	type ItemResponse,
	type ReloadOptions,
	type ShowOptions,
	type VideoSource,
	type ViewerNode,
} from './item';
import { type ViewerWindow } from './register-viewer';
import {
	getVideoPlayer,
	loadVideoPlayer,
	type LoadedPlayer,
	type VideoJsPlayer,
	type ViewerPlayer,
} from './video-player';

declare const window: ViewerWindow;

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class Video extends Item
{
	declare player: ViewerPlayer | null;
	declare sources: VideoSource[] | undefined;
	declare contentNode: HTMLElement | null;
	declare forceTransformation: boolean;
	declare videoWidth: number | null;
	declare playerId: string;
	declare width?: number | string;
	declare height?: number | string;
	declare resolveContentWidth?: (width: number) => void;

	constructor(rawOptions?: ItemOptions)
	{
		super(rawOptions);

		this.player = null;
		this.sources = [];
		this.contentNode = null;
		this.forceTransformation = false;
		this.videoWidth = null;
		this.playerId = `playerId_${this.generateUniqueId()}`;
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.playerId = `playerId_${this.generateUniqueId()}`;

		if (Type.isStringFilled(node.dataset.sources))
		{
			const sources: VideoSource[] = JSON.parse(node.dataset.sources);
			if (Type.isArray(sources))
			{
				this.sources = sources.map((source) => {
					if (source.type === 'video/quicktime')
					{
						const mp4 = { ...source };
						mp4.type = 'video/mp4';

						return mp4;
					}

					return source;
				});

				if (
					Type.isStringFilled(node.dataset.viewerWidth)
					&& Type.isStringFilled(node.dataset.viewerHeight)
				)
				{
					this.width = node.dataset.viewerWidth;
					this.height = node.dataset.viewerHeight;
				}
			}
		}
		else if (!Type.isUndefined(node.dataset.viewerResized))
		{
			this.sources = [
				{ src: node.dataset.src, type: node.dataset.type },
				{ src: node.dataset.src, type: 'video/mp4' },
			];
			this.width = node.dataset.width;
			this.height = node.dataset.height;
		}
	}

	applyReloadOptions(options: ReloadOptions): void
	{
		if (options.forceTransformation)
		{
			this.forceTransformation = true;
		}
	}

	loadData(): Promise<Item>
	{
		return new Promise((resolve, reject) => {
			const rejectWithError = (): void => {
				// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
				reject({ item: this, type: 'error' });
			};

			loadVideoPlayer().then(() => {
				if ((this.sources as VideoSource[]).length > 0 && !this.forceTransformation)
				{
					resolve(this);

					return;
				}

				const headers = [
					{
						name: 'BX-Viewer-src',
						value: this.src,
					},
				];

				headers.push({
					name: this.forceTransformation ? 'BX-Viewer-force-transformation' : 'BX-Viewer',
					value: 'video',
				});

				const ajaxPromise = ajax.promise({
					url: Uri.addParam(String(this.src), { ts: 'bxviewer' }),
					method: 'GET',
					dataType: 'json',
					headers,
				});

				ajaxPromise.then((response: ItemResponse) => {
					if (!response || !response.data)
					{
						const errors = response ? response.errors : [];

						// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
						reject({
							item: this,
							type: 'error',
							errors: errors || [],
						});

						return;
					}

					if (Object.prototype.hasOwnProperty.call(response.data, 'pullTag'))
					{
						if (!this.isTransforming)
						{
							this.registerTransformationHandler(response.data.pullTag);
						}
						this.isTransforming = true;
					}
					else
					{
						this.isTransforming = false;
						if (response.data.data)
						{
							this.width = response.data.data.width;
							this.height = response.data.data.height;
							this.sources = response.data.data.sources;
						}

						resolve(this);
					}
				}).catch(rejectWithError);
			}).catch(rejectWithError);
		});
	}

	handleAfterInit(): void
	{
		if (this.handleVideoError())
		{
			return;
		}

		const { vjsPlayer } = this.player as LoadedPlayer;
		if (vjsPlayer.videoWidth() > 0 && vjsPlayer.videoHeight() > 0)
		{
			this.adjustVideo();
		}
		else
		{
			EventEmitter.subscribeOnce(this.player as ViewerPlayer, 'Player:onLoadedMetadata', () => {
				this.adjustVideo();
			});
		}
	}

	handleVideoError(): boolean
	{
		if ((this.player as LoadedPlayer).vjsPlayer.error() && !this.forceTransformation)
		{
			(this.controller as Controller).reload(this, {
				forceTransformation: true,
			});

			return true;
		}

		return false;
	}

	adjustVideo(): void
	{
		const container = this.contentNode;
		if (!container)
		{
			return;
		}

		if (!(this.player as ViewerPlayer).vjsPlayer)
		{
			return;
		}

		this.adjustVideoWidth(
			(this.player as ViewerPlayer).width,
			(this.player as ViewerPlayer).height,
			(this.player as LoadedPlayer).vjsPlayer.videoWidth(),
			(this.player as LoadedPlayer).vjsPlayer.videoHeight(),
		);

		Dom.addClass(container, 'player-loaded');
		Dom.style(container, 'opacity', 1);

		(this.controller as Controller).hideLoading();
	}

	adjustVideoWidth(
		maxWidth: number,
		maxHeight: number,
		videoWidth: number,
		videoHeight: number,
	): boolean
	{
		if (!maxWidth || !maxHeight || !videoWidth || !videoHeight)
		{
			return false;
		}

		const boundedHeight = Math.min(maxHeight, window.innerHeight - 250);

		let width = Math.max(videoWidth, 400);
		let height = Math.max(videoHeight, 130);
		if (videoHeight > boundedHeight || videoWidth > maxWidth)
		{
			const resultRelativeSize = maxWidth / boundedHeight;
			const videoRelativeSize = videoWidth / videoHeight;
			let reduceRatio = 1;
			if (resultRelativeSize > videoRelativeSize)
			{
				reduceRatio = boundedHeight / videoHeight;
			}
			else
			{
				reduceRatio = maxWidth / videoWidth;
			}

			width = Math.max(videoWidth * reduceRatio, 400);
			height = Math.max(videoHeight * reduceRatio, 130);
		}

		(this.player as LoadedPlayer).vjsPlayer.fluid(false);

		Dom.style(this.contentNode, 'width', `${width}px`);
		Dom.style(this.contentNode, 'height', `${height}px`);

		(this.player as LoadedPlayer).vjsPlayer.width('auto');
		(this.player as LoadedPlayer).vjsPlayer.height('auto');

		Dom.style((this.player as LoadedPlayer).vjsPlayer.el(), 'width', '100%');
		Dom.style((this.player as LoadedPlayer).vjsPlayer.el(), 'min-width', '300px');
		Dom.style((this.player as LoadedPlayer).vjsPlayer.el(), 'aspect-ratio', `${width} / ${height}`);
		Dom.style((this.player as LoadedPlayer).vjsPlayer.el(), 'height', 'auto');

		this.videoWidth = width;
		this.resolveContentWidth?.(this.videoWidth);

		return true;
	}

	getContentWidth(): Promise<number>
	{
		return new Promise((resolve) => {
			this.resolveContentWidth = resolve;

			if (this.videoWidth)
			{
				resolve(this.videoWidth);
			}
		});
	}

	render(options?: ShowOptions): HTMLElement | null | void
	{
		if (this.player === null)
		{
			this.player = new (getVideoPlayer().Player)(this.playerId, {
				autoplay: options?.asFirstToShow === true,
				width: this.width,
				height: this.height,
				sources: this.sources,
				disablePictureInPicture: this.shouldDisablePictureInPicture(),
			});

			(this.controller as Controller).showLoading();

			EventEmitter.subscribe(this.player, 'Player:onAfterInit', this.handleAfterInit.bind(this));
			EventEmitter.subscribe(this.player, 'Player:onError', this.handleVideoError.bind(this));
			EventEmitter.subscribe(this.player, 'Player:onEnterPictureInPicture', () => {
				(this.controller as Controller).close();
			});

			EventEmitter.subscribe(this.player, 'Player:onLeavePictureInPicture', () => {
				if (this.player)
				{
					this.player.pause();
					if (!(this.controller as Controller).isOpen())
					{
						this.player.destroy();
						this.player = null;
					}
				}
			});

			this.contentNode = Dom.create('div', {
				attrs: {
					className: 'ui-viewer-video',
				},
				style: {
					opacity: 0,
				},
				children: [
					this.player.createElement() as HTMLElement,
				],
			});
		}
		else
		{
			this.adjustVideo();
		}

		return this.contentNode;
	}

	shouldDisablePictureInPicture(): boolean
	{
		return Browser.isFirefox() || navigator.userAgent.includes('YaBrowser');
	}

	asFirstToShow(): void
	{
		if (this.player)
		{
			(this.player.vjsPlayer as VideoJsPlayer).one('canplay', () => {
				(this.player as ViewerPlayer).mute(false);
				(this.player as ViewerPlayer).play();
				(this.player as ViewerPlayer).focus();
			});
		}
	}

	afterRender(): void
	{
		const disablePictureInPicture = this.shouldDisablePictureInPicture()
			&& !(this.player as ViewerPlayer).isInited();

		(this.player as ViewerPlayer).init();

		if (disablePictureInPicture)
		{
			const controlBar = (this.player as LoadedPlayer).vjsPlayer.controlBar;
			const removePlayerControl = controlBar.removeChild;
			removePlayerControl.call(controlBar, 'PictureInPictureToggle');
		}
	}

	destroy(): void
	{
		super.destroy();

		if (this.player !== null && this.player.vjsPlayer && !this.player.vjsPlayer.isInPictureInPicture())
		{
			this.player.destroy();
			this.player = null;
		}
	}

	beforeHide(): void
	{
		if (this.player !== null && this.player.vjsPlayer && !this.player.vjsPlayer.isInPictureInPicture())
		{
			this.player.pause();
		}
	}

	handleResize(): void
	{
		this.adjustVideo();
	}
}
