import { backgroundBlurService } from 'call.lib.background-blur';
import { Hardware } from './call_hardware';
import { removeUdpFromSdp, addOpusInbandFec } from './sdk/helpers/sdp';
import { clampAudioBitrate, AUDIO_MAX_BITRATE } from './sdk/helpers/rtp';
import { MediaStreamsKinds, MONITORING_EVENTS_NAME_LIST, LOG_LEVEL } from './sdk/const';
import { NetworkQualityEvaluator } from './network-quality-evaluator.js';

export class MediaServer
{
	constructor(config)
	{
		this.id = Number(config.id);
		this.isConnected = false;
		this.isPublishing = config.isPublishing;
		this.iceServers = config.iceServers;
		this.peerConnectionFailed = false;
		this.publisherPeerConnection = null;
		this.subscriberPeerConnection = null;
		this.peerConnectionAbortController = null;
		this.previousPeerConnections = [];
		this.isWaitingAnswer = false;
		this.answerTimeoutMs = config.answerTimeoutMs ?? 10000;
		this.answerTimer = null;
		// The answer-latch timeout only applies inside a P2P->MediaServer switch window; ordinary
		// renegotiation on a group call must not force a reconnect. CallApi flips this for the switch.
		this.duringMediaSwitch = config.duringMediaSwitch === true;
		// A server created mid-switch must inherit the already computed expected set, not start empty: an empty
		// set makes a connected subscriber look like a ready subscribe-only path and closes the window before
		// the real sources publish.
		this.expectedMediaSwitchSources = Array.isArray(config.expectedMediaSwitchSources)
			? config.expectedMediaSwitchSources
			: [];
		this.offersStack = 0;
		this.pendingOffer = null;
		this.pendingCandidates = {
			publisher: [],
			subscriber: [],
		};
		this.events = new Map();

		this.publicationParams = {
			videoCodec: 'vp8',
			audioCodec: 'opus',
		};
		this.trackActivity = {};
		this.trackToUpdateEncodings = null;

		this.sendersProcesses = {};
		this.savedSenderEncodings = {};
		this.senderKinds = new WeakMap();

		this.callStatsInterval = null;
		this.statsTimeout = 3000;

		this.audioLossResilienceEnabled = config.audioLossResilienceEnabled;

		if (config.autoBalanceEnabled)
		{
			this.nqe = new NetworkQualityEvaluator({
				...config,
			});
		}
		else
		{
			this.nqe = null;
		}
	}

	updateConfig(config)
	{
		if ('isPublishing' in config)
		{
			this.isPublishing = config.isPublishing;
		}

		if ('iceServers' in config)
		{
			this.iceServers = config.iceServers;
		}
	}

	connect()
	{
		if (this.isConnected)
		{
			return;
		}
		this.isConnected = true;
		this.#createPeerConnections();
	}

	disconnect()
	{
		this.#beforeDisconnect();
		this.#destroyPeerConnections();

		this.isConnected = false;
	}

	deactivate()
	{
		this.#clearAnswerTimer();
		this.isConnected = false;
		if (this.publisherPeerConnection)
		{
			this.previousPeerConnections.push(this.publisherPeerConnection);
			this.publisherPeerConnection = null;
		}

		if (this.subscriberPeerConnection)
		{
			this.previousPeerConnections.push(this.subscriberPeerConnection);
			this.subscriberPeerConnection = null;
		}
	}

	addOffer(data)
	{
		this.#offerHandler(data);
	}

	addAnswer(data)
	{
		this.#answerHandler(data);
	}

	addIceCandidate(data)
	{
		this.#iceCandidateHandler(data);
	}

