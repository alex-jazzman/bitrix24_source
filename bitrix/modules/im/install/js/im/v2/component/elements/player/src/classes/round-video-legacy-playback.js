import { type BaseEvent, EventEmitter } from 'main.core.events';

import { AudioPlaybackRate, EventType, PlaylistScope } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { PlaybackRate } from 'im.v2.lib.playback';
import { type ImModelFile } from 'im.v2.model';

import { PlaybackMode, PlaybackState, type PlaybackCommands } from '../const/round-video-player';
import { Playlist, type PlaylistTrack } from './playlist';

// RoundVideoPlayer itself: the class touches no other member of the circle
type RoundVideoLegacyHost = {
	playbackMode: string,
	currentRate: number,
	playbackState: string,
	isAutoplay: boolean,
	isPlaybackRateFeatureAvailable: boolean,
	file: ImModelFile,
	message: { id: string | number },
	videoElement: HTMLVideoElement,
	playVideo: () => void,
	pauseVideo: () => void,
	scrollIntoView: () => void,
	playlistTrack: () => PlaylistTrack,
	getEmitter: () => EventEmitter,
};

export class RoundVideoLegacyPlayback
{
	#host: RoundVideoLegacyHost;

	constructor(host: RoundVideoLegacyHost)
	{
		this.#host = host;
	}

	getCommands(): PlaybackCommands
	{
		return {
			toggle: () => this.#togglePlayMode(),
			startWithSound: () => this.#startOwnPlaybackWithSound(),
			changeRate: () => this.#handleRateControlClick(),
		};
	}

	attach(): void
	{
		this.#host.getEmitter().subscribe(EventType.player.playNext, this.#handlePlayNextRequest);
		this.#host.getEmitter().subscribe(EventType.roundVideoPlayer.onClickPlay, this.#handleOtherVideoStarted);
		EventEmitter.subscribe(EventType.playback.onServiceStart, this.#handleServiceStarted);
		this.#host.getEmitter().subscribe(EventType.audioPlayer.pause, this.#handleOtherPlayerStarted);
		if (this.#host.isPlaybackRateFeatureAvailable)
		{
			EventEmitter.subscribe(EventType.player.rateChange, this.#handleRateChange);
		}
	}

	detach(): void
	{
		this.#host.getEmitter().unsubscribe(EventType.player.playNext, this.#handlePlayNextRequest);
		this.#host.getEmitter().unsubscribe(EventType.roundVideoPlayer.onClickPlay, this.#handleOtherVideoStarted);
		EventEmitter.unsubscribe(EventType.playback.onServiceStart, this.#handleServiceStarted);
		this.#host.getEmitter().unsubscribe(EventType.audioPlayer.pause, this.#handleOtherPlayerStarted);
		// Unconditionally: the guard on the subscribe is enough, and unsubscribing a listener that was
		// never subscribed is a no-op. A condition here would leak the listener the moment it names the
		// neighbouring isPlaybackRateAvailable, which is reactive and can read differently than at mount.
		EventEmitter.unsubscribe(EventType.player.rateChange, this.#handleRateChange);
	}

	playOwnVideo(): void
	{
		if (this.#host.isPlaybackRateFeatureAvailable)
		{
			// every start goes through here, so the common rate is re-read at each of them, not kept from the mount
			this.#updateRate(PlaybackRate.get());
		}

		// Only a start with sound claims the audible channel: a muted preview leaves the voice
		// messages alone. The circle owns no file the voice players know, so their own guard by
		// initiator keeps them from answering their own request - and keeps this one out of it.
		if (!this.#host.isAutoplay)
		{
			this.#host.getEmitter().emit(EventType.audioPlayer.pause, { initiator: this.#host.file.id });
		}

		void this.#host.videoElement.play();
	}

	handleEnded(): void
	{
		this.#switchToAutoplayMode();
		Playlist.getInstance(PlaylistScope.chat).onFileEnded({
			...this.#host.playlistTrack(),
			context: { emitter: this.#host.getEmitter() },
		});
	}

	#togglePlayMode()
	{
		this.#host.getEmitter().emit(EventType.roundVideoPlayer.onClickPlay, { fileId: this.#host.file.id });
		if (this.#host.playbackMode === PlaybackMode.autoplay)
		{
			Analytics.getInstance().player.onPlay(this.#host.file.id);
			this.#notifyPlaybackServiceAboutStart();
			this.#switchToManualMode();

			return;
		}

		if (this.#host.playbackState === PlaybackState.playing)
		{
			Analytics.getInstance().player.onPause(this.#host.file.id);
			this.#host.pauseVideo();
		}
		else
		{
			Analytics.getInstance().player.onPlay(this.#host.file.id);
			this.#notifyPlaybackServiceAboutStart();
			this.#host.playVideo();
		}
	}

	#startOwnPlaybackWithSound()
	{
		this.#notifyPlaybackServiceAboutStart();
		this.#switchToManualMode();
	}

	#notifyPlaybackServiceAboutStart()
	{
		EventEmitter.emit(EventType.playback.onExternalPlayerStart, { fileId: this.#host.file.id });
	}

	#handleRateControlClick()
	{
		// the new value comes back through the broadcast, so this player applies it the same way as the others
		PlaybackRate.set(PlaybackRate.getNext(PlaybackRate.get()));
	}

	#updateRate(newRate: $Values<typeof AudioPlaybackRate>)
	{
		this.#host.currentRate = newRate;
		this.#host.videoElement.playbackRate = newRate;
	}

	#switchToAutoplayMode()
	{
		this.#host.playbackMode = PlaybackMode.autoplay;
		this.#host.videoElement.loop = true;
		this.#host.videoElement.muted = true;
		this.#host.playVideo();
	}

	#switchToManualMode()
	{
		this.#host.playbackMode = PlaybackMode.manual;
		this.#host.videoElement.currentTime = 0;
		this.#host.videoElement.loop = false;
		this.#host.videoElement.muted = false;
		this.#host.playVideo();
	}

	#handlePlayNextRequest = (event: BaseEvent<{messageId: string | number, fileId: string, scope: string}>) => {
		const { messageId, fileId, scope } = event.getData();
		if (fileId !== this.#host.file.id || messageId !== this.#host.message.id || scope !== PlaylistScope.chat)
		{
			return;
		}

		this.#host.scrollIntoView();
		this.#switchToManualMode();
	};

	#handleOtherVideoStarted = (event: BaseEvent<{fileId: string}>) => {
		const { fileId } = event.getData();
		if (fileId === this.#host.file.id)
		{
			return;
		}

		this.#switchToAutoplayMode();
	};

	#handleServiceStarted = () => {
		if (this.#host.playbackMode !== PlaybackMode.manual)
		{
			return;
		}

		this.#switchToAutoplayMode();
	};

	// A voice message has taken the audible channel, so this circle goes back to the muted preview -
	// the same retreat as when another circle starts. Without it both play at once, and the chat
	// playlist holds files of both kinds: the one that ends first sends playNext into the other,
	// interrupting a play() with a pause() on a live element.
	#handleOtherPlayerStarted = (event: BaseEvent<{initiator: string | number}>) => {
		if (event.getData().initiator === this.#host.file.id || this.#host.isAutoplay)
		{
			return;
		}

		this.#switchToAutoplayMode();
	};

	#handleRateChange = (event: BaseEvent<{rate: $Values<typeof AudioPlaybackRate>}>) => {
		this.#updateRate(event.getData().rate);
	};
}
