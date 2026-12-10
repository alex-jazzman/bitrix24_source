import {
	Dom,
	Loc,
	Type,
	Uri,
	ajax,
} from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Item, type ItemOptions, type ItemResponse, type ViewerNode } from './item';
import { getVideoPlayer, loadVideoPlayer, type ViewerPlayer } from './video-player';

/**
 * @extends {BX.UI.Viewer.Item}
 */
export class Audio extends Item
{
	declare src: string | undefined;
	declare playerId: string;
	declare player: ViewerPlayer | null;
	declare contentNode: HTMLElement | null;
	declare errorNode: HTMLElement | null;
	declare onPlayerError: () => void;

	constructor(rawOptions?: ItemOptions)
	{
		super(rawOptions);

		this.playerId = `audio-playerId_${this.generateUniqueId()}`;
		this.player = null;
		this.contentNode = null;
		this.errorNode = null;
		this.onPlayerError = this.handlePlayerError.bind(this);
	}

	/**
	 * @param {HTMLElement} node
	 */
	setPropertiesByNode(node: ViewerNode): void
	{
		super.setPropertiesByNode(node);

		this.playerId = `audio-playerId_${this.generateUniqueId()}`;
	}

	loadData(): Promise<Item>
	{
		return new Promise((resolve, reject) => {
			const rejectWithError = (): void => {
				// eslint-disable-next-line prefer-promise-reject-errors -- the controller reads reason.item
				reject({ item: this, type: 'error' });
			};

			loadVideoPlayer().then(() => {
				const headers = [
					{
						name: 'BX-Viewer-src',
						value: this.src,
					},
					{
						name: 'BX-Viewer',
						value: 'audio',
					},
				];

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

					const data = response.data.data || {};
					if (Type.isStringFilled(data.contentType))
					{
						this.contentType = data.contentType;
					}

					if (Type.isStringFilled(data.src))
					{
						this.src = data.src;
					}

					resolve(this);
				}).catch(rejectWithError);
			}).catch(rejectWithError);
		});
	}

	getContentType(): string
	{
		if (Type.isStringFilled(this.contentType))
		{
			return this.contentType;
		}

		return /\.wav(?:$|[#?])/i.test(this.src as string) ? 'audio/wav' : 'audio/mpeg';
	}

	isPlaybackSupported(): boolean
	{
		const audio = document.createElement('audio');

		return audio.canPlayType(this.getContentType()) !== '';
	}

	render(): HTMLElement
	{
		if (this.contentNode !== null)
		{
			return this.contentNode;
		}

		this.contentNode = Dom.create('div', {
			props: {
				className: 'ui-viewer-audio',
			},
		});

		if (!this.isPlaybackSupported())
		{
			this.showPlaybackError();

			return this.contentNode;
		}

		this.player = new (getVideoPlayer().Player)(this.playerId, {
			width: 320,
			height: 52,
			isAudio: true,
			skin: 'vjs-viewer-audio-player-skin',
			sources: [{
				src: this.src,
				type: this.getContentType(),
			}],
		});

		EventEmitter.subscribe(this.player, 'Player:onError', this.onPlayerError);

		const playerElement = this.player.createElement() as HTMLElement;
		playerElement.setAttribute('aria-label', Loc.getMessage('JS_UI_VIEWER_AUDIO_PLAYER_LABEL') as string);
		Dom.append(playerElement, this.contentNode);

		return this.contentNode;
	}

	afterRender(): void
	{
		if (this.player !== null)
		{
			this.player.init();
		}
		else if (this.errorNode !== null)
		{
			this.focusError();
		}
	}

	handlePlayerError(): void
	{
		this.showPlaybackError();
		this.focusError();
	}

	showPlaybackError(): void
	{
		if (this.player !== null)
		{
			this.player.destroy();
			this.player = null;
		}

		this.errorNode = Dom.create('div', {
			props: {
				className: 'ui-viewer-audio-error',
			},
			attrs: {
				role: 'alert',
				'aria-live': 'assertive',
				tabindex: '-1',
			},
			children: [
				Dom.create('div', {
					props: {
						className: 'ui-viewer-audio-error-message',
					},
					text: Loc.getMessage('JS_UI_VIEWER_AUDIO_PLAYBACK_ERROR') as string,
				}),
				Dom.create('a', {
					props: {
						className: 'ui-viewer-audio-download',
						// Dom.create drops attributes with an empty value, the property keeps download=""
						download: '',
					},
					attrs: {
						href: String(this.getDownloadUrl()),
						target: '_blank',
						'aria-label': Loc.getMessage('JS_UI_VIEWER_AUDIO_DOWNLOAD') as string,
					},
					text: Loc.getMessage('JS_UI_VIEWER_AUDIO_DOWNLOAD') as string,
				}),
			],
		});

		Dom.clean(this.contentNode);
		Dom.append(this.errorNode, this.contentNode);
	}

	focusError(): void
	{
		setTimeout(() => {
			if (this.errorNode)
			{
				this.errorNode.focus();
			}
		}, 0);
	}

	beforeHide(): void
	{
		if (this.player !== null)
		{
			this.player.pause();
		}
	}

	destroy(): void
	{
		super.destroy();

		if (this.player !== null)
		{
			this.player.destroy();
			this.player = null;
		}
	}
}
