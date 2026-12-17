/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_vue3, ui_vue3_components_audioplayer, main_core_events) {
	'use strict';

	class PositionPlayback {
		#request = null;
		#options;
		constructor(options = {}) {
			this.#options = options;
		}
		playFrom(source, seconds) {
			this.cancel();
			if (!source || !Number.isSafeInteger(seconds) || seconds < 0) {
				this.#options.onFinish?.(false);
				return Promise.resolve(false);
			}
			return new Promise(resolve => {
				const request = {
					source,
					seconds,
					phase: 'metadata',
					resolve,
					cleanup: []
				};
				this.#request = request;
				this.#listen(request, 'error', () => this.#finish(request, false));
				this.#listen(request, 'abort', () => this.#finish(request, false));
				for (const name of ['loadedmetadata', 'durationchange', 'canplay']) {
					this.#listen(request, name, () => this.#seek(request));
				}
				this.#listen(request, 'seeked', () => {
					if (request.phase === 'seek' && !source.seeking) {
						void this.#play(request);
					}
				});
				this.#seek(request);
			});
		}
		cancel() {
			if (this.#request) {
				this.#finish(this.#request, false);
			}
		}
		#listen(request, name, handler) {
			main_core.bind(request.source, name, handler);
			request.cleanup.push(() => main_core.unbind(request.source, name, handler));
		}
		#seek(request) {
			const {
				source,
				seconds,
				phase
			} = request;
			if (this.#request !== request || phase !== 'metadata' || source.readyState < 1 || Number.isNaN(source.duration)) {
				return;
			}
			if (Number.isFinite(source.duration) && seconds > source.duration) {
				this.#finish(request, false);
				return;
			}
			try {
				request.phase = 'seek';
				source.currentTime = seconds;
				this.#options.onPosition?.(source);
				if (!source.seeking) {
					void this.#play(request);
				}
			} catch {
				this.#finish(request, false);
			}
		}
		async #play(request) {
			const {
				source,
				seconds,
				phase
			} = request;
			if (this.#request !== request || phase !== 'seek') {
				return;
			}
			if (Math.abs(source.currentTime - seconds) > 0.01) {
				this.#finish(request, false);
				return;
			}
			request.phase = 'play';
			try {
				await source.play();
				this.#finish(request, true);
			} catch {
				this.#finish(request, false);
			}
		}
		#finish(request, played) {
			if (this.#request !== request) {
				return;
			}
			this.#request = null;
			request.cleanup.forEach(cleanup => cleanup());
			if (!played) {
				request.source.pause();
			}
			this.#options.onFinish?.(played);
			request.resolve(played);
		}
	}

	const defaultPlaybackRateValues = [0.5, 0.7, 1, 1.2, 1.5, 1.7, 2];
	function isPropProvided(instance, propName) {
		const vnodeProps = instance.vnode.props ?? {};
		const kebabCasePropName = main_core.Text.toKebabCase(propName);
		return Object.prototype.hasOwnProperty.call(vnodeProps, propName) || Object.prototype.hasOwnProperty.call(vnodeProps, kebabCasePropName);
	}

	// @vue/component
	const AudioPlayerProps = {
		props: {
			playbackRateValues: {
				type: Array,
				default: () => defaultPlaybackRateValues
			},
			isShowPlaybackRateMenu: {
				type: Boolean,
				default: true
			},
			mini: {
				type: Boolean,
				default: false
			},
			transcriptionState: {
				type: [String, null],
				default: null
			}
		},
		setup(props) {
			const instance = ui_vue3.getCurrentInstance();
			const currentTranscriptionState = ui_vue3.ref(null);
			const isFullPlayer = ui_vue3.computed(() => !props.mini);
			const option = (propName, fallback) => {
				return ui_vue3.computed(() => {
					const propValue = props[propName];
					return isPropProvided(instance, propName) ? propValue : fallback();
				});
			};
			const showAdditionalAction = option('showAdditionalAction', () => isFullPlayer.value && currentTranscriptionState.value !== null);
			ui_vue3.watch(() => props.transcriptionState, value => {
				currentTranscriptionState.value = value;
			}, {
				immediate: true
			});
			return {
				currentTranscriptionState,
				isRoutingAudioEvent: ui_vue3.ref(false),
				showSeekBar: option('showSeekBar', () => isFullPlayer.value),
				showPlaybackRate: option('showPlaybackRate', () => isFullPlayer.value),
				showRecordName: option('showRecordName', () => isFullPlayer.value),
				showAdditionalAction,
				showTranscriptionButton: option('showTranscriptionButton', () => showAdditionalAction.value),
				showCurrentTimeBeforeStart: option('showCurrentTimeBeforeStart', () => isFullPlayer.value)
			};
		},
		computed: {
			effectiveTranscriptionState() {
				return this.currentTranscriptionState;
			}
		},
		watch: {
			src: {
				flush: 'sync',
				handler() {
					this.pause();
					this.loaded = false;
					this.timeCurrent = 0;
					this.timeTotal = 0;
					this.setProgress(0);
				}
			},
			id: {
				flush: 'sync',
				handler(value) {
					this.pause();
					this.parentWatchId(value);
				}
			}
		},
		created() {
			this.parentCreated();
			this.positionPlayback = new PositionPlayback({
				onPosition: source => {
					this.timeCurrent = source.currentTime;
					this.timeTotal = source.duration;
					const progress = Number.isFinite(source.duration) && source.duration > 0 ? 100 * source.currentTime / source.duration : 0;
					this.setProgress(progress);
				},
				onFinish: played => {
					this.loading = false;
					if (!played && this.source()?.paused && this.state !== this.State.stop) {
						this.state = this.State.pause;
					}
				}
			});
		},
		beforeUnmount() {
			this.pause();
			this.parentBeforeUnmount();
		},
		methods: {
			playFrom(seconds) {
				this.playAfterLoad = false;
				this.positionPlayback.cancel();
				this.loadFile(false);
				this.loading = true;
				return this.positionPlayback.playFrom(this.source(), seconds);
			},
			pause() {
				this.playAfterLoad = false;
				this.positionPlayback?.cancel();
				this.source()?.pause();
			},
			stop() {
				this.state = this.State.stop;
				this.pause();
			},
			isTranscriptionButtonActive() {
				return this.showBuiltinTranscription() && Boolean(this.$refs.transcriptionButton) && [ui_vue3_components_audioplayer.TranscriptionState.empty, ui_vue3_components_audioplayer.TranscriptionState.success].includes(this.currentTranscriptionState);
			},
			emitTranscript() {
				if (!this.isTranscriptionButtonActive()) {
					return;
				}
				const data = this.getTranscriptionEventData();
				this.parentEmitTranscript();
				this.emitTranscriptionEvent(data);
			},
			onTranscriptionButtonClick() {
				if (!this.isTranscriptionButtonActive()) {
					return;
				}
				this.emitTranscriptionEvent(this.getTranscriptionEventData());
			},
			getTranscriptionEventData() {
				return {
					initiator: this.id,
					action: this.currentTranscriptionState === ui_vue3_components_audioplayer.TranscriptionState.empty ? 'transcribe' : 'open'
				};
			},
			emitTranscriptionEvent(data) {
				this.$Bitrix.eventEmitter.emit('crm:audioplayer:transcript', data);
				main_core_events.EventEmitter.emit('crm:audioplayer:transcript', data);
			},
			audioEventRouter(eventName, event) {
				if (this.isRoutingAudioEvent) {
					this.parentAudioEventRouter(eventName, event);
					return;
				}
				this.isRoutingAudioEvent = true;
				try {
					this.audioEventRouterWrapper(eventName, event);
				} finally {
					this.isRoutingAudioEvent = false;
				}
			},
			audioEventRouterWrapper(eventName, event) {
				this.parentAudioEventRouter(eventName, event);
			},
			getTranscriptionState() {
				return this.currentTranscriptionState;
			},
			setTranscriptionState(state) {
				this.currentTranscriptionState = state;
			}
		}
	};

	class AudioPlayer {
		#application;
		constructor(options) {
			this.setRootNode(options.rootNode);
			this.setAudioProps(options.audioProps);
			const AudioPlayerComponent = AudioPlayer.getComponent({});
			this.#application = ui_vue3.BitrixVue.createApp({
				name: 'crm-audio-player',
				components: {
					AudioPlayerComponent
				},
				data: () => {
					return {
						audioProps: this.audioProps
					};
				},
				template: '<AudioPlayerComponent v-bind="audioProps" />'
			});
		}
		attachTemplate() {
			this.#application.mount(this.rootNode);
		}
		detachTemplate() {
			this.#application.unmount(this.rootNode);
		}
		static getComponent(mutations) {
			const defaultMutations = AudioPlayerProps;
			Object.keys(mutations).forEach(mutationKey => {
				defaultMutations[mutationKey] = defaultMutations[mutationKey] ? BX.util.objectMerge(defaultMutations[mutationKey], mutations[mutationKey]) : mutations[mutationKey];
			});
			return ui_vue3.BitrixVue.cloneComponent(ui_vue3_components_audioplayer.AudioPlayer, defaultMutations);
		}
		setRootNode(rootNode) {
			if (rootNode === null || rootNode === undefined) {
				return;
			}
			if (main_core.Type.isString(rootNode)) {
				this.rootNode = document.querySelector(`#${rootNode}`);
				if (!this.rootNode) {
					throw new Error('Crm.AudioPlayer: \'rootNode\' not found');
				}
				return;
			}
			if (main_core.Type.isElementNode(rootNode)) {
				this.rootNode = rootNode;
				return;
			}
			throw new Error('Crm.AudioPlayer: \'rootNode\' Must be either a string or an ElementNode');
		}
		setAudioProps(audioProps) {
			this.audioProps = audioProps;
		}
	}
	const AudioPlayerComponent = AudioPlayer.getComponent({});

	exports.AudioPlayer = AudioPlayer;
	exports.AudioPlayerComponent = AudioPlayerComponent;

})(this.BX.Crm = this.BX.Crm || {}, BX, BX.Vue3, BX.Vue3.Components, BX.Event);
//# sourceMappingURL=audio-player.bundle.js.map
