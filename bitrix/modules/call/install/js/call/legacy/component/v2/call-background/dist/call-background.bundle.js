/* eslint-disable */
this.BX = this.BX || {};
this.BX.Call = this.BX.Call || {};
this.BX.Call.Legacy = this.BX.Call.Legacy || {};
this.BX.Call.Legacy.Component = this.BX.Call.Legacy.Component || {};
(function (exports, ui_vue3, ui_buttons, ui_fonts_opensans, main_core_events, call_adapter_desktopApi, call_lib_backgroundBlur, call_adapter_utils, call_adapter_logger, call_legacy_component_progressbar, main_core, call_adapter_imConst, ui_infoHelper, call_adapter_helpdesk, rest_client, call_adapter_uploader, call_adapter_notifier) {
	'use strict';

	class Background {
		id = '';
		title = '';
		background = '';
		preview = '';
		isVideo = false;
		isSupported = true;
		isCustom = false;
		canRemove = false;
		isLoading = false;
		uploadState = null;
		constructor(params) {
			Object.assign(this, params);
		}
		static createDefaultFromRest(restItem) {
			return new Background({
				...restItem,
				isVideo: restItem.id.includes(':video'),
				isCustom: false,
				canRemove: false,
				isSupported: true
			});
		}
		static createCustomFromRest(restItem) {
			let title = main_core.Loc.getMessage('BX_IM_CALL_BG_CUSTOM');
			if (!restItem.isSupported) {
				title = main_core.Loc.getMessage('BX_IM_CALL_BG_UNSUPPORTED');
			}
			return new Background({
				...restItem,
				title,
				isCustom: true,
				canRemove: true
			});
		}
		static createCustomFromUploaderEvent(uploaderData) {
			const {
				id,
				filePreview,
				file
			} = uploaderData;
			return new Background({
				id: id,
				background: filePreview,
				preview: filePreview,
				title: main_core.Loc.getMessage('BX_IM_CALL_BG_CUSTOM'),
				isVideo: file.type.startsWith('video'),
				isCustom: true,
				canRemove: false,
				isSupported: true,
				isLoading: true,
				uploadState: {
					progress: 0,
					status: call_adapter_imConst.FileStatus.upload,
					size: file.size
				}
			});
		}
		setUploadProgress(progress) {
			this.uploadState.progress = progress;
		}
		setUploadError() {
			this.uploadState.status = call_adapter_imConst.FileStatus.error;
			this.uploadState.progress = 0;
		}
		onUploadComplete(fileResult) {
			this.id = fileResult.id;
			if (this.isVideo) {
				this.background = fileResult.links.download;
			}
			this.isLoading = false;
			this.canRemove = true;
		}
	}

	// @vue/component
	const BackgroundComponent = {
		props: {
			element: {
				type: Object,
				required: true
			},
			isSelected: {
				type: Boolean,
				required: true
			}
		},
		emits: ['click', 'remove', 'cancel'],
		data() {
			return {
				// a css background-image is fetched whether or not the item is on screen, and the
				// shipped catalogue is about 2 MB of jpeg before the intranet themes are added
				previewVisible: false
			};
		},
		computed: {
			background() {
				return this.element;
			},
			containerClasses() {
				const classes = [];
				if (this.isSelected) {
					classes.push('--selected');
				}
				if (!this.background.isSupported) {
					classes.push('--unsupported');
				}
				if (this.background.isLoading) {
					classes.push('--loading');
				}
				return classes;
			},
			imageStyle() {
				let backgroundImage = '';
				if (this.previewVisible && this.background.preview) {
					backgroundImage = `url('${this.background.preview}')`;
				}
				return {
					backgroundImage
				};
			}
		},
		watch: {
			'background.uploadState.status'() {
				this.getProgressBarManager().update();
			},
			'background.uploadState.progress'() {
				this.getProgressBarManager().update();
			}
		},
		mounted() {
			this.initProgressBar();
			this.observePreview();
		},
		beforeUnmount() {
			this.removeProgressBar();
			this.stopObservingPreview();
		},
		methods: {
			// The url reaches the browser only once the item has been scrolled to, so the gallery
			// shows its first screen without waiting for previews nobody has looked at yet.
			observePreview() {
				if (typeof IntersectionObserver === 'undefined') {
					this.previewVisible = true;
					return;
				}
				this.previewObserver = new IntersectionObserver(entries => {
					if (!entries.some(entry => entry.isIntersecting)) {
						return;
					}
					this.previewVisible = true;
					this.stopObservingPreview();
					// a screenful of margin: the picture is on its way before the item is actually seen
				}, {
					rootMargin: '200px'
				});
				this.previewObserver.observe(this.$refs['container']);
			},
			stopObservingPreview() {
				this.previewObserver?.disconnect();
				this.previewObserver = null;
			},
			initProgressBar() {
				if (!this.background.uploadState || this.background.uploadState.progress === 100) {
					return;
				}
				this.progressBarManager = new call_legacy_component_progressbar.ProgressBarManager({
					container: this.$refs['container'],
					uploadState: this.background.uploadState
				});
				this.progressBarManager.subscribe(call_legacy_component_progressbar.ProgressBarManager.event.cancel, () => {
					this.$emit('cancel', this.background);
				});
				this.progressBarManager.subscribe(call_legacy_component_progressbar.ProgressBarManager.event.destroy, () => {
					if (this.progressBar) {
						this.progressBar = null;
					}
				});
				this.progressBarManager.start();
			},
			removeProgressBar() {
				if (!this.progressBarManager) {
					return;
				}
				this.progressBarManager.destroy();
			},
			getProgressBarManager() {
				return this.progressBarManager;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div @click="$emit('click')" :class="containerClasses" class="bx-im-call-background__item" ref="container">
			<div :style="imageStyle" class="bx-im-call-background__item_image"></div>
			<div v-if="background.isSupported && background.isVideo" class="bx-im-call-background__item_video"></div>
			<div v-if="!background.isLoading" class="bx-im-call-background__item_title_container">
				<span class="bx-im-call-background__item_title">{{background.title}}</span>
				<div
					v-if="background.canRemove"
					:title="loc('BX_IM_CALL_BG_REMOVE')"
					@click.stop="$emit('remove')"
					class="bx-im-call-background__item_remove"
				></div>
			</div>
		</div>
	`
	};

	class Action {
		static type = {
			none: 'none',
			upload: 'upload',
			blur: 'blur',
			gaussianBlur: 'gaussianBlur'
		};
		constructor(type) {
			let id = Action.type.none;
			let background = Action.type.none;
			let title = main_core.Loc.getMessage('BX_IM_CALL_BG_ACTION_NONE');
			if (type === Action.type.upload) {
				id = type;
				background = type;
				title = main_core.Loc.getMessage('BX_IM_CALL_BG_ACTION_UPLOAD');
			} else if (type === Action.type.gaussianBlur) {
				id = type;
				background = type;
				title = main_core.Loc.getMessage('BX_IM_CALL_BG_ACTION_BLUR');
			} else if (type === Action.type.blur) {
				id = type;
				background = type;
				title = main_core.Loc.getMessage('BX_IM_CALL_BG_ACTION_BLUR_MAX');
			}
			this.id = id;
			this.background = background;
			this.title = title;
		}
		isEmpty() {
			return this.id === Action.type.none;
		}
		isBlur() {
			return this.id === Action.type.gaussianBlur || this.id === Action.type.blur;
		}
		isUpload() {
			return this.id === Action.type.upload;
		}
	}

	// @vue/component
	const ActionComponent = {
		props: {
			element: {
				type: Object,
				required: true
			},
			isSelected: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {};
		},
		computed: {
			action() {
				return this.element;
			},
			containerClasses() {
				const classes = [`--${this.action.id}`];
				if (this.isSelected) {
					classes.push('--selected');
				}
				return classes;
			}
		},
		template: `
		<div :class="containerClasses" class="bx-im-call-background__item --action">
			<div class="bx-im-call-background__action_icon"></div>
			<div class="bx-im-call-background__action_title">
				{{ action.title }}
			</div>
		</div>
	`
	};

	class Mask {
		id = '';
		active = true;
		mask = '';
		background = '';
		preview = '';
		title = '';
		isLoading = false;
		constructor(params) {
			Object.assign(this, params);
		}
		isEmpty() {
			return this.id === '';
		}
		static createEmpty() {
			return new Mask({
				active: true,
				id: '',
				mask: '',
				preview: '',
				background: '',
				title: main_core.Loc.getMessage('BX_IM_CALL_BG_NO_MASK_TITLE')
			});
		}
		static createFromRest(rawMask) {
			const {
				active,
				id,
				mask,
				background,
				preview,
				title
			} = rawMask;
			return new Mask({
				active,
				id,
				mask,
				preview,
				background,
				title
			});
		}
	}

	// @vue/component
	const MaskComponent = {
		props: {
			element: {
				type: Object,
				required: true
			},
			isSelected: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {};
		},
		computed: {
			mask() {
				return this.element;
			},
			containerClasses() {
				const classes = [`--${this.mask.id}`];
				if (this.isSelected) {
					classes.push('--selected');
				}
				if (!this.mask.active) {
					classes.push('--inactive');
				}
				return classes;
			},
			imageStyle() {
				let backgroundImage = '';
				if (this.mask.preview) {
					backgroundImage = `url('${this.mask.preview}')`;
				}
				return {
					backgroundImage
				};
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div :class="containerClasses" class="bx-im-call-background__item --mask">
			<div v-if="!mask.active" class="bx-im-call-background__mask_fade"></div>
			<div class="bx-im-call-background__mask_background"></div>
			<div :style="imageStyle" class="bx-im-call-background__item_image"></div>
			<div v-if="mask.isLoading" class="bx-im-call-background__mask_loading-container">
				<div class="bx-im-call-background__mask_loading-icon"></div>
				<div class="bx-im-call-background__mask_loading-text">{{ loc('BX_IM_CALL_BG_MASK_LOADING') }}</div>
			</div>
			<div v-else-if="!mask.active" class="bx-im-call-background__mask_soon-container">
				<div class="bx-im-call-background__mask_soon-text">{{ loc('BX_IM_CALL_BG_MASK_COMING_SOON') }}</div>
			</div>
			<div v-else class="bx-im-call-background__mask_title">{{ mask.title }}</div>
		</div>
	`
	};

	// @vue/component
	const Loader = {
		name: 'CallBackgroundLoader',
		data() {
			return {};
		},
		template: `
		<div class="bx-im-call-background__loader">
			<svg class="bx-desktop-loader-circular" viewBox="25 25 50 50">
				<circle class="bx-desktop-loader-path" cx="50" cy="50" r="20" fill="none" stroke-miterlimit="10"/>
			</svg>
		</div>
	`
	};

	class LimitManager {
		static limitCode = {
			blur: 'call_blur_background',
			image: 'call_background'
		};
		limits = {};
		constructor(params) {
			const {
				limits,
				infoHelperUrlTemplate
			} = params;
			this.#initLimits(limits);
			this.#initInfoHelper(infoHelperUrlTemplate);
		}
		isLimitedAction(action) {
			if (action.isEmpty() || action.isUpload()) {
				return false;
			}
			return action.isBlur() && this.#limitIsActive(LimitManager.limitCode.blur);
		}
		isLimitedBackground() {
			return this.#limitIsActive(LimitManager.limitCode.image);
		}
		showLimitSlider(limitCode) {
			window.BX.UI.InfoHelper.show(this.limits[limitCode].articleCode);
		}

		// region Mask feature
		static isMaskFeatureAvailable() {
			if (!call_adapter_utils.Utils.platform.isBitrixDesktop()) {
				return true;
			}
			return call_adapter_desktopApi.DesktopApi.isFeatureEnabled(call_adapter_desktopApi.DesktopFeature.mask.id);
		}
		static isMaskFeatureSupportedByDesktopVersion() {
			if (!call_adapter_utils.Utils.platform.isBitrixDesktop()) {
				return true;
			}
			return call_adapter_desktopApi.DesktopApi.isFeatureSupported(call_adapter_desktopApi.DesktopFeature.mask.id);
		}
		// endregion Mask feature

		static showHelpArticle(articleCode) {
			call_adapter_helpdesk.openHelpdeskArticle(articleCode);
		}
		#initLimits(limits) {
			limits.forEach(limit => {
				this.limits[limit.id] = limit;
			});
		}
		#initInfoHelper(infoHelperUrlTemplate) {
			if (window.BX.UI.InfoHelper.isInited()) {
				return;
			}
			window.BX.UI.InfoHelper.init({
				frameUrlTemplate: infoHelperUrlTemplate
			});
		}
		#limitIsActive(limitCode) {
			const limitIsActive = !!this.limits[limitCode]?.active;
			const articleIsActive = !!this.limits[limitCode]?.articleCode;
			return limitIsActive && articleIsActive;
		}
	}

	const TabId = {
		mask: 'mask',
		background: 'background'
	};
	const MASK_HELP_ARTICLE_CODE = 12398124;

	// @vue/component
	const TabPanel = {
		props: {
			selectedTab: {
				type: String,
				required: true
			}
		},
		emits: ['tabChange'],
		data() {
			return {};
		},
		computed: {
			tabs() {
				const tabs = [];
				if (LimitManager.isMaskFeatureAvailable()) {
					tabs.push({
						id: TabId.mask,
						loc: 'BX_IM_CALL_BG_TAB_MASK',
						isNew: false
					});
				}
				tabs.push({
					id: TabId.background,
					loc: 'BX_IM_CALL_BG_TAB_BG',
					isNew: false
				});
				return tabs;
			}
		},
		methods: {
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-call-background__tab-panel">
			<div
				v-for="tab in tabs"
				:key="tab.id"
				@click="$emit('tabChange', tab.id)"
				:class="{'--active': selectedTab === tab.id, '--new': tab.isNew}"
				class="bx-im-call-background__tab"
			>
				<div v-if="tab.isNew" class="bx-im-call-background__tab_new">{{ loc('BX_IM_CALL_BG_TAB_NEW') }}</div>
				<div class="bx-im-call-background__tab_text">{{ loc(tab.loc) }}</div>
			</div>
		</div>
	`
	};

	const VIDEO_CONSTRAINT_WIDTH = 1280;
	const VIDEO_CONSTRAINT_HEIGHT = 720;

	// The ceiling on the wait for the call to republish the camera through the effect. What ends the
	// wait normally is the call itself - the track arriving, or the capture behind it finishing - so
	// this is only the backstop for a state nobody clears. It matches the budget the call gives its
	// own pipeline start, because a cold worker, wasm and model warm-up is exactly what is being
	// waited through.
	const PUBLISHED_EFFECT_WAIT_MS = 30000;
	// How long the preview waits for its own pipeline to become ready. The same budget the capture
	// layer gives the effect, and for the same reason: it is the same engine behind it - 11.7 MB of
	// wasm and model that a page opened without a warm worker has to load before a single frame is
	// composed. Without a deadline the preview would wait forever, and on a generator track that
	// reports itself live while nothing comes out of it, no watchdog would ever notice.
	const EFFECT_READY_TIMEOUT_MS = 30000;

	// @vue/component
	const VideoPreview = {
		data() {
			return {
				noVideo: false
			};
		},
		computed: {
			videoClasses() {
				return {
					'--flipped': BX.Call.Hardware.enableMirroring
				};
			}
		},
		created() {
			// the preview holds no pipeline until an effect is actually chosen, so it has to hear the
			// choice to build one - and to take it down again when the effect is switched back off
			this.serviceModeChangeHandler = () => this.onServiceModeChange();
			main_core_events.EventEmitter.subscribe(call_lib_backgroundBlur.BackgroundBlurEvent.onModeChange, this.serviceModeChangeHandler);

			// every start of a preview pipeline gets a number: one that finishes after the effect was
			// switched off again must take itself down instead of installing a pipeline nobody wants
			this.effectRequestId = 0;
			// A cold start takes seconds - worker, wasm, model, first frame - and until it reports back
			// there is no processedStream to see. A mode change in that window read the absence as
			// "nothing is being built", armed the wait again, and the next watchdog tick began a second
			// pipeline over the same capture; the first one then came back superseded and took the
			// shared raw track down with it. So a start is its own marker while it runs - and the mode
			// it ends up composing is service state, which the pipeline being built picks up anyway.
			this.ownPipelineStarting = false;
			this.awaitingPublishedEffectUntil = 0;
			// An effect that could not start inside its budget is not asked for again over the same
			// choice: every attempt costs a capture and ends in the same timeout, and the preview
			// would spend the dialog opening the camera in a loop. A new choice clears it.
			this.effectInitFailed = false;
			this.initHardware().then(() => {
				// the dialog can be closed before the devices are known: going on to pick them would
				// start the watchdog of a preview that no longer exists
				if (!this.unmounted) {
					this.getDefaultDevices();
				}
			}).catch(error => {
				console.error('VideoPreview: error initing hardware', error);
			});
		},
		beforeUnmount() {
			this.unmounted = true;
			this.stopTrackWatchdog();
			main_core_events.EventEmitter.unsubscribe(call_lib_backgroundBlur.BackgroundBlurEvent.onModeChange, this.serviceModeChangeHandler);

			// a borrowed track belongs to the call, only an own capture is released here
			if (!this.streamIsBorrowed) {
				this.stopOwnStreams();
			}
			this.videoStream = null;
		},
		methods: {
			getDefaultDevices() {
				const publishedTrack = this.getPublishedCameraTrack();
				if (publishedTrack) {
					this.streamIsBorrowed = true;
					this.videoStream = new MediaStream([publishedTrack]);
					this.selectedCamera = publishedTrack.getSettings().deviceId;
					this.playLocalVideo();

					// turning the effect off republishes the call with a raw track and stops this one;
					// the preview must not keep showing a dead track - it re-acquires a source
					this.startTrackWatchdog();
					return;
				}

				// The call is capturing the camera right now - the dialog was opened while it republishes
				// through a pipeline of its own - and the track to show is the one it is about to publish.
				// Capturing here would open the camera a second time and stand a second segmentation next
				// to the one being built, in the very seconds it is starting up. The watchdog hands over
				// as soon as that track appears, and captures if the call ends up publishing nothing.
				if (this.callIsCapturingCamera()) {
					this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
					this.startTrackWatchdog();
					return;
				}
				const constraints = {
					audio: false,
					video: true
				};
				constraints.video = {};
				constraints.video.width = {
					ideal: VIDEO_CONSTRAINT_WIDTH
				};
				constraints.video.height = {
					ideal: VIDEO_CONSTRAINT_HEIGHT
				};
				if (BX.Call.Hardware.defaultCamera) {
					this.selectedCamera = BX.Call.Hardware.defaultCamera;
					constraints.video = {
						...constraints.video,
						...{
							deviceId: {
								exact: this.selectedCamera
							}
						}
					};
				} else if (Object.keys(BX.Call.Hardware.cameraList).length === 0) {
					console.error('VideoPreview: no camera');
					return;
				}
				navigator.mediaDevices.getUserMedia(constraints).then(stream => {
					// the raw capture is remembered synchronously: unmounting while the effect pipeline
					// is still starting must find something to stop, or the camera stays on forever
					this.rawStream = stream;
					if (this.unmounted) {
						this.stopOwnStreams();
						return;
					}
					if (stream.getVideoTracks().length === 0) {
						this.videoStream = stream;
						this.noVideo = true;
						console.error('VideoPreview: no video tracks');
						return;
					}
					if (!this.selectedCamera) {
						this.selectedCamera = stream.getVideoTracks()[0].getSettings().deviceId;
					}

					// a capture opened while the published track is still on its way stays raw: the
					// watchdog either hands over to that track or, when it never comes, starts the
					// pipeline here
					const requestId = ++this.effectRequestId;
					this.ownPipelineStarting = true;
					const effects = this.awaitingPublishedEffectUntil > 0 ? Promise.resolve(stream) : this.applyWebEffects(stream);
					effects.then(processedStream => {
						this.ownPipelineStarting = false;
						// The effect never became ready, and its source went down with the pipeline. Nothing
						// here is showable, so the camera is opened again and the preview goes on raw - the
						// dialog keeps working, without the effect. Anything still alive is stopped first:
						// which of the two took the capture down depends on where the start failed.
						if (!processedStream) {
							this.stopOwnStreams();
							this.videoStream = null;
							this.stopTrackWatchdog();
							if (!this.unmounted) {
								this.getDefaultDevices();
							}
							return;
						}

						// equal streams mean no pipeline was built: nothing of ours to stop later
						const built = processedStream !== stream;

						// the effect was switched off while this pipeline was starting, so the off
						// branch found no processedStream to stop: this continuation owns it now
						if (built && (this.unmounted || requestId !== this.effectRequestId)) {
							this.dropOwnPipeline(processedStream);
							return;
						}
						this.processedStream = built ? processedStream : null;
						if (this.unmounted) {
							this.stopOwnStreams();
							return;
						}
						this.videoStream = processedStream;
						this.playLocalVideo();

						// the pipeline can die later than its start: without a watch the preview would
						// stay on the generator track it produced and show a frozen frame
						this.startTrackWatchdog();
					});
				}).catch(error => {
					console.error('VideoPreview: camera capture failed', error);
					this.noVideo = true;
				});
			},
			/**
			 * track.stop() fires no 'ended' event, so a track the preview stopped controlling is only
			 * noticed by polling. Two ways to lose one: a borrowed track the call republished away
			 * (effect toggled, camera switched), and a track of the preview's own pipeline that died
			 * after it had started. Either way a frozen frame is the worst thing to leave on screen.
			 */
			startTrackWatchdog() {
				this.stopTrackWatchdog();
				this.trackWatchdogId = setInterval(() => {
					const track = this.videoStream?.getVideoTracks()[0];
					if (this.unmounted) {
						// whatever started this one did so after the preview was taken down; a tick that only
						// returns would go on ticking forever, holding the component it was watching
						this.stopTrackWatchdog();
						return;
					}

					// choosing an effect makes the call republish through a pipeline of its own; the preview
					// hands over to that track as soon as it appears - whether it was showing a capture of its
					// own or the raw track the call published before the choice - and, while it is waiting,
					// composes nothing of its own
					const publishedTrack = this.getPublishedCameraTrack();
					if (publishedTrack && publishedTrack !== track) {
						this.awaitingPublishedEffectUntil = 0;
						if (!this.streamIsBorrowed) {
							this.stopOwnStreams();
						}
						this.streamIsBorrowed = true;
						this.videoStream = new MediaStream([publishedTrack]);
						this.playLocalVideo();
						return;
					}

					// The call is done working and no processed track came of it - there is no call to
					// republish, its camera is off, or the republish failed - so the preview composes the
					// effect itself after all. The deadline is only the backstop under it.
					if (this.awaitingPublishedEffectUntil > 0 && (!this.callIsCapturingCamera() || Date.now() >= this.awaitingPublishedEffectUntil)) {
						this.awaitingPublishedEffectUntil = 0;

						// the borrowed track is the raw camera of a call that is not going to republish it
						// through a pipeline. It belongs to the call and is not stopped here - the preview
						// simply lets it go and captures a source of its own to compose over
						if (this.streamIsBorrowed) {
							this.streamIsBorrowed = false;
							this.videoStream = null;
							this.stopTrackWatchdog();
							this.getDefaultDevices();
							return;
						}

						// the preview let a dying borrowed track go and has been waiting empty ever since:
						// there is nothing here to compose over, so a source is captured first
						if (!this.videoStream && !this.rawStream) {
							this.stopTrackWatchdog();
							this.getDefaultDevices();
							return;
						}

						// a capture that died in the meantime is handled by the branches below,
						// building a pipeline over its dead track would only fail
						if (call_lib_backgroundBlur.backgroundBlurService.isEnabled && !this.processedStream && track?.readyState === 'live' && this.rawStream?.getVideoTracks()[0] === track) {
							this.beginOwnPipeline();
						}
					}

					// still waiting for the call, with nothing of its own to show: there is no track here
					// to judge, and the branches below would read the absence as a capture that died and
					// open the camera - which is what the wait is for
					if (this.awaitingPublishedEffectUntil > 0 && !track) {
						return;
					}
					if (track?.readyState === 'live') {
						return;
					}
					this.stopTrackWatchdog();
					if (this.streamIsBorrowed) {
						this.streamIsBorrowed = false;
						this.videoStream = null;

						// The call took its track away - a camera switch, a mode change - and is capturing
						// another one right now. The preview shows nothing while that runs and captures
						// nothing either: opening the camera here is the very second capture the wait
						// exists to prevent, and with the effect on it would land in the middle of the
						// pipeline start it is waiting for. The watchdog goes on ticking - it hands over
						// when the track arrives, and captures if the call ends up publishing nothing.
						if (this.callIsCapturingCamera()) {
							this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
							this.startTrackWatchdog();
							return;
						}
						this.getDefaultDevices();
						return;
					}

					// the effect died under its own preview: the raw capture behind it is still the
					// honest picture, and only a camera that is gone as well warrants a re-capture
					this.processedStream = null;
					const rawTrack = this.rawStream?.getVideoTracks()[0];
					if (rawTrack?.readyState === 'live') {
						this.videoStream = this.rawStream;
						this.playLocalVideo();
						// the fallback needs watching too: an unplugged camera or a revoked permission ends
						// this track as well, and without the watchdog the preview would freeze for good
						this.startTrackWatchdog();
						return;
					}
					this.rawStream = null;
					this.videoStream = null;
					this.getDefaultDevices();
				}, 1000);
			},
			stopTrackWatchdog() {
				if (this.trackWatchdogId) {
					clearInterval(this.trackWatchdogId);
					this.trackWatchdogId = null;
				}
			},
			// takes the preview pipeline down through the service (a plain track.stop() would surface in
			// the worker as a broken stream) and releases the raw capture
			stopOwnStreams() {
				const processedTrack = this.processedStream?.getVideoTracks()[0];
				if (processedTrack) {
					call_lib_backgroundBlur.backgroundBlurService.stopByOutputTrack(processedTrack);
				}
				[this.rawStream, this.processedStream].forEach(stream => {
					stream?.getTracks().forEach(track => track.stop());
				});
				this.rawStream = null;
				this.processedStream = null;
			},
			/**
			 * Whether the call is still on its way to publishing the camera. This is what the wait for
			 * its processed track hangs on, rather than a timer: the hand-over takes as long as the
			 * call's own pipeline needs to start, and a second segmenter and compositor started next
			 * to that one would land exactly in the minute the machine is already busiest - and take
			 * the single warm worker away from the pipeline the participants are waiting for.
			 */
			callIsCapturingCamera() {
				return BX.Call.CameraTrack.isCapturePending === true;
			},
			// the track the call already publishes carries the effect and follows mode switches without
			// being replaced, so the preview shows it instead of opening the camera a second time
			getPublishedCameraTrack() {
				if (call_adapter_utils.Utils.platform.isBitrixDesktop()) {
					return null;
				}
				const processed = BX.Call.CameraTrack.processed;
				if (processed) {
					return processed;
				}

				// With the effect off the call publishes the raw camera, and that track is exactly what the
				// preview has to show: capturing the same device again would run a second camera pipeline
				// for as long as the dialog stays open. With the effect on a raw published track means the
				// call is still republishing through its own pipeline - borrowing it would show untouched
				// video behind an interface that says otherwise, so the preview waits for the processed one.
				return call_lib_backgroundBlur.backgroundBlurService.isEnabled ? null : BX.Call.CameraTrack.published;
			},
			/**
			 * A pipeline is built only once an effect is actually chosen. Pass-through is not free: every
			 * 720p frame is still uploaded to WebGL, drawn into an OffscreenCanvas and copied into a new
			 * VideoFrame, and while the dialog is open that runs next to the camera the call already
			 * publishes. onModeChange builds it on demand and takes it down again.
			 */
			/**
			 * Resolves to the composed stream, the given one when no effect is wanted, or null when
			 * the effect could not start.
			 *
			 * The deadline is what separates the last two. Without it processStream() hands back the
			 * generator track the moment it is created, long before the worker and MediaPipe are
			 * ready - and that track reports itself live while never producing a frame, so the
			 * watchdog reads it as healthy and the preview sits on a still picture for good.
			 *
			 * Null rather than the source stream, because by then the source is gone: stopping a
			 * pipeline stops the track it reads, and the deadline stops the pipeline. What the caller
			 * has to do is capture again, not show what it was holding.
			 */
			applyWebEffects(stream) {
				if (call_adapter_utils.Utils.platform.isBitrixDesktop() || !call_lib_backgroundBlur.backgroundBlurService.isSupported() || !call_lib_backgroundBlur.backgroundBlurService.isEnabled || this.effectInitFailed) {
					return Promise.resolve(stream);
				}
				return call_lib_backgroundBlur.backgroundBlurService.processStream(stream, {
					readyTimeoutMs: EFFECT_READY_TIMEOUT_MS
				}).catch(error => {
					console.error('VideoPreview: background blur preview failed', error);
					this.effectInitFailed = true;
					return null;
				});
			},
			onServiceModeChange() {
				if (this.unmounted) {
					return;
				}

				// a choice made after a failed start is worth another attempt: the engine it waited for
				// may well have finished loading in the meantime
				this.effectInitFailed = false;

				// A borrowed track that carries the effect follows the call's mode changes by itself. A raw
				// one is the call publishing without the effect: it will only carry the chosen one if the
				// call republishes, so the preview waits for that track - and composes the effect over a
				// capture of its own when none comes, which outside a call is always.
				if (this.streamIsBorrowed) {
					if (call_lib_backgroundBlur.backgroundBlurService.isEnabled && !call_lib_backgroundBlur.backgroundBlurService.isProcessedTrack(this.videoStream?.getVideoTracks()[0])) {
						this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
						this.startTrackWatchdog();
					}
					return;
				}
				if (!this.rawStream) {
					return;
				}
				if (call_lib_backgroundBlur.backgroundBlurService.isEnabled) {
					if (this.processedStream || this.ownPipelineStarting || this.awaitingPublishedEffectUntil > 0) {
						return;
					}

					// In a call the effect arrives on the track the call republishes through a pipeline
					// of its own. Building one here right away would run two captures, two segmenters
					// and two compositors over the same camera - and take the single warm worker away
					// from the call - for as long as the hand-over takes, exactly while the user is
					// judging how the effect performs. So the preview waits for that track for as long
					// as the call is working on it, and composes the effect itself once it is not:
					// outside a call, that is at the very first tick of the watchdog.
					this.awaitingPublishedEffectUntil = Date.now() + PUBLISHED_EFFECT_WAIT_MS;
					this.startTrackWatchdog();
					return;
				}
				this.awaitingPublishedEffectUntil = 0;

				// a pipeline that has not reported back yet is disowned by the bump: its continuation
				// takes it down instead of installing it after the effect was already switched off
				this.effectRequestId++;
				if (!this.processedStream) {
					return;
				}

				// Down with the pipeline: left in pass-through it would keep segmenting and compositing
				// every frame for as long as the dialog stays open.
				this.dropOwnPipeline(this.processedStream);
			},
			// Starts the preview's own pipeline over the raw capture it holds.
			beginOwnPipeline() {
				// the watchdog ticks on while a start is running, and a second one over the same
				// capture is exactly what the marker is there to prevent
				if (this.ownPipelineStarting) {
					return;
				}
				this.ownPipelineStarting = true;
				const requestId = ++this.effectRequestId;
				this.applyWebEffects(this.rawStream).then(processedStream => {
					this.ownPipelineStarting = false;
					if (processedStream === this.rawStream) {
						return;
					}

					// the start ran out of its budget and took the capture it was reading with it; the
					// preview captures a new one rather than sitting on a track that is over
					if (!processedStream) {
						this.stopOwnStreams();
						this.videoStream = null;
						this.stopTrackWatchdog();
						if (!this.unmounted) {
							this.getDefaultDevices();
						}
						return;
					}

					// the effect was switched off, or the call published its own processed track, while
					// this pipeline was starting: nobody else holds it, so it is taken down here
					if (this.unmounted || requestId !== this.effectRequestId || this.streamIsBorrowed || !call_lib_backgroundBlur.backgroundBlurService.isEnabled) {
						this.dropOwnPipeline(processedStream);
						return;
					}
					this.processedStream = processedStream;
					this.videoStream = processedStream;
					this.playLocalVideo();
					this.startTrackWatchdog();
				});
			},
			// Stopping a pipeline takes the source track with it - WorkerPipeline.stop() stops its input -
			// so the capture is opened again instead of handing the video element a track that just died.
			dropOwnPipeline(processedStream) {
				const processedTrack = processedStream?.getVideoTracks()[0];
				if (processedTrack) {
					call_lib_backgroundBlur.backgroundBlurService.stopByOutputTrack(processedTrack);
				}
				this.stopTrackWatchdog();
				this.processedStream = null;
				this.rawStream = null;
				this.videoStream = null;
				if (!this.unmounted) {
					this.getDefaultDevices();
				}
			},
			playLocalVideo() {
				call_adapter_logger.Logger.warn('VideoPreview: playing local video');
				this.$refs['video'].volume = 0;
				this.$refs['video'].srcObject = this.videoStream;
				this.$refs['video'].play();
			},
			initHardware() {
				return BX.Call.Hardware.init();
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div class="bx-im-call-background__video">
			<div v-if="noVideo" class="bx-im-call-background__no-cam_container">
				<div class="bx-im-call-background__no-cam_icon"></div>
				<div class="bx-im-call-background__no-cam_title">{{ loc('BX_IM_CALL_BG_NO_CAM') }}</div>
			</div>
			<video v-else :class="videoClasses" ref="video" muted autoplay playsinline></video>
		</div>
	`
	};

	class BackgroundService {
		getElementsList() {
			const query = {
				[call_adapter_imConst.RestMethod.imCallBackgroundGet]: [call_adapter_imConst.RestMethod.imCallBackgroundGet],
				[call_adapter_imConst.RestMethod.imCallMaskGet]: [call_adapter_imConst.RestMethod.imCallMaskGet]
			};
			return new Promise((resolve, reject) => {
				rest_client.rest.callBatch(query, response => {
					call_adapter_logger.Logger.warn('BackgroundService: getElementsList result', response);
					const backgroundResult = response[call_adapter_imConst.RestMethod.imCallBackgroundGet];
					const maskResult = response[call_adapter_imConst.RestMethod.imCallMaskGet];
					if (backgroundResult.error()) {
						console.error('BackgroundService: error getting background list', backgroundResult.error());
						return reject(backgroundResult.error());
					}
					if (maskResult.error()) {
						console.error('BackgroundService: error getting mask list', maskResult.error());
						return reject(maskResult.error());
					}
					return resolve({
						backgroundResult: backgroundResult.data(),
						maskResult: maskResult.data()
					});
				});
			});
		}

		// The web gallery is the standard static images only: no disk uploads, no masks, no limits
		getWebBackgroundList() {
			return main_core.ajax.runAction('call.Desktop.Background.getWeb', {}).then(response => {
				call_adapter_logger.Logger.warn('BackgroundService: getWebBackgroundList result', response);
				return response.data?.backgrounds ?? [];
			});
		}
		commitBackground(fileId) {
			rest_client.rest.callMethod(call_adapter_imConst.RestMethod.imCallBackgroundCommit, {
				fileId
			}).catch(result => {
				console.error('BackgroundService: commitBackground error', result.error());
			});
		}
		deleteFile(fileId) {
			rest_client.rest.callMethod(call_adapter_imConst.RestMethod.imCallBackgroundDelete, {
				fileId
			}).catch(result => {
				console.error('BackgroundService: deleteFile error', result.error());
			});
		}
	}

	const FILE_MAX_SIZE = 100 * 1024 * 1024;
	const FILE_MAX_SIZE_PHRASE_NUMBER = 100;
	const UPLOAD_CHUNK_SIZE = 1024 * 1024;
	const CUSTOM_BG_TASK_PREFIX = 'custom';
	const EVENT_NAMESPACE = 'BX.Call.Legacy.Component.V2.CallBackground.UploadManager';
	class UploadManager extends main_core_events.EventEmitter {
		static allowedFileTypes = ['image/png', 'image/jpg', 'image/jpeg', 'video/avi', 'video/mp4', 'video/quicktime'];
		static event = {
			uploadStart: 'uploadStart',
			uploadProgress: 'uploadProgress',
			uploadComplete: 'uploadComplete',
			uploadError: 'uploadError'
		};
		constructor(params) {
			super();
			this.setEventNamespace(EVENT_NAMESPACE);
			const {
				inputNode
			} = params;
			this.uploader = new call_adapter_uploader.Uploader({
				inputNode,
				generatePreview: true,
				fileMaxSize: FILE_MAX_SIZE
			});
			this.#bindEvents();
		}
		setDiskFolderId(diskFolderId) {
			this.diskFolderId = diskFolderId;
		}
		cancelUpload(fileId) {
			this.uploader.deleteTask(fileId);
		}

		// region events
		#bindEvents() {
			this.uploader.subscribe('onFileMaxSizeExceeded', this.#onFileMaxSizeExceeded.bind(this));
			this.uploader.subscribe('onSelectFile', this.#onSelectFile.bind(this));
			this.uploader.subscribe('onStartUpload', this.#onStartUpload.bind(this));
			this.uploader.subscribe('onProgress', this.#onProgress.bind(this));
			this.uploader.subscribe('onComplete', this.#onComplete.bind(this));
			this.uploader.subscribe('onUploadFileError', this.#onUploadError.bind(this));
			this.uploader.subscribe('onCreateFileError', this.#onUploadError.bind(this));
		}
		#onFileMaxSizeExceeded(event) {
			call_adapter_logger.Logger.warn('UploadManager: onFileMaxSizeExceeded', event);
			const eventData = event.getData();
			const {
				file
			} = eventData;
			call_adapter_notifier.Notifier.call.onBackgroundFileSizeError({
				fileName: file.name,
				fileSizeLimit: FILE_MAX_SIZE_PHRASE_NUMBER
			});
		}
		#onSelectFile(event) {
			call_adapter_logger.Logger.warn('UploadManager: onSelectFile', event);
			const {
				file,
				previewData
			} = event.getData();
			if (!this.#isAllowedType(file.type) || !previewData) {
				call_adapter_notifier.Notifier.call.onBackgroundUnsupportedError(file.name);
				return;
			}
			this.#addUploadTask(file, previewData);
		}
		#onStartUpload(event) {
			call_adapter_logger.Logger.warn('UploadManager: onStartUpload', event);
			const {
				previewData,
				id,
				file
			} = event.getData();
			const filePreview = URL.createObjectURL(previewData);
			this.emit(UploadManager.event.uploadStart, {
				id,
				filePreview,
				file
			});
		}
		#onProgress(event) {
			call_adapter_logger.Logger.warn('UploadManager: onProgress', event);
			const {
				id,
				progress
			} = event.getData();
			this.emit(UploadManager.event.uploadProgress, {
				id,
				progress
			});
		}
		#onComplete(event) {
			call_adapter_logger.Logger.warn('UploadManager: onComplete', event);
			const {
				id,
				result
			} = event.getData();
			this.emit(UploadManager.event.uploadComplete, {
				id,
				fileResult: result.data.file
			});
		}
		#onUploadError(event) {
			call_adapter_logger.Logger.warn('UploadManager: onUploadError', event);
			const eventData = event.getData();
			this.emit(UploadManager.event.uploadError, {
				id: eventData.id
			});
		}
		// endregion events

		#addUploadTask(file, previewData) {
			this.uploader.addTask({
				taskId: `${CUSTOM_BG_TASK_PREFIX}:${Date.now()}`,
				chunkSize: UPLOAD_CHUNK_SIZE,
				fileData: file,
				fileName: file.name,
				diskFolderId: this.diskFolderId,
				generateUniqueName: true,
				previewBlob: previewData
			});
		}
		#isAllowedType(fileType) {
			return UploadManager.allowedFileTypes.includes(fileType);
		}
	}

	// @vue/component
	const CallBackground = {
		name: 'CallBackground',
		components: {
			BackgroundComponent,
			ActionComponent,
			MaskComponent,
			Loader,
			TabPanel,
			VideoPreview
		},
		props: {
			tab: {
				type: String,
				default: TabId.background
			}
		},
		data() {
			return {
				selectedTab: '',
				selectedBackgroundId: '',
				selectedMaskId: '',
				loadingItems: true,
				actions: [],
				defaultBackgrounds: [],
				customBackgrounds: [],
				masks: [],
				listIsScrolled: false
			};
		},
		computed: {
			TabId: () => TabId,
			backgrounds() {
				return [...this.customBackgrounds, ...this.defaultBackgrounds];
			},
			containerClasses() {
				const classes = [];
				if (this.isDesktop) {
					classes.push('--desktop');
				}
				return classes;
			},
			uploadTypes() {
				return UploadManager.allowedFileTypes.join(', ');
			},
			descriptionText() {
				const replaces = {
					'#HIGHLIGHT_START#': '<span class="bx-im-call-background__description_highlight">',
					'#HIGHLIGHT_END#': '</span>',
					'#BR#': '</br></br>'
				};
				if (this.selectedTab === TabId.mask) {
					return this.loc('BX_IM_CALL_BG_DESCRIPTION_MASK_2', replaces);
				}

				// video backgrounds and own images are a desktop-only part of the gallery
				if (!this.isDesktop) {
					return this.loc('BX_IM_CALL_BG_DESCRIPTION_BG_WEB', replaces);
				}
				return this.loc('BX_IM_CALL_BG_DESCRIPTION_BG', replaces);
			},
			isDesktop() {
				return call_adapter_utils.Utils.platform.isBitrixDesktop();
			}
		},
		created() {
			this.initSelectedTab();
			if (!this.isDesktop) {
				this.initWebElements();
				return;
			}
			this.getBackgroundService().getElementsList().then(result => {
				const {
					backgroundResult,
					maskResult
				} = result;
				this.initLimitManager(backgroundResult);
				this.initBackgroundList(backgroundResult);
				this.uploadManager.setDiskFolderId(backgroundResult.upload.folderId);
				const uploadActionIsAvailable = !!backgroundResult.upload.folderId;
				this.initActions(uploadActionIsAvailable);
				this.initMasks(maskResult);
				this.initMaskLoadEventHandler();
				this.initPreviouslySelectedItem();
				this.loadingItems = false;
				this.hideLoader();
			}).catch(() => {
				this.loadingItems = false;
			});
		},
		mounted() {
			if (!this.isDesktop) {
				// the selection shown here is the state of the service, including the mode it reverts to
				// on its own after a failure
				this.serviceModeChangeHandler = () => this.syncWebSelection();
				main_core_events.EventEmitter.subscribe(call_lib_backgroundBlur.BackgroundBlurEvent.onModeChange, this.serviceModeChangeHandler);
				return;
			}
			this.initUploader();
		},
		beforeUnmount() {
			if (this.serviceModeChangeHandler) {
				main_core_events.EventEmitter.unsubscribe(call_lib_backgroundBlur.BackgroundBlurEvent.onModeChange, this.serviceModeChangeHandler);
				this.serviceModeChangeHandler = null;
			}
		},
		methods: {
			// region init
			initSelectedTab() {
				if (this.tab === TabId.mask && !LimitManager.isMaskFeatureAvailable()) {
					this.selectedTab = TabId.background;
					return;
				}
				if (this.tab === TabId.mask && !LimitManager.isMaskFeatureSupportedByDesktopVersion()) {
					this.selectedTab = TabId.background;
					LimitManager.showHelpArticle(MASK_HELP_ARTICLE_CODE);
					return;
				}
				this.selectedTab = this.tab;
			},
			initPreviouslySelectedItem() {
				this.initPreviouslySelectedMask();
				this.initPreviouslySelectedBackground();
			},
			initPreviouslySelectedMask() {
				if (this.isDesktop) {
					const {
						id: maskId
					} = call_adapter_desktopApi.DesktopApi.getCallMask();
					let foundMask = this.masks.find(mask => mask.id === maskId);
					if (!foundMask) {
						foundMask = Mask.createEmpty();
					}
					this.previouslySelectedMask = foundMask;
					call_adapter_logger.Logger.warn('CallBackground: previously selected mask', this.previouslySelectedMask);
				} else {
					this.previouslySelectedMask = Mask.createEmpty();
				}
				this.selectedMaskId = this.previouslySelectedMask.id;
			},
			initPreviouslySelectedBackground() {
				if (this.isDesktop) {
					const {
						id: backgroundId
					} = call_adapter_desktopApi.DesktopApi.getBackgroundImage();
					const itemsToSearch = [...this.actions, ...this.backgrounds];
					let foundBackground = itemsToSearch.find(item => item.id === backgroundId);
					if (!foundBackground) {
						foundBackground = new Action(Action.type.none);
					}
					this.previouslySelectedBackground = foundBackground;
					call_adapter_logger.Logger.warn('CallBackground: previously selected background', this.previouslySelectedBackground);
				} else {
					this.previouslySelectedBackground = this.resolveWebSelectedItem();
				}
				this.selectedBackgroundId = this.previouslySelectedBackground.id;
			},
			initWebElements() {
				this.getBackgroundService().getWebBackgroundList().then(backgrounds => {
					// An intranet theme is published through CFile, which honours a separate file
					// server, and the composer only accepts portal assets. Such a picture used to
					// reach the gallery and fail silently on click - the highlight went back to what
					// was composing and nothing said why. What cannot be composed is not offered.
					this.defaultBackgrounds = backgrounds.filter(background => call_lib_backgroundBlur.isAllowedBackgroundUrl(background.background)).map(background => {
						return Background.createDefaultFromRest(background);
					});
					this.initActions(false);
					this.initPreviouslySelectedItem();
					this.loadingItems = false;
				}).catch(error => {
					// blur and "no background" are computed on the device and owe nothing to the
					// endpoint, so a failed gallery must not take them down with it
					console.error('CallBackground: could not load the web background list', error);
					this.initActions(false);
					this.initPreviouslySelectedItem();
					this.loadingItems = false;
				});
			},
			// the effect the service applies right now, expressed as an id of a gallery item or an action
			getWebSelectedItemId() {
				const imageId = BX.Call.Hardware.backgroundImageId;
				if (imageId) {
					return imageId;
				}
				return this.webBlurModeToActionType(BX.Call.Hardware.backgroundBlurMode);
			},
			/**
			 * The item the dialog has to be able to go back to. Looking it up in the gallery alone was
			 * not enough: a failed catalogue request - or a picture that has left the catalogue - left
			 * "no background" as the thing Cancel restores, so cancelling switched the effect off
			 * instead of putting the picture back. The service knows what it composes either way.
			 */
			resolveWebSelectedItem() {
				const itemId = this.getWebSelectedItemId();
				const foundItem = [...this.actions, ...this.backgrounds].find(item => item.id === itemId);
				if (foundItem) {
					return foundItem;
				}
				const active = BX.Call.Hardware.backgroundImage;
				if (active?.url) {
					return new Background({
						id: active.id,
						background: active.url,
						preview: active.url,
						title: '',
						isVideo: active.isVideo === true,
						isSupported: true,
						isCustom: false,
						canRemove: false
					});
				}
				return new Action(Action.type.none);
			},
			syncWebSelection() {
				this.selectedBackgroundId = this.getWebSelectedItemId();
			},
			webBlurModeToActionType(blurMode) {
				if (blurMode === call_lib_backgroundBlur.BlurMode.Soft) {
					return Action.type.gaussianBlur;
				}
				if (blurMode === call_lib_backgroundBlur.BlurMode.Hard) {
					return Action.type.blur;
				}
				return Action.type.none;
			},
			webActionToBlurMode(action) {
				if (action.id === Action.type.gaussianBlur) {
					return call_lib_backgroundBlur.BlurMode.Soft;
				}
				if (action.id === Action.type.blur) {
					return call_lib_backgroundBlur.BlurMode.Hard;
				}
				return call_lib_backgroundBlur.BlurMode.Off;
			},
			initActions(uploadActionIsAvailable) {
				this.actions = [new Action(Action.type.none), ...(uploadActionIsAvailable ? [new Action(Action.type.upload)] : []), new Action(Action.type.gaussianBlur), new Action(Action.type.blur)];
			},
			initBackgroundList(restResult) {
				this.defaultBackgrounds = [];
				restResult.backgrounds.default.forEach(background => {
					this.defaultBackgrounds.push(Background.createDefaultFromRest(background));
				});
				this.customBackgrounds = [];
				restResult.backgrounds.custom.forEach(background => {
					this.customBackgrounds.push(Background.createCustomFromRest(background));
				});
			},
			initLimitManager(result) {
				const {
					limits,
					infoHelperParams
				} = result;
				this.limitManager = new LimitManager({
					limits,
					infoHelperUrlTemplate: infoHelperParams.frameUrlTemplate
				});
			},
			initUploader() {
				this.uploadManager = new UploadManager({
					inputNode: this.$refs['uploadInput']
				});
				this.uploadManager.subscribe(UploadManager.event.uploadStart, event => {
					const backgroundsInstance = Background.createCustomFromUploaderEvent(event.getData());
					this.customBackgrounds.unshift(backgroundsInstance);
				});
				this.uploadManager.subscribe(UploadManager.event.uploadProgress, event => {
					const {
						id,
						progress
					} = event.getData();
					const background = this.findCustomBackgroundById(id);
					if (!background) {
						return;
					}
					background.setUploadProgress(progress);
				});
				this.uploadManager.subscribe(UploadManager.event.uploadComplete, event => {
					const {
						id,
						fileResult
					} = event.getData();
					const background = this.findCustomBackgroundById(id);
					if (!background) {
						return;
					}
					background.onUploadComplete(fileResult);
					this.onBackgroundClick(background);
					this.getBackgroundService().commitBackground(background.id);
				});
				this.uploadManager.subscribe(UploadManager.event.uploadError, event => {
					const {
						id
					} = event.getData();
					const background = this.findCustomBackgroundById(id);
					if (!background) {
						return;
					}
					background.setUploadError();
				});
			},
			initMasks(result) {
				const {
					masks
				} = result;
				this.masks.push(Mask.createEmpty());
				masks.forEach(mask => {
					this.masks.push(Mask.createFromRest(mask));
				});
			},
			initMaskLoadEventHandler() {
				if (!this.isDesktop) {
					return;
				}
				this.maskLoadTimeouts = {};
				call_adapter_desktopApi.DesktopApi.setCallMaskLoadHandlers(this.onMaskLoad.bind(this));
			},
			// endregion init
			// region component events
			onActionClick(action) {
				if (this.getLimitManager()?.isLimitedAction(action)) {
					this.getLimitManager().showLimitSlider(LimitManager.limitCode.blur);
					return;
				}
				if (action.isUpload()) {
					this.$refs['uploadInput'].click();
					return;
				}
				this.selectedBackgroundId = action.id;
				if (action.isEmpty()) {
					this.removeCallBackground();
					return;
				}
				this.selectedMaskId = '';
				this.setCallBlur(action);
			},
			onBackgroundClick(background) {
				if (this.getLimitManager()?.isLimitedBackground()) {
					this.getLimitManager().showLimitSlider(LimitManager.limitCode.image);
					return;
				}
				if (!background.isSupported || background.isLoading) {
					return;
				}
				this.selectedBackgroundId = background.id;
				this.selectedMaskId = '';
				this.setCallBackground(background);
			},
			onBackgroundRemove(background) {
				if (background.id === this.selectedBackgroundId) {
					this.selectedBackgroundId = Action.type.none;
					this.removeCallBackground();
				}
				if (background.isLoading) {
					this.uploadManager.cancelUpload(background.id);
				} else {
					this.getBackgroundService().deleteFile(background.id);
				}
				this.customBackgrounds = this.customBackgrounds.filter(element => element.id !== background.id);
			},
			onMaskClick(mask) {
				if (!mask.active) {
					return;
				}
				if (mask.isEmpty()) {
					this.selectedMaskId = mask.id;
					this.removeCallMask();
				}
				this.setCallMask(mask);
			},
			onSaveButtonClick() {
				this.closeWindow();
			},
			onCancelButtonClick() {
				// the button is live while the gallery is still loading, and the initial selection is only
				// recorded once it arrives: with nothing to revert to, cancel just closes
				if (!this.previouslySelectedBackground || !this.previouslySelectedMask) {
					this.closeWindow();
					return;
				}
				const backgroundWasChanged = this.previouslySelectedBackground.id !== this.selectedBackgroundId;
				const maskWasChanged = this.previouslySelectedMask.id !== this.selectedMaskId;
				if (!backgroundWasChanged && !maskWasChanged) {
					this.closeWindow();
					return;
				}
				if (!this.isDesktop) {
					if (!backgroundWasChanged) {
						this.closeWindow();
						return;
					}
					this.revertWebBackground(this.previouslySelectedBackground).then(reverted => {
						// closing here would leave the change that Cancel promised to undo. The dialog
						// stays open on what is actually applied, so the failure is visible and retriable.
						if (reverted === false) {
							this.syncWebSelection();
							return;
						}
						this.closeWindow();
					});
					return;
				}
				let backgroundPromise = Promise.resolve();
				if (backgroundWasChanged) {
					backgroundPromise = this.setCallBackground(this.previouslySelectedBackground);
				}
				backgroundPromise.then(() => {
					if (maskWasChanged && !this.previouslySelectedMask.isEmpty()) {
						this.setCallMask(this.previouslySelectedMask);
						this.isWaitingForMaskToCancel = true;
					} else if (this.previouslySelectedMask.isEmpty()) {
						this.removeCallMask();
						this.closeWindow();
					} else {
						this.closeWindow();
					}
				});
			},
			// an image and a blur are set through different service calls, so the revert follows the type
			// of the item that was selected before the dialog was opened
			revertWebBackground(item) {
				if (item instanceof Background) {
					return this.setCallBackground(item);
				}
				return this.setCallBlur(item);
			},
			closeWindow() {
				if (this.isDesktop) {
					window.close();
					return;
				}
				main_core_events.EventEmitter.emit(call_lib_backgroundBlur.BackgroundDialogEvent.requestClose);
			},
			onListScroll(event) {
				if (event.target.scrollTop === 0) {
					this.listIsScrolled = false;
					return;
				}
				this.listIsScrolled = true;
			},
			onTabChange(newTabId) {
				if (newTabId === TabId.mask && !LimitManager.isMaskFeatureSupportedByDesktopVersion()) {
					LimitManager.showHelpArticle(MASK_HELP_ARTICLE_CODE);
					return;
				}
				this.selectedTab = newTabId;
			},
			onMaskLoad(url) {
				call_adapter_logger.Logger.warn('CallBackground: onMaskLoad', url);
				if (this.isWaitingForMaskToCancel) {
					this.closeWindow();
					return;
				}
				const masksWithoutEmpty = this.masks.filter(mask => !mask.isEmpty());
				const loadedMask = masksWithoutEmpty.find(mask => url.includes(mask.mask));
				call_adapter_logger.Logger.warn('CallBackground: loaded mask', loadedMask);
				if (!loadedMask) {
					return;
				}
				clearTimeout(this.maskLoadTimeouts[loadedMask.id]);
				loadedMask.isLoading = false;
				if (this.lastRequestedMaskId === loadedMask.id) {
					this.selectedMaskId = loadedMask.id;
				}
			},
			// endregion component events
			// region desktop interactions
			onSetCallBackgroundHandle(id, source) {
				return call_adapter_desktopApi.DesktopApi.setCallBackground(id, source).then(id => {
					if (id === 'none' && this.selectedBackgroundId !== 'none') {
						call_adapter_logger.Logger.warn('CallBackground: background settings limit exceeded');
						this.selectedBackgroundId = Action.type.none;
					}
				});
			},
			setCallBackground(backgroundInstance) {
				call_adapter_logger.Logger.warn('CallBackground: trying set background', backgroundInstance);
				if (!this.isDesktop) {
					return BX.Call.Hardware.setBackgroundImage({
						url: backgroundInstance.background,
						id: backgroundInstance.id,
						isVideo: backgroundInstance.isVideo === true
					}).then(applied => {
						// the picture never arrived and the service kept what it was composing. The
						// highlight has to follow it, or an unavailable picture keeps looking chosen and
						// Save closes the dialog as if it had been applied. A click the user has already
						// replaced with another one is left alone - that newer choice owns the selection.
						if (!applied && this.selectedBackgroundId === backgroundInstance.id) {
							this.syncWebSelection();
						}
						return applied;
					});
				}
				return this.onSetCallBackgroundHandle(backgroundInstance.id, backgroundInstance.background);
			},
			setCallBlur(action) {
				call_adapter_logger.Logger.warn('CallBackground: trying set blur', action);
				if (!this.isDesktop) {
					BX.Call.Hardware.backgroundBlurMode = this.webActionToBlurMode(action);

					// a mode switch is synchronous and has nothing to fail at
					return Promise.resolve(true);
				}
				return this.onSetCallBackgroundHandle(action.id, action.background);
			},
			removeCallBackground() {
				if (!this.isDesktop) {
					BX.Call.Hardware.backgroundBlurMode = call_lib_backgroundBlur.BlurMode.Off;
					return Promise.resolve();
				}
				return this.onSetCallBackgroundHandle(Action.type.none, Action.type.none);
			},
			setCallMask(mask) {
				call_adapter_logger.Logger.warn('CallBackground: set mask', mask);
				if (!this.isDesktop) {
					return;
				}
				if (mask.isEmpty()) {
					call_adapter_logger.Logger.warn('CallBackground: empty mask - removing it');
					call_adapter_desktopApi.DesktopApi.setCallMask();
					return;
				}
				this.lastRequestedMaskId = mask.id;
				const MASK_LOAD_STATUS_DELAY = 500;
				this.maskLoadTimeouts[mask.id] = setTimeout(() => {
					mask.isLoading = true;
				}, MASK_LOAD_STATUS_DELAY);
				call_adapter_desktopApi.DesktopApi.setCallMask(mask.id, mask.mask, mask.background);
			},
			removeCallMask() {
				if (!this.isDesktop) {
					return;
				}
				call_adapter_desktopApi.DesktopApi.setCallMask();
			},
			hideLoader() {
				if (!this.isDesktop) {
					return;
				}
				call_adapter_desktopApi.DesktopApi.hideLoader();
			},
			// endregion desktop interactions
			findCustomBackgroundById(id) {
				return this.customBackgrounds.find(element => element.id === id);
			},
			getBackgroundService() {
				if (!this.backgroundService) {
					this.backgroundService = new BackgroundService();
				}
				return this.backgroundService;
			},
			getLimitManager() {
				return this.limitManager;
			},
			loc(phraseCode, replacements = {}) {
				return this.$Bitrix.Loc.getMessage(phraseCode, replacements);
			}
		},
		template: `
		<div :class="{'--desktop': isDesktop}" class="bx-im-call-background__scope bx-im-call-background__container">
			<div v-if="loadingItems" class="bx-im-call-background__loader_container">
				<Loader />
			</div>
			<div v-else class="bx-im-call-background__content">
				<div class="bx-im-call-background__left">
					<VideoPreview />
					<div v-html="descriptionText" class="bx-im-call-background__description"></div>
				</div>
				<div :class="{'--scrolled': listIsScrolled}" class="bx-im-call-background__right">
					<TabPanel v-if="isDesktop" :selectedTab="selectedTab" @tabChange="onTabChange" />
					<div v-if="selectedTab === TabId.background" @scroll="onListScroll" class="bx-im-call-background__list">
						<ActionComponent
							v-for="action in actions"
							:element="action"
							:key="action.id"
							:isSelected="selectedBackgroundId === action.id"
							@click="onActionClick(action)"
						/>
						<BackgroundComponent
							v-for="background in backgrounds"
							:element="background"
							:key="background.id"
							:isSelected="selectedBackgroundId === background.id"
							@click="onBackgroundClick(background)"
							@cancel="onBackgroundRemove(background)"
							@remove="onBackgroundRemove(background)"
						/>
					</div>
					<div v-else-if="selectedTab === TabId.mask" @scroll="onListScroll" class="bx-im-call-background__list">
						<MaskComponent
							v-for="mask in masks"
							:element="mask"
							:key="mask.id"
							:isSelected="selectedMaskId === mask.id"
							@click="onMaskClick(mask)"
						/>
					</div>
				</div>	
			</div>
			<div class="bx-im-call-background__button-panel">
				<button @click="onSaveButtonClick" :class="{'ui-btn-wait ui-btn-disabled': loadingItems}" class="ui-btn ui-btn-success">
					{{ loc('BX_IM_CALL_BG_SAVE') }}
				</button>
				<button @click="onCancelButtonClick" class="ui-btn ui-btn-link">
					{{ loc('BX_IM_CALL_BG_CANCEL') }}
				</button>
			</div>
		</div>
		<div v-if="isDesktop" class="bx-im-call-background__upload-input">
			<input type="file" :accept="uploadTypes" ref="uploadInput"/>
		</div>
	`
	};

	exports.CallBackground = CallBackground;

})(this.BX.Call.Legacy.Component.V2 = this.BX.Call.Legacy.Component.V2 || {}, BX.Vue3, BX.UI, BX, BX.Event, BX.Call.Adapter, BX.Call.Lib, BX.Call.Adapter, BX.Call.Adapter, BX.Call.Legacy.Component, BX, BX.Call.Adapter, BX.UI, BX.Call.Adapter, BX, BX.Call.Adapter, BX.Call.Adapter);
//# sourceMappingURL=call-background.bundle.js.map