	async addTrack(mediaStreamKind, mediaStreamTrack, streamQualityOptions = {}, hasKnownSid = true)
	{
		return new Promise(async (resolve, reject) => {
			try
			{
				if (!this.publisherPeerConnection)
				{
					this.#log(`Publishing a track with kind ${mediaStreamKind} before a peer connection was created, ignoring`, LOG_LEVEL.ERROR);
					throw new Error('RTCPeerConnection not established');
				}

				this.#log(`Start publishing a track with kind ${mediaStreamKind}`);

				for (const keys in streamQualityOptions)
				{
					this.publicationParams[keys] = streamQualityOptions[keys];
				}

				mediaStreamTrack.source = mediaStreamKind;

				const sender = this.#getSender(mediaStreamKind);

				if (sender)
				{
					const senderWasEmpty = !sender.track;
					if (mediaStreamKind === MediaStreamsKinds.Microphone && (!hasKnownSid || senderWasEmpty))
					{
						// Reuse the microphone transceiver and re-signal to obtain a fresh sid.
						// - !hasKnownSid: sender still has a live track but its sid was lost.
						// - senderWasEmpty: removeTrack() nulled the track and inactivated the transceiver, so a
						//   plain replaceTrack would not re-publish (server removed the publication, m-line
						//   inactive) and republishTrack would falsely report success while the mic is silent.
						//   Reactivate the transceiver and renegotiate so the server actually re-publishes it.
						if (senderWasEmpty)
						{
							const transceiver = this.publisherPeerConnection.getTransceivers?.().find((t) => t.sender === sender);
							if (transceiver)
							{
								transceiver.direction = 'sendonly';
							}
						}

						await sender.replaceTrack(mediaStreamTrack);
						this.#log(`Re-signaling microphone publication to restore a lost sid`);
						this.#triggerEvents('addTrack', [
							this.id,
							{ cid: mediaStreamTrack.id, source: mediaStreamKind },
							mediaStreamTrack.id,
							mediaStreamKind,
						]);

						// Renegotiate for both cases: the new cid must be mapped to an m-line via a fresh SDP,
						// otherwise the server keeps the old msid and trackCreated never arrives (publish times
						// out). Exactly one renegotiation happens here per re-signal.
						this.offersStack++;
						await this.#sendOffer();
						resolve(false);

						return;
					}

					await sender.replaceTrack(mediaStreamTrack);
					if (mediaStreamKind === MediaStreamsKinds.Camera && this.publicationParams.videoSimulcast)
					{
						await this.#updateVideoEncodings(sender, mediaStreamTrack);
					}
					this.#log(`Publishing a track with kind ${mediaStreamKind} via replace track succeeded`);
					resolve(true);

					return;
				}

				const addTrackSignal = {
					cid: mediaStreamTrack.id,
					source: mediaStreamKind,
				};
				const transceiverOptions = {
					direction: 'sendonly',
				};

				if (mediaStreamKind === MediaStreamsKinds.Camera)
				{
					// not the track's own settings: a track carrying the background effect is a
					// generator and reports no size, which sizes the layers off an undefined width
					const { width, height } = backgroundBlurService.getTrackFrameSize(mediaStreamTrack);
					addTrackSignal.type = 'VIDEO';
					addTrackSignal.width = width;
					addTrackSignal.height = height;

					if (this.publicationParams.videoSimulcast)
					{
						const encodings = this.#getEncodingsFromVideoWidth(width);
						transceiverOptions.sendEncodings = mediaStreamTrack.sendEncodings || encodings;
						addTrackSignal.layers = this.#getLayersFromEncodings(width, height, encodings);
					}

					const transceiver = this.publisherPeerConnection.addTransceiver(mediaStreamTrack, transceiverOptions);
					this.senderKinds.set(transceiver.sender, mediaStreamKind);

					if (this.publicationParams.videoSimulcast)
					{
						this.trackToUpdateEncodings = mediaStreamTrack;
					}
					else
					{
						this.setBitrate(this.publicationParams.videoBitrate, mediaStreamKind);
					}

					this.#setCodec(transceiver);
					this.#triggerEvents('addTrack', [this.id, addTrackSignal, mediaStreamTrack.id, mediaStreamKind]);
				}
				else if (
					mediaStreamKind === MediaStreamsKinds.Microphone
					|| mediaStreamKind === MediaStreamsKinds.ScreenAudio
				)
				{
					const transceiver = this.publisherPeerConnection.addTransceiver(mediaStreamTrack, transceiverOptions);
					this.senderKinds.set(transceiver.sender, mediaStreamKind);
					this.#triggerEvents('addTrack', [this.id, addTrackSignal, mediaStreamTrack.id, mediaStreamKind]);
				}
				else if (mediaStreamKind === MediaStreamsKinds.Screen)
				{
					const transceiver = this.publisherPeerConnection.addTransceiver(mediaStreamTrack, transceiverOptions);
					this.senderKinds.set(transceiver.sender, mediaStreamKind);
					const width = mediaStreamTrack.getSettings().width;
					const height = mediaStreamTrack.getSettings().height;

					addTrackSignal.type = 'VIDEO';
					addTrackSignal.width = width;
					addTrackSignal.height = height;

					this.#triggerEvents('addTrack', [this.id, addTrackSignal, mediaStreamTrack.id, mediaStreamKind]);
				}

				this.offersStack++;
				await this.#sendOffer();
				if (mediaStreamKind === MediaStreamsKinds.Microphone && this.audioLossResilienceEnabled)
				{
					await this.#setAudioSenderParams();
				}
				resolve(false);
			}
			catch (e)
			{
				reject(e);
			}
		});
	}

	async replaceTrack(mediaStreamKind, mediaStreamTrack)
	{
		const sender = this.#getSender(mediaStreamKind);
		if (sender)
		{
			this.#log(`Have sender for a track with kind ${mediaStreamKind}, start replacing track`);
			await sender.replaceTrack(mediaStreamTrack);
			if (mediaStreamKind === MediaStreamsKinds.Camera)
			{
				await this.#updateVideoEncodings(sender, mediaStreamTrack);
			}
		}
		else
		{
			// No sender yet (device switched before the first publish); the track stays in the local stream
			// and is published on the next enable, so only surface the gap instead of dropping it silently.
			this.#log(`No sender for a track with kind ${mediaStreamKind}, deferring replace to the next publication`, LOG_LEVEL.WARNING);
		}
	}

	async removeTrack(mediaStreamKind)
	{
		const sender = this.#getSender(mediaStreamKind);

		if (sender)
		{
			this.publisherPeerConnection.removeTrack(sender);

			this.offersStack++;
			await this.#sendOffer();
			this.#log(`Unpublishing a track with kind ${mediaStreamKind} succeeded`);
		}
		else
		{
			this.#log(`Unpublishing a track with kind ${mediaStreamKind} failed: has no sender for a track`, LOG_LEVEL.ERROR);
		}
	}

	async setBitrate(bitrate, mediaStreamKind)
	{
		this.#log('Setting bitrate started');
		const isSimulcast = mediaStreamKind === MediaStreamsKinds.Camera && this.publicationParams.videoSimulcast;
		const sender = this.#getSender(mediaStreamKind);

		// Keep the microphone soft ceiling durable: a video quality switch must not lift it.
		if (mediaStreamKind === MediaStreamsKinds.Microphone && this.audioLossResilienceEnabled)
		{
			bitrate = clampAudioBitrate(bitrate);
		}

		if (sender)
		{
			const params = sender.getParameters();
			if (!params || !params.encodings || params.encodings.length === 0)
			{
				this.#log('Setting bitrate failed: has no encodings in the sender parameters', LOG_LEVEL.WARNING);
			}
			else
			{
				const encodings = {};
				params.encodings.forEach((encoding) => {
					encodings[encoding.rid] = {};
					encodings[encoding.rid].maxBitrate = isSimulcast
						? (bitrate < this.publicationParams.videoBitrate[encoding.rid] ? bitrate : this.publicationParams.videoBitrate[encoding.rid])
						: bitrate;
				});

				try
				{
					await this.#updateSender(sender, encodings);
					this.#log('Setting bitrate succeeded');
				}
				catch (e)
				{
					this.#log(`Setting bitrate failed: ${e}`, LOG_LEVEL.WARNING);
				}
			}
		}
	}

	// Best-effort audio priority/ceiling on the microphone sender. Routed through the serialized
	// #updateSender pipeline so it can no longer race changeStreamQuality/setBitrate over the same
	// sender's getParameters()/setParameters() snapshots. The try/catch is a silent back-off: a
	// rejected or lost update never breaks or hangs microphone publication (this is awaited from
	// addTrack). clampAudioBitrate keeps a stricter existing ceiling rather than raising it.
	async #setAudioSenderParams()
	{
		const sender = this.#getSender(MediaStreamsKinds.Microphone);
		if (!sender)
		{
			return;
		}

		let params;
		try
		{
			params = sender.getParameters();
		}
		catch (e)
		{
			this.#log(`Setting audio sender params failed: ${e}`, LOG_LEVEL.WARNING);
			return;
		}

		if (!params || !params.encodings || params.encodings.length === 0)
		{
			this.#log('Setting audio sender params failed: has no encodings in the sender parameters', LOG_LEVEL.WARNING);
			return;
		}

		const encodings = {};
		params.encodings.forEach((encoding) => {
			encodings[encoding.rid] = {
				networkPriority: 'high',
				priority: 'high',
				maxBitrate: clampAudioBitrate(encoding.maxBitrate, AUDIO_MAX_BITRATE),
			};
		});

		try
		{
			await this.#updateSender(sender, encodings);
		}
		catch (e)
		{
			this.#log(`Setting audio sender params failed: ${e}`, LOG_LEVEL.WARNING);
		}
	}

	changeTrackActivity(mediaStreamKind: number, isActive: boolean): void
	{
		this.trackActivity[mediaStreamKind] = isActive;
		const sender: ?RTCRtpSender = this.#getSender(mediaStreamKind);

		if (!sender)
		{
			return;
		}

		const params: ?RTCRtpSendParameters = sender.getParameters();

		if (params && params?.encodings?.length > 0)
		{
			const encodings: any = {};
			const isVideoTrack = [MediaStreamsKinds.Camera, MediaStreamsKinds.Screen].includes(mediaStreamKind);
			params.encodings.forEach((encoding) => {
				if (isVideoTrack)
				{
					encodings[encoding.rid] = {};
					encodings[encoding.rid].active = isActive;
				}
				else
				{
					encodings.active = isActive;
				}
			});

			this.#updateSender(sender, encodings);
		}
	}

	async changeLayersAvailability(layers, track): Promise<void>
	{
		const sender: RTCRtpSender | null = this.#getSender(track.source);
		if (!sender || !track)
		{
			return;
		}

		const params = sender.getParameters();

		if (params && params?.encodings?.length > 0)
		{
			const encodings = {};
			params.encodings.forEach((encoding) => {
				encodings[encoding.rid] = {};
				encodings[encoding.rid].active = layers[encoding.rid];
			});

			this.#updateSender(sender, encodings);
		}
	}

	async updateVideoEncodings()
	{
		const sender = this.#getSender(MediaStreamsKinds.Camera);
		if (sender)
		{
			await this.#updateVideoEncodings(sender);
		}
	}

	on(eventType, handler)
	{
		this.events.set(eventType, handler);

		return this;
	}

	off(eventType)
	{
		if (this.events.has(eventType))
		{
			return this.events.delete(eventType);
		}

		return this;
	}

	#triggerEvents(eventType, args)
	{
		if (this.events.has(eventType))
		{
			const event = this.events.get(eventType);
			if (args)
			{
				event(...args);
			}
			else
			{
				event();
			}
		}
	}

	#log(message, level)
	{
		message += `; (media server #${this.id})`;
		this.#triggerEvents('log', [message, level]);
	}

	#sendSignal(signal)
	{
		this.#triggerEvents('signal', [signal, this.id]);
	}

	#createPeerConnections()
	{
		this.#destroyPeerConnections();

		this.peerConnectionAbortController = new AbortController();

		const config = {};
		if (this.iceServers)
		{
			config.iceServers = this.iceServers;
		}

		this.publisherPeerConnection = new RTCPeerConnection(config);
		this.publisherPeerConnection.addEventListener('icecandidate', (event) => this.#onIceCandidate(event), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.publisherPeerConnection.addEventListener('icecandidateerror', (event) => this.#onIceCandidateError(event), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.publisherPeerConnection.addEventListener('connectionstatechange', () => this.#onConnectionStateChange(), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.publisherPeerConnection.addEventListener('iceconnectionstatechange', () => this.#onIceconnectionstatechange(), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.publisherPeerConnection.addEventListener('icegatheringstatechange', (event) => this.#onIceGatheringStateChange(event), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.publisherPeerConnection.addEventListener('signalingstatechange', (event) => this.#onSignalingStateChange(event), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.publisherPeerConnection.addEventListener('negotiationneeded', () => this.#onNegotiationNeeded(), {
			signal: this.peerConnectionAbortController.signal,
		});

		this.subscriberPeerConnection = new RTCPeerConnection(config);
		this.subscriberPeerConnection.addEventListener('icecandidate', (event) => this.#onIceCandidate(event, 'SUBSCRIBER'), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('icecandidateerror', (event) => this.#onIceCandidateError(event, true), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('connectionstatechange', () => this.#onConnectionStateChange(true), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('iceconnectionstatechange', () => this.#onIceconnectionstatechange(true), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('icegatheringstatechange', (event) => this.#onIceGatheringStateChange(event, true), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('track', (event) => this.#triggerEvents('track', [event]), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('signalingstatechange', (event) => this.#onSignalingStateChange(event, true), {
			signal: this.peerConnectionAbortController.signal,
		});
		this.subscriberPeerConnection.addEventListener('negotiationneeded', () => this.#onNegotiationNeeded(true), {
			signal: this.peerConnectionAbortController.signal,
		});

		if (this.pendingOffer)
		{
			this.#offerHandler(this.pendingOffer);
			this.pendingOffer = null;
		}

		this.#addPeerConnectionStatsProcessing();
	}

	#destroyPeerConnections()
	{
		if (this.peerConnectionAbortController)
		{
			this.peerConnectionAbortController.abort();
			this.peerConnectionAbortController = null;
		}

		if (this.publisherPeerConnection)
		{
			this.publisherPeerConnection.close();
			this.publisherPeerConnection = null;
		}

		if (this.subscriberPeerConnection)
		{
			this.subscriberPeerConnection.close();
			this.subscriberPeerConnection = null;
		}

		this.previousPeerConnections.forEach((peerConnection) => {
			peerConnection.close();
			peerConnection = null;
		});
		this.previousPeerConnections = [];

		this.peerConnectionFailed = false;
	}

	#addPeerConnectionStatsProcessing()
	{
		this.callStatsInterval = setInterval(async () => {
			try
			{
				const statsAll = {};
				const statsPromises = [];
				if (this.isPublishing)
				{
					statsPromises.push(this.publisherPeerConnection.getStats(null)
						.then((stats) => {
							statsAll.publisher = stats;
						}));
				}
				statsPromises.push(this.subscriberPeerConnection.getStats(null)
					.then((stats) => {
						statsAll.subscriber = stats;
					}));
				await Promise.allSettled(statsPromises);
				this.#triggerEvents('stats', [statsAll, this.id]);
			}
			catch
			{
				this.nqe?.resetPendingWindow();

				// if we're here it's almost okay
				// we tried to get stats during reconnection
			}
		}, this.statsTimeout);
	}

	#getSender(kind)
	{
		const senders = this.publisherPeerConnection?.getSenders?.();

		if (senders?.length > 0)
		{
			for (const sender of senders)
			{
				if (sender.track?.source === kind)
				{
					return sender;
				}
			}

			// Reuse a sender whose track was nulled by removeTrack, avoiding a duplicate transceiver.
			// Microphone only: for screen (video/audio) a re-share must go through addTrack so the server
			// re-publishes it, otherwise replaceTrack on the stale sender leaves it invisible to others.
			for (const sender of senders)
			{
				if (
					kind === MediaStreamsKinds.Microphone
					&& !sender.track
					&& this.senderKinds.get(sender) === kind
				)
				{
					return sender;
				}
			}
		}

		return null;
	}

	#saveEncodings(rackId, encodings)
	{
		if (this.savedSenderEncodings[rackId])
		{
			this.savedSenderEncodings[rackId] = {
				...this.savedSenderEncodings[rackId],
				...encodings,
			};
		}
		else
		{
			this.savedSenderEncodings[rackId] = encodings;
		}
	}

	#updateSender(sender, encodings)
	{
		if (this.sendersProcesses[sender.track.id])
		{
			this.#saveEncodings(sender.track.id, encodings);

			return this.sendersProcesses[sender.track.id];
		}

		const params = sender.getParameters();

		this.sendersProcesses[sender.track.id] = new Promise(async (resolve, reject) => {
			if (params && params?.encodings?.length > 0)
			{
				params.encodings.forEach((encoding) => {
					const encodingByRid = encodings[encoding.rid];
					if (encodingByRid)
					{
						for (const key in encodingByRid)
						{
							encoding[key] = encodingByRid[key];
						}
					}
				});

				try
				{
					await sender.setParameters(params);
				}
				catch (e)
				{
					this.#log(`Updating sender params for track ${sender.track.id} to ${encodings} failed: ${e}`, LOG_LEVEL.ERROR);
					if (!this.savedSenderEncodings[sender.track.id])
					{
						reject();
					}
				}

				delete this.sendersProcesses[sender.track.id];

				if (this.savedSenderEncodings[sender.track.id])
				{
					const encodings = this.savedSenderEncodings[sender.track.id];
					delete this.savedSenderEncodings[sender.track.id];

					// Adopt the recursive update: the outer promise settles with its result (resolve or reject)
					// instead of hanging. Returning the promise from a new Promise executor never settles it.
					resolve(this.#updateSender(sender, encodings));
					return;
				}
			}

			resolve();
		});

		return this.sendersProcesses[sender.track.id];
	}

	#getMaxEncodingsByVideoWidth(width)
	{
		// https://source.chromium.org/chromium/chromium/src/+/main:third_party/webrtc/video/config/simulcast.cc;l=76;

		if (width >= 960)
		{
			return 3;
		}

		if (width >= 480)
		{
			return 2;
		}

		return 1;
	}

	#getEncodingsFromVideoWidth(width: number): any[]
	{
		const maxEncodings: number = this.#getMaxEncodingsByVideoWidth(width);
		const rids: string[] = ['q', 'h', 'f'];
		const encodings: any[] = [];

		const aspectRation: number = 16 / 9;
		const maxWidthLimited: number = Math.ceil(Hardware.maxLocalStreamQualityHeight * aspectRation);
		const maxEncodingsLimited: number = maxWidthLimited < width
			? this.#getMaxEncodingsByVideoWidth(maxWidthLimited)
			: maxEncodings;

		for (let i = 0; i < 3; i++)
		{
			const rid: string = rids[i];
			encodings.push({
				rid,
				active: i < maxEncodingsLimited && this.trackActivity[MediaStreamsKinds.Camera],
				maxBitrate: this.publicationParams.videoBitrate[rid],
				scaleResolutionDownBy: 2 ** Math.max(0, (maxEncodings - 1 - i)),
			});
		}

		return encodings;
	}

	#getLayersFromEncodings(width, height, encodings)
	{
		return encodings.map((encoding, index) => {
			return {
				quality: index,
				width: width / encoding.scaleResolutionDownBy,
				height: height / encoding.scaleResolutionDownBy,
				bitrate: this.publicationParams.videoBitrate[encoding.rid],
			};
		});
	}

	#setCodec(transceiver)
	{
		const capabilities = RTCRtpReceiver.getCapabilities?.('video');
		const canSetCodecs = 'setCodecPreferences' in transceiver;

		if (!capabilities || !canSetCodecs)
		{
			return;
		}

		const matched = [];
		const partialMatched = [];
		const unmatched = [];
		capabilities.codecs.forEach((codec) => {
			const mimeType = codec.mimeType.toLowerCase();
			if (mimeType === `audio/${this.publicationParams.audioCodec}`)
			{
				matched.push(codec);

				return;
			}
			const matchesVideoCodec = mimeType === `video/${this.publicationParams.videoCodec}`;
			if (!matchesVideoCodec)
			{
				unmatched.push(codec);

				return;
			}

			// for h264 codecs that have sdpFmtpLine available, use only if the
			// profile-level-id is 42e01f for cross-browser compatibility
			if (this.publicationParams.videoCodec === 'h264')
			{
				if (codec.sdpFmtpLine && codec.sdpFmtpLine.includes('profile-level-id=42e01f'))
				{
					matched.push(codec);
				}
				else
				{
					partialMatched.push(codec);
				}

				return;
			}

			matched.push(codec);
		});

		transceiver.setCodecPreferences([...matched, ...partialMatched, ...unmatched]);
	}

	#filterCodecs(sdp: string): string
	{
		const lines = sdp.split('\r\n');
		const filteredLines = [];
		let currentCodec = null;

		const codecsToKeep = new Set([this.publicationParams.videoCodec, this.publicationParams.audioCodec]);

		let videoCodecId = null;
		let audioCodecId = null;
		let currenMediaType = null;
		const mLines = {
			video: [],
			audio: [],
		};

		for (const line of lines)
		{
			if (line.startsWith('m=video'))
			{
				currenMediaType = 'video';
				mLines.video.push(filteredLines.length);
			}
			else if (line.startsWith('m=audio'))
			{
				currenMediaType = 'audio';
				mLines.audio.push(filteredLines.length);
			}

			if (line.startsWith('a=rtpmap:'))
			{
				const codecDetails = line.split(' ');
				const codecId = codecDetails[0].split(':')[1];
				const codecName = codecDetails[1].split('/')[0];

				if (codecsToKeep.has(codecName.toLowerCase()))
				{
					if (currenMediaType === 'video')
					{
						videoCodecId = codecId;
					}
					else if (currenMediaType === 'audio')
					{
						audioCodecId = codecId;
					}

					currentCodec = codecId;
					filteredLines.push(line);
				}
			}
			else if (line.startsWith('a=rtcp-fb:') || line.startsWith('a=fmtp:'))
			{
				if (currentCodec && (line.startsWith(`a=rtcp-fb:${currentCodec}`) || line.startsWith(`a=fmtp:${currentCodec}`)))
				{
					filteredLines.push(line);
				}
			}
			else
			{
				filteredLines.push(line);
			}
		}

		for (const index of mLines.video)
		{
			filteredLines[index] = this.#updateMLine(filteredLines[index], [videoCodecId]);
		}

		for (const index of mLines.audio)
		{
			filteredLines[index] = this.#updateMLine(filteredLines[index], [audioCodecId]);
		}

		const result = filteredLines.join('\r\n');

		return this.audioLossResilienceEnabled ? addOpusInbandFec(result) : result;
	}

	#updateMLine(line: string, codecIds: number[]): string
	{
		const lineDetails = line.split(' ');

		return `${lineDetails[0]} ${lineDetails[1]} ${lineDetails[2]} ${codecIds.join(' ')}`;
	}

	async #updateVideoEncodings(sender, track)
	{
		const params = sender.getParameters();
		const width = backgroundBlurService.getTrackFrameSize(track).width || Hardware.maxLocalStreamQualityHeight;
		const encodingsFromVideoWidth = this.#getEncodingsFromVideoWidth(width);

		if (params && params?.encodings?.length > 0)
		{
			const encodings = {};
			params.encodings.forEach((encoding) => {
				const encodingByRid = encodingsFromVideoWidth.find((el) => el.rid === encoding.rid);
				if (encodingByRid)
				{
					encodings[encoding.rid] = {};
					encodings[encoding.rid].active = encodingByRid.active;
					encodings[encoding.rid].maxBitrate = encodingByRid.maxBitrate;
					encodings[encoding.rid].scaleResolutionDownBy = encodingByRid.scaleResolutionDownBy;
				}
			});

			await this.#updateSender(sender, encodings);
		}
	}

	#onIceCandidate(event, target)
	{
		if (!event.candidate)
		{
			return;
		}

		if (BX.message('call_use_tcp_sdp') === 'Y' && event.candidate.protocol !== 'tcp')
		{
			return;
		}

		const trickle = {
			candidateInit: JSON.stringify({
				candidate: event.candidate.candidate,
				sdpMid: event.candidate?.sdpMid,
				sdpMLineIndex: event.candidate?.sdpMLineIndex,
				usernameFragment: event.candidate?.usernameFragment,
			}),
		};

		if (target)
		{
			trickle.target = target;
		}

		this.#sendSignal({ trickle });

		const pcType = target
			? 'PUBLISHER'
			: 'SENDER';

		this.#log(`pcType: ${pcType} Send local ICE candidate`);
	}

	#onIceCandidateError(event: Event, subscriber?: boolean): void
	{
		const pcType = subscriber
			? 'SUBSCRIBER'
			: 'PUBLISHER';

		this.#log(`pcType: ${pcType}; onIceCandidateError: ${JSON.stringify(event)}`);
	}

	#onConnectionStateChange(subscriber)
	{
		const state = subscriber
			? this.subscriberPeerConnection?.connectionState
			: this.publisherPeerConnection?.connectionState;

		if (state === 'failed')
		{
			const logMessage = `State of ${subscriber ? 'subscriber' : 'publisher'} peer connection for media server #${this.id} changed to ${state}, reconnecting`;
			this.#log(logMessage, LOG_LEVEL.WARNING);
			this.#escalateRecovery('ON_CONNECTION_STATE_CHANGED', logMessage);
		}
		else if (state === 'connected')
		{
			if (this.trackToUpdateEncodings && !subscriber)
			{
				const track = this.trackToUpdateEncodings;
				this.trackToUpdateEncodings = null;
				const sender = this.#getSender(track.source);

				if (sender)
				{
					this.#updateVideoEncodings(sender, track);
				}
			}
			this.#triggerEvents('up', [this.id, subscriber]);
			this.#maybeCloseMediaSwitchWindow();
		}
	}

	#onIceconnectionstatechange(subscriber?: boolean): void
	{
		const state = subscriber
			? this.subscriberPeerConnection?.iceConnectionState
			: this.publisherPeerConnection?.iceConnectionState;

		const logMessage = `State of ${subscriber ? 'subscriber' : 'publisher'} ICE connection changed to ${state}`;

		if (state === 'failed' || state === 'disconnected')
		{
			this.#log(logMessage, LOG_LEVEL.WARNING);
		}
		else
		{
			this.#log(logMessage);
		}
	}

	#onIceGatheringStateChange(event: Event, subscriber?: boolean): void
	{
		const pcType = subscriber
			? 'SUBSCRIBER'
			: 'PUBLISHER';

		const connection = event.target;
		this.#log(`pcType: ${pcType}; ICE gathering state changed to : ${connection.iceGatheringState}`);
	}

	#onSignalingStateChange(event: Event, subscriber?: boolean): void
	{
		const pcType = subscriber
			? 'SUBSCRIBER'
			: 'PUBLISHER';

		const state = subscriber
			? this.subscriberPeerConnection?.signalingState
			: this.publisherPeerConnection?.signalingState;

		this.#log(`pcType: ${pcType}; PC signalingState:  ${state}`);
	}

	#onNegotiationNeeded(subscriber?: boolean): void
	{
		const pcType = subscriber
			? 'SUBSCRIBER'
			: 'PUBLISHER';

		this.#log(`pcType: ${pcType}; onNegotiationNeeded`);
	}

	async #offerHandler(data)
	{
		if (!this.subscriberPeerConnection || !this.isConnected)
		{
			this.#log('pcType: SUBSCRIBER; Handling a remote offer deferred, media server is not ready');
			this.pendingOffer = data;

			return;
		}

		const pendingCandidates = this.pendingCandidates.subscriber.length;
		let proceededCandidates = 0;

		try
		{
			this.#log('pcType: SUBSCRIBER; Handling a remote offer');
			await this.subscriberPeerConnection.setRemoteDescription(data.offer);
			this.pendingCandidates.subscriber.forEach((candidate) => {
				this.subscriberPeerConnection.addIceCandidate(candidate);
				proceededCandidates++;
			});
			if (pendingCandidates)
			{
				this.#log(`pcType: SUBSCRIBER; Added ${proceededCandidates} of ${pendingCandidates} deferred ICE candidate for a subscriber`);
			}
			this.pendingCandidates.subscriber = [];
			let answer = await this.subscriberPeerConnection.createAnswer();
			let sdp = this.#filterCodecs(answer.sdp);

			if (BX.message('call_use_tcp_sdp') === 'Y')
			{
				sdp = removeUdpFromSdp(sdp);
			}

			answer = {
				sdp,
				type: answer.type,
			};

			await this.subscriberPeerConnection.setLocalDescription(answer);
			this.#sendSignal({ answer });
			this.#log('pcType: SUBSCRIBER; Handling a remote offer succeeded');
		}
		catch (e)
		{
			const logMessage = `pcType: SUBSCRIBER; Handling a remote offer failed: ${e}`;
			this.#log(logMessage, LOG_LEVEL.ERROR);
			if (pendingCandidates)
			{
				this.#log(`Added ${proceededCandidates} of ${pendingCandidates} deferred ICE candidate for a subscriber`);
			}
			clearInterval(this.callStatsInterval);

			const additionalData = {
				reconnectionReason: 'HANDLING_OFFER',
				reconnectionReasonInfo: logMessage,
			};

			this.#triggerEvents('down', [this.id, additionalData]);
			const issue = {
				name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_ISSUES_HANDLING_OFFER,
			};
			this.#triggerEvents('peerConnectionIssue', [this.id, issue]);
		}
	}

	async #answerHandler(data)
	{
		this.#clearAnswerTimer();
		this.#log('pcType: PUBLISHER; Start handling a remote answer');
		let hasError = false;
		const pendingCandidates = this.pendingCandidates.publisher.length;
		let proceededCandidates = 0;

		try
		{
			if (BX.message('call_use_tcp_sdp') === 'Y')
			{
				data.answer.sdp = removeUdpFromSdp(data.answer.sdp);
			}
			await this.publisherPeerConnection.setRemoteDescription(data.answer);
			this.pendingCandidates.publisher.forEach((candidate) => {
				this.publisherPeerConnection.addIceCandidate(candidate);
				proceededCandidates++;
			});
			if (pendingCandidates)
			{
				this.#log(`pcType: PUBLISHER; Added ${proceededCandidates} of ${pendingCandidates} deferred ICE candidate for a publisher`);
			}
			this.pendingCandidates.publisher = [];
		}
		catch (e)
		{
			const logMessage = `pcType: PUBLISHER; Handling a remote answer failed: ${e}`;
			this.#log(logMessage, LOG_LEVEL.ERROR);
			if (pendingCandidates)
			{
				this.#log(`pcType: PUBLISHER; Added ${proceededCandidates} of ${pendingCandidates} deferred ICE candidate for a publisher`);
			}
			hasError = true;
			clearInterval(this.callStatsInterval);

			const additionalData = {
				reconnectionReason: 'HANDLING_ANSWER',
				reconnectionReasonInfo: logMessage,
			};

			this.#triggerEvents('down', [this.id, additionalData]);
			const issue = {
				name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_ISSUES_HANDLING_ANSWER,
			};
			this.#triggerEvents('peerConnectionIssue', [this.id, issue]);
		}
		finally
		{
			if (!hasError)
			{
				this.#log('pcType: PUBLISHER; Handling a remote answer succeeded');
				this.isWaitingAnswer = false;
				await this.#sendOffer();
				this.#maybeCloseMediaSwitchWindow();
			}
		}
	}

	#iceCandidateHandler(data)
	{
		const target = data.trickle.target ? 'subscriber' : 'publisher';
		const pcType = data.trickle.target ? 'SUBSCRIBER' : 'PUBLISHER';

		try
		{
			const candidate = JSON.parse(data.trickle.candidateInit);

			if (BX.message('call_use_tcp_sdp') === 'Y' && !candidate.candidate.includes('tcp'))
			{
				return;
			}

			const peerConnection = data.trickle.target ? this.subscriberPeerConnection : this.publisherPeerConnection;

			if (peerConnection?.remoteDescription && this.isConnected)
			{
				peerConnection.addIceCandidate(candidate);

				return;
			}

			this.pendingCandidates[target].push(candidate);
			this.#log(`pcType: ${pcType}; Adding an ICE candidate for a ${target} deferred: has no remote description`);
		}
		catch (e)
		{
			this.#log(`pcType: ${pcType}; Adding an ICE candidate for a ${target} failed: ${e}`, LOG_LEVEL.ERROR);
			const issue = {
				name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_ISSUES_ADDING_ICE_CANDIDATE,
				value: 3,
			};
			this.#triggerEvents('peerConnectionIssue', [this.id, issue]);
		}
	}

	async #sendOffer()
	{
		if (this.offersStack > 0 && !this.isWaitingAnswer)
		{
			this.#log('Start sending an offer');
			this.isWaitingAnswer = true;
			this.offersStack--;

			const peerConnection = this.publisherPeerConnection;

			try
			{
				let offer = await peerConnection.createOffer();
				let sdp = this.#filterCodecs(offer.sdp);

				if (BX.message('call_use_tcp_sdp') === 'Y')
				{
					sdp = removeUdpFromSdp(sdp);
				}

				offer = {
					sdp,
					type: offer.type,
				};

				// Recovery may have replaced or torn down the connection while createOffer() was pending.
				// Drop this stale negotiation instead of applying it to the current connection.
				if (this.peerConnectionFailed || this.publisherPeerConnection !== peerConnection)
				{
					this.#log('Dropping a stale offer: the connection was recovered while it was prepared');

					return;
				}

				await peerConnection.setLocalDescription(offer);
				this.#sendSignal({ offer });
				this.#log('Sending an offer succeeded');

				// Arm the answer-wait timeout only after the offer is actually on the wire: a slow local
				// createOffer/setLocalDescription must not consume the answer budget and trip a reconnect
				// before the server could even reply.
				if (this.duringMediaSwitch)
				{
					this.#startAnswerTimer();
				}
			}
			catch (e)
			{
				const logMessage = `Sending an offer failed: ${e}`;
				this.#log(logMessage, LOG_LEVEL.ERROR);
				this.isWaitingAnswer = false;
				this.#clearAnswerTimer();

				// Only a 1-1 media switch escalates a local offer failure to reconnect. Outside the switch
				// (e.g. a large group room, where MediaServer recovery is server-driven via
				// reconnectMediaServer) keep master's behaviour and resume the queued renegotiation:
				// marking the connection failed here would drop later offers and stall ordinary
				// (re)publication until an unrelated reconnect.
				if (this.duringMediaSwitch)
				{
					this.#escalateRecovery('SENDING_OFFER', logMessage);
				}
				else
				{
					await this.#sendOffer();
				}

				return;
			}
		}
	}

	#startAnswerTimer()
	{
		this.#clearAnswerTimer();
		this.answerTimer = setTimeout(() => this.#onAnswerTimeout(), this.answerTimeoutMs);
	}

	#clearAnswerTimer()
	{
		if (this.answerTimer)
		{
			clearTimeout(this.answerTimer);
			this.answerTimer = null;
		}
	}

	clearPendingAnswerTimer()
	{
		this.#clearAnswerTimer();
	}

	closeMediaSwitchWindowIfConnected()
	{
		// A subscribe-only path can already be connected when the switch window opens, with no further
		// offer or connectionstatechange to trigger the window close; do it here so a later ordinary
		// publication is not caught by the switch answer-timeout.
		this.#maybeCloseMediaSwitchWindow();
	}

	#isMediaPathConnected()
	{
		// Complete only when the subscriber path is up AND every source the switch expected to publish is
		// actually published with the publisher path up. Gating on the full expected set keeps the window
		// open while a slower source (camera/screen still capturing) has not published yet, so its later
		// offer stays inside the answer-timeout. With no expected sources the path is subscribe-only.
		const subscriberUp = this.subscriberPeerConnection?.connectionState === 'connected';
		if (!subscriberUp)
		{
			return false;
		}

		const expectedSources = this.expectedMediaSwitchSources;
		if (!expectedSources || expectedSources.length === 0)
		{
			return true;
		}

		const publisherUp = this.publisherPeerConnection?.connectionState === 'connected';
		if (!publisherUp)
		{
			return false;
		}

		const publishedSources = new Set(
			(this.publisherPeerConnection?.getSenders?.() || [])
				.map((sender) => sender.track?.source)
				.filter((source) => source !== undefined && source !== null),
		);

		return expectedSources.every((source) => publishedSources.has(source));
	}

	#maybeCloseMediaSwitchWindow()
	{
		// The switch window (and its per-offer answer timeout) must cover the whole initial renegotiation
		// series, but no longer: once the media path is connected and the offer queue has drained, close
		// it so ordinary later renegotiation (camera/screen toggles on an established SFU call) is not
		// subjected to the switch answer-timeout and a false reconnect.
		if (!this.duringMediaSwitch || this.offersStack > 0 || this.isWaitingAnswer)
		{
			return;
		}

		if (!this.#isMediaPathConnected())
		{
			return;
		}

		this.duringMediaSwitch = false;
		this.expectedMediaSwitchSources = [];
		this.#clearAnswerTimer();
		// Let the owning CallApi mirror the closed window on its aggregate switch state.
		this.#triggerEvents('mediaSwitchWindowClosed', [this.id]);
	}

	#onAnswerTimeout()
	{
		this.#clearAnswerTimer();
		this.isWaitingAnswer = false;

		const logMessage = `Answer timeout on media switch after ${this.answerTimeoutMs}ms, reconnecting`;
		this.#log(logMessage, LOG_LEVEL.WARNING);

		this.#escalateRecovery('ANSWER_TIMEOUT', logMessage);
	}

	#escalateRecovery(reason, logMessage)
	{
		if (this.peerConnectionFailed)
		{
			return;
		}

		const additionalData = {
			reconnectionReason: reason,
			reconnectionReasonInfo: logMessage,
		};
		this.#triggerEvents('down', [this.id, additionalData]);

		const issue = {
			name: MONITORING_EVENTS_NAME_LIST.PEER_CONNECTION_REFUSED,
			withCounter: true,
		};
		this.#triggerEvents('peerConnectionIssue', [this.id, issue]);
		this.peerConnectionFailed = true;
		clearInterval(this.callStatsInterval);
	}

	#beforeDisconnect()
	{
		clearInterval(this.callStatsInterval);
		this.#clearAnswerTimer();
		this.isConnected = false;
		this.peerConnectionFailed = false;
		this.isWaitingAnswer = false;
		this.offersStack = 0;
		this.pendingOffer = null;
		this.pendingCandidates = {
			publisher: [],
			subscriber: [],
		};
		this.trackToUpdateEncodings = null;
	}
}
