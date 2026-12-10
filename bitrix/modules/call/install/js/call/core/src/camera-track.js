import { backgroundBlurService } from 'call.lib.background-blur';

import { CallStreamManager } from './media-stream-manager';
import { MediaStreamsKinds } from './sdk/const';

/**
 * What the call publishes from its camera right now, for whoever has to look at that track instead
 * of opening a camera of their own - the preview in the background gallery, above all.
 *
 * A layer of its own rather than a few getters on the hardware layer: the answers come from the
 * capture layer, and the capture layer is built on the hardware one. Asking it back from there
 * closes a circle, and in a circle one of the two modules is still empty when the other is being
 * evaluated. Here both are below this file, and nothing points back up.
 */
class CameraTrackInfo
{
	// raised by the call around a republish it starts for the effect; see isCapturePending
	#republishPending = false;

	// The camera track the call publishes right now, effect or no effect. A preview borrows it
	// instead of opening the camera a second time: two captures of one device mean two ISP
	// pipelines running side by side while the user is judging how the first one looks.
	get published(): ?MediaStreamTrack
	{
		const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);

		return track?.readyState === 'live' ? track : null;
	}

	// The processed camera track the capture publishes right now, if there is one. The background
	// dialog shows it in its preview instead of opening a second capture of the same camera: a mode
	// switch reaches such a track without replacing it, so the preview never goes stale.
	get processed(): ?MediaStreamTrack
	{
		const track = CallStreamManager.getLocalStream(MediaStreamsKinds.Camera);

		return backgroundBlurService.isProcessedTrack(track) ? track : null;
	}

	/**
	 * Whether the camera is on its way: a capture in flight, or a republish the call has begun
	 * and not finished. This is what separates "the effect has not arrived yet" from "it is not
	 * coming": a preview waiting for the call's processed track has to wait through the whole
	 * pipeline start - a cold worker, wasm and model warm-up is up to half a minute - and must
	 * not start composing an effect of its own next to the one being built.
	 *
	 * The republish flag is needed because the capture layer is emptied before the capture is
	 * asked for, and in between there is nothing for a request to be found in.
	 */
	get isCapturePending(): boolean
	{
		return this.#republishPending
			|| CallStreamManager.getPendingRequest(MediaStreamsKinds.Camera) !== null;
	}

	// Raised by the call for the whole of a republish it starts for the effect, and lowered when
	// that republish settles - whether it published anything or not.
	setRepublishPending(pending: boolean): void
	{
		this.#republishPending = pending === true;
	}
}

export const CameraTrack = new CameraTrackInfo();
