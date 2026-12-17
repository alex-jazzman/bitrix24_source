/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, ui_vue3, im_v2_lib_notifier, im_v2_application_core, im_v2_const, im_v2_lib_permission, im_v2_lib_sticker, ui_iconSet_api_vue, im_v2_css_classes, main_core_events) {
	'use strict';

	const FORM_EXTENSION = 'im.v2.component.sticker-pack-form';
	/**
	 * The form of a sticker pack, loaded when it is opened. The form brings the uploader of ui, the
	 * decoding of a WEBM and the drawing of its frame with it - none of which the feed or the picker
	 * needs before the user asks for the form - so the surfaces mount this shell, and the shell fetches
	 * the form itself the moment it is shown.
	 */
	// @vue/component
	const StickerPackForm = {
		name: 'StickerPackForm',
		props: {
			pack: {
				/** @type ImModelStickerPack */
				type: Object,
				default: null
			}
		},
		emits: ['close'],
		data() {
			return {
				form: null
			};
		},
		async created() {
			try {
				const {
					StickerPackForm: form
				} = await main_core.Runtime.loadExtension(FORM_EXTENSION);
				this.form = ui_vue3.markRaw(form);
			} catch (error) {
				// a form that could not be fetched leaves nothing to fill: the surface is told the form is gone
				console.error('StickerPackForm: form extension is not loaded', error);
				im_v2_lib_notifier.Notifier.sticker.onUploadError(main_core.Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
				this.$emit('close');
			}
		},
		template: `
		<component :is="form" v-if="form" :pack="pack" @close="$emit('close')" />
	`
	};

	// @vue/component
	const AddStickerButton = {
		name: 'AddStickerButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			StickerPackForm
		},
		inject: ['disableAutoHide', 'enableAutoHide'],
		props: {
			pack: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				showPackForm: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline
		},
		methods: {
			onUpdatePackClick() {
				this.disableAutoHide();
				this.showPackForm = true;
			},
			onPackFormClose() {
				this.enableAutoHide();
				this.showPackForm = false;
			},
			loc(phraseCode) {
				return this.$Bitrix.Loc.getMessage(phraseCode);
			}
		},
		template: `
		<div role="gridcell" class="bx-im-stickers-add-sticker-button__cell">
			<button
				type="button"
				class="bx-im-stickers-add-sticker-button__container --focus-visible"
				tabindex="-1"
				aria-haspopup="dialog"
				:aria-label="loc('IM_STICKER_PACK_ADD_STICKER_ARIA')"
				data-testid="im-sticker-add-sticker-btn"
				@click="onUpdatePackClick"
				@keydown.enter.prevent="onUpdatePackClick"
				@keydown.space.prevent="onUpdatePackClick"
			>
				<span class="bx-im-stickers-add-sticker-button__button">
					<BIcon :name="OutlineIcons.PLUS_L" :aria-hidden="true" />
				</span>
			</button>
		</div>
		<StickerPackForm v-if="showPackForm" :pack="pack" @close="onPackFormClose" />
	`
	};

	/**
	 * What a sticker is told about its player: it may play once it holds one, and it draws its frame
	 * once the player is taken away.
	 */

	// a sticker waiting for a player or holding one, together with the surface it plays on

	/**
	 * A browser gives out a limited number of media decoders, and WebKit stops playing past sixteen
	 * elements at once: the sixteen are the ceiling of the page, whatever the browser, because a
	 * refusal of a player on our surfaces is final and a sticker refused one draws its frame for good.
	 * The budget is shared by every surface at once rather than split between them - a split would
	 * keep players idle whenever a single surface is open. The surfaces compete for it instead, and
	 * the surface a sticker plays on decides who gives a player up: see PlaybackSurface.
	 */
	const MAX_PLAYING_STICKERS = 16;

	/**
	 * The ceiling is what the browser refuses past, not what the machine plays with ease: a sticker is
	 * up to 512x512 at 30 frames a second, and sixteen of them ask a decoder for some 126 million pixels
	 * a second on top of drawing the page. So the budget of the page is measured by its cores - two
	 * players a core, since a core decodes a couple of such streams without the scrolling paying for
	 * it - and only reaches the ceiling on machines with cores to spare. A page keeps a few players
	 * whatever the machine: fewer would leave the picker itself mostly still.
	 */
	const MIN_PLAYING_STICKERS = 4;
	const PLAYERS_PER_CORE = 2;
	// a browser that does not tell its cores is taken for the common four-core machine
	const FALLBACK_CORES = 4;
	function getPlaybackBudget(cores = navigator.hardwareConcurrency) {
		const knownCores = Number.isInteger(cores) && cores > 0 ? cores : FALLBACK_CORES;
		return Math.min(MAX_PLAYING_STICKERS, Math.max(MIN_PLAYING_STICKERS, knownCores * PLAYERS_PER_CORE));
	}

	/**
	 * Hands out the players of the page. The messenger may show far more animated stickers than the
	 * browser can play at once - the feed, the picker over it, the tab strip of the picker and the form
	 * over them all - so every animated sticker asks here before it plays, and the ones past the budget
	 * draw their frame until a player is free.
	 *
	 * The surface says who gives a player up. Past the budget the player is taken from the surface
	 * standing lowest, and a sticker of a surface below every player held is refused one outright, so
	 * a sticker arriving in the feed leaves an open picker alone. Among stickers of one surface the
	 * newest request wins over the oldest: a sticker that has just come into view is the one the user
	 * is looking at, while the oldest playing one is most likely out of sight by now. A player let go
	 * of goes to the highest surface waiting for one, and there to the sticker that lost its own last,
	 * for the same reason.
	 */
	class PlaybackScheduler {
		#limit;
		// in the order the players were given out
		#playing = [];
		// in the order the players were taken away
		#waiting = [];
		constructor(limit = MAX_PLAYING_STICKERS) {
			this.#limit = limit;
		}

		/**
		 * Gives the sticker a player, taking it away from the oldest sticker of the lowest surface
		 * playing when none is free. Answers false when every player is held above the surface that
		 * asks: the sticker keeps its frame and is left waiting for a player to come back to it.
		 */
		acquire(listener, surface) {
			this.#drop(listener);
			const request = {
				listener,
				surface
			};
			if (this.#playing.length < this.#limit) {
				this.#playing.push(request);
				return true;
			}
			const yielding = this.#lowestPlaying();
			if (yielding.surface > surface) {
				this.#waiting.push(request);
				return false;
			}
			this.#playing = this.#playing.filter(item => item !== yielding);
			this.#waiting.push(yielding);
			yielding.listener.onPlaybackRevoked();
			this.#playing.push(request);
			return true;
		}

		/**
		 * Takes the player of the sticker back, whether it was playing or waiting, and hands a freed
		 * player to the highest surface waiting for one - there, to the sticker that lost its own last.
		 */
		release(listener) {
			const wasPlaying = this.isPlaying(listener);
			this.#drop(listener);
			if (!wasPlaying || this.#waiting.length === 0) {
				return;
			}
			const next = this.#takeNextWaiting();
			this.#playing.push(next);
			next.listener.onPlaybackGranted();
		}
		getLimit() {
			return this.#limit;
		}
		isPlaying(listener) {
			return this.#playing.some(item => item.listener === listener);
		}
		getPlayingCount() {
			return this.#playing.length;
		}
		getWaitingCount() {
			return this.#waiting.length;
		}

		// the oldest sticker of the lowest surface: the one the user is least likely to be looking at
		#lowestPlaying() {
			return this.#playing.reduce((lowest, item) => item.surface < lowest.surface ? item : lowest);
		}

		// the last to have lost its player among the highest surface waiting
		#takeNextWaiting() {
			const next = this.#waiting.reduce((highest, item) => item.surface >= highest.surface ? item : highest);
			this.#waiting = this.#waiting.filter(item => item !== next);
			return next;
		}
		#drop(listener) {
			this.#playing = this.#playing.filter(item => item.listener !== listener);
			this.#waiting = this.#waiting.filter(item => item.listener !== listener);
		}
	}

	// one budget for the whole page: the surfaces share the decoders of one browser on one machine
	const playbackScheduler = new PlaybackScheduler(getPlaybackBudget());

	/**
	 * A player holds the decoder of the file it read even after its element is gone from the markup,
	 * and a browser gives out a limited number of them: an element let go of without this keeps a
	 * decoder the next sticker would have played with. Dropping the source is what gives it back.
	 */
	const releaseVideoElement = video => {
		video.pause();
		video.removeAttribute('src');
		video.load();
	};

	/**
	 * Animated sticker. Plays the WEBM in a loop for as long as it stays mounted and holds a player of
	 * the page, and falls back to the static frame for as long as it draws a file whose playback was
	 * refused - the refusal itself is the only signal we have, since querying codec support says
	 * nothing about transparency support. A player is asked for from the scheduler of the page in the
	 * name of the surface the caller puts the sticker on: past the budget of the page the sticker draws
	 * its frame and waits for a player to come back, and it never takes one from a surface standing
	 * above its own. The size comes from the caller: the element stretches to the container it is
	 * placed in.
	 */
	// @vue/component
	const AnimatedSticker = {
		name: 'AnimatedSticker',
		props: {
			uri: {
				type: String,
				required: true
			},
			frameUri: {
				type: String,
				default: ''
			},
			// where the sticker is drawn: the surfaces of the page compete for its players by this
			surface: {
				type: Number,
				default: im_v2_const.PlaybackSurface.feed
			}
		},
		emits: ['playbackFailed'],
		data() {
			return {
				playbackFailed: false,
				// a whole batch of stickers asks the scheduler before anything is redrawn, so the ones
				// past the budget never draw a video and never create a decoder to give back
				hasPlayer: false
			};
		},
		computed: {
			showsFrame() {
				return this.playbackFailed || !this.hasPlayer;
			}
		},
		watch: {
			// a surface may put another file in the place of the one being played - the tab strip changes
			// the cover of a pack, the enlarged view follows the cursor across the grid. The element is the
			// same one, and a source given to a video resets its playback, so the new file is started anew;
			// a refusal belongs to the file that was refused, so it is not carried over to this one.
			uri() {
				this.playbackFailed = false;
				this.startPlayback();
			}
		},
		created() {
			// the listener is the identity of the sticker at the scheduler; it must not be reactive
			this.playbackListener = {
				onPlaybackGranted: () => this.onPlaybackGranted(),
				onPlaybackRevoked: () => this.onPlaybackRevoked()
			};
		},
		// a player refused here is not a refusal of the sticker: it keeps its frame until the scheduler
		// comes back to it with a player let go of by a surface above
		mounted() {
			this.startPlayback();
		},
		beforeUnmount() {
			playbackScheduler.release(this.playbackListener);
			this.releasePlayer();
		},
		methods: {
			// the player is asked for rather than taken as held: a sticker that gave one up over a refusal
			// holds none, and asking again takes no second one - the scheduler knows the sticker by its
			// listener and gives back the very player it already has
			startPlayback() {
				if (playbackScheduler.acquire(this.playbackListener, this.surface)) {
					this.onPlaybackGranted();
					return;
				}
				this.hasPlayer = false;
			},
			play() {
				this.$refs.video?.play()?.catch(error => this.onPlayRejected(error));
			},
			// there is no element to release once the frame replaced it
			releasePlayer() {
				if (this.$refs.video) {
					releaseVideoElement(this.$refs.video);
				}
			},
			onPlaybackGranted() {
				this.hasPlayer = true;
				this.$nextTick(() => this.play());
			},
			// the player is let go of while its element is still in the markup: a decoder is returned by its source
			onPlaybackRevoked() {
				this.releasePlayer();
				this.hasPlayer = false;
			},
			onPlayRejected(error) {
				// pausing or unmounting a video with a pending play request aborts it - this is not a refusal
				if (error.name === 'AbortError') {
					return;
				}
				this.onPlaybackFailed();
			},
			// a sticker refused a player never asks for one again for this file: the decoder is given back
			// here, while its element is still in the markup, and the player goes back to the page at once
			onPlaybackFailed() {
				if (this.playbackFailed) {
					return;
				}
				this.playbackFailed = true;
				this.releasePlayer();
				playbackScheduler.release(this.playbackListener);
				this.$emit('playbackFailed');
			}
		},
		template: `
		<img
			v-if="showsFrame"
			:src="frameUri"
			class="bx-im-animated-sticker"
			alt=""
			draggable="false"
		/>
		<video
			v-else
			ref="video"
			:src="uri"
			:poster="frameUri"
			class="bx-im-animated-sticker"
			data-testid="im-animated-sticker-video"
			preload="metadata"
			playsinline
			loop
			muted
			@error="onPlaybackFailed"
		></video>
	`
	};

	// @vue/component
	const StickerItem = {
		name: 'StickerItem',
		components: {
			AnimatedSticker,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		inject: {
			stickersObserver: {
				default: null
			}
		},
		props: {
			sticker: {
				type: Object,
				required: true
			},
			// The sticker itself carries no text, so the name comes from the surface around it.
			label: {
				type: String,
				default: ''
			}
		},
		data() {
			return {
				visible: false,
				failed: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			// the pack popup of a sticker message stands level with the picker: both are drawn over the feed
			PlaybackSurface: () => im_v2_const.PlaybackSurface,
			stickerItem() {
				return this.sticker;
			},
			isAnimated() {
				return this.stickerItem.type === im_v2_const.StickerType.webm;
			},
			isPlaying() {
				return this.isAnimated && this.visible && !this.failed;
			},
			frameUri() {
				return this.isAnimated ? this.stickerItem.previewUri : this.stickerItem.uri;
			},
			// an animated sticker may come without a frame, and there is nothing to draw it by until it plays
			hasFrameUri() {
				return main_core.Type.isStringFilled(this.frameUri);
			},
			// A label comes only from the emote popup grid, where the item is a gridcell wrapping the button
			// its roving focus lands on. Without a label there is no grid around it - the pack popup of a
			// sticker message - and the item keeps its plain markup.
			isGridCell() {
				return this.label !== '';
			}
		},
		// unlike the feed and the tab strip, the cell needs no watcher on the type: it is only ever built
		// from a sticker already in the store, and the grid keys it by that very sticker
		mounted() {
			if (this.isAnimated) {
				this.stickersObserver?.observe(this.$el, this.setVisible);
			}
		},
		beforeUnmount() {
			if (this.isAnimated) {
				this.stickersObserver?.unobserve(this.$el);
			}
		},
		methods: {
			setVisible(isVisible) {
				this.visible = isVisible;
			},
			// the cell draws nothing but its frame from now on
			onPlaybackFailed() {
				this.failed = true;
			}
		},
		template: `
		<div
			v-if="isGridCell"
			:data-sticker-id="stickerItem.id"
			:data-sticker-pack-id="stickerItem.packId"
			:data-sticker-pack-type="stickerItem.packType"
			role="gridcell"
			class="bx-im-sticker-item__container"
			data-testid="im-sticker-item"
		>
			<button
				type="button"
				class="bx-im-sticker-item__button --focus-visible"
				tabindex="-1"
				:aria-label="label"
				data-testid="im-sticker-item-btn"
			>
				<AnimatedSticker
					v-if="isPlaying"
					:uri="stickerItem.uri"
					:frameUri="stickerItem.previewUri"
					:surface="PlaybackSurface.picker"
					@playbackFailed="onPlaybackFailed"
				/>
				<img v-else-if="hasFrameUri" :src="frameUri" alt="" loading="lazy" draggable="false" />
				<BIcon v-else :name="OutlineIcons.STICKER" />
			</button>
		</div>
		<div
			v-else
			:data-sticker-id="stickerItem.id"
			:data-sticker-pack-id="stickerItem.packId"
			:data-sticker-pack-type="stickerItem.packType"
			class="bx-im-sticker-item__container --focus-visible"
			data-testid="im-sticker-item"
		>
			<AnimatedSticker
				v-if="isPlaying"
				:uri="stickerItem.uri"
				:frameUri="stickerItem.previewUri"
				:surface="PlaybackSurface.picker"
				@playbackFailed="onPlaybackFailed"
			/>
			<img v-else-if="hasFrameUri" :src="frameUri" alt="" loading="lazy" draggable="false" />
			<BIcon v-else :name="OutlineIcons.STICKER" />
		</div>
	`
	};

	const PLACEHOLDER_ICON_SIZE = 128;

	// @vue/component
	const StickerPreview = {
		name: 'StickerPreview',
		components: {
			AnimatedSticker,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			sticker: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		data() {
			return {
				failed: false
			};
		},
		computed: {
			OutlineIcons: () => ui_iconSet_api_vue.Outline,
			PlaybackSurface: () => im_v2_const.PlaybackSurface,
			PLACEHOLDER_ICON_SIZE: () => PLACEHOLDER_ICON_SIZE,
			stickerItem() {
				return this.sticker;
			},
			isAnimated() {
				return this.stickerItem.type === im_v2_const.StickerType.webm;
			},
			isPlaying() {
				return this.isAnimated && !this.failed;
			},
			frameUri() {
				return this.isAnimated ? this.stickerItem.previewUri : this.stickerItem.uri;
			},
			// an animated sticker may come without a frame, and there is nothing to draw it by until it plays
			hasFrameUri() {
				return main_core.Type.isStringFilled(this.frameUri);
			}
		},
		watch: {
			// the view follows the cursor across the grid, and a refusal belongs to the file that was
			// refused: the sticker moved onto starts with a clean slate
			sticker() {
				this.failed = false;
			}
		},
		mounted() {
			main_core.Event.bind(document, 'mouseup', this.onMouseUp);
			main_core.ZIndexManager.register(this.$refs['preview-overlay']);
			main_core.ZIndexManager.bringToFront(this.$refs['preview-overlay']);
		},
		beforeUnmount() {
			main_core.ZIndexManager.unregister(this.$refs['preview-overlay']);
			main_core.Event.unbind(document, 'mouseup', this.onMouseUp);
		},
		methods: {
			onMouseUp() {
				this.$emit('close');
			},
			// a refusal only turns the view into a frame
			onPlaybackFailed() {
				this.failed = true;
			}
		},
		template: `
		<Teleport to="body">
			<div class="bx-im-sticker-preview__overlay" ref="preview-overlay">
				<div class="bx-im-sticker-preview__container">
					<AnimatedSticker
						v-if="isPlaying"
						:uri="stickerItem.uri"
						:frameUri="stickerItem.previewUri"
						:surface="PlaybackSurface.preview"
						class="bx-im-sticker-preview__image"
						@playbackFailed="onPlaybackFailed"
					/>
					<img
						v-else-if="hasFrameUri"
						:src="frameUri"
						alt=""
						draggable="false"
						class="bx-im-sticker-preview__image"
					/>
					<BIcon
						v-else
						:name="OutlineIcons.STICKER"
						:size="PLACEHOLDER_ICON_SIZE"
						color="var(--ui-color-base-2)"
					/>
				</div>
			</div>
		</Teleport>
	`
	};

	const LONG_PRESS_DELAY = 300;
	const CHECK_INTERVAL = 50;
	const CLICK_SUPPRESSION_UNBIND_DELAY = 500;
	class StickerPreviewManager extends main_core_events.EventEmitter {
		static events = {
			showPreview: 'showPreview',
			hidePreview: 'hidePreview'
		};
		#isPreviewing = false;
		#checkInterval = null;
		#pressTimer = null;
		#lastMoveEvent = null;
		#currentSticker = null;
		#onMouseUpHandler;
		#onMouseMoveHandler;
		#checkUnderCursorHandler;
		static getInstance() {
			if (!this.instance) {
				this.instance = new StickerPreviewManager();
			}
			return this.instance;
		}
		constructor() {
			super();
			this.setEventNamespace('BX.Messenger.v2.StickerPreviewManager');
			this.#onMouseUpHandler = this.#onMouseUp.bind(this);
			this.#onMouseMoveHandler = this.#onMouseMove.bind(this);
			this.#checkUnderCursorHandler = this.#checkUnderCursor.bind(this);
		}
		trackLongPress(event, sticker) {
			if (event.button !== 0) {
				return;
			}
			this.#reset();
			this.#currentSticker = sticker;
			this.#lastMoveEvent = event;
			this.#pressTimer = setTimeout(() => this.#activatePreview(), LONG_PRESS_DELAY);
			main_core.Event.bind(document, 'mouseup', this.#onMouseUpHandler);
			main_core.Event.bind(document, 'mousemove', this.#onMouseMoveHandler);
		}
		cancelLongPressTracking() {
			this.#reset();
		}
		#activatePreview() {
			this.#isPreviewing = true;
			this.emit(StickerPreviewManager.events.showPreview, {
				sticker: this.#currentSticker
			});
			this.#checkInterval = setInterval(this.#checkUnderCursorHandler, CHECK_INTERVAL);
		}
		#onMouseMove(event) {
			if (!this.#isPreviewing) {
				return;
			}
			this.#lastMoveEvent = event;
		}
		#checkUnderCursor() {
			const newSticker = this.#getNewStickerFromMoveEvent();
			if (!newSticker) {
				return;
			}
			this.#currentSticker = newSticker;
			this.emit(StickerPreviewManager.events.showPreview, {
				sticker: this.#currentSticker
			});
		}
		#onMouseUp() {
			if (this.#isPreviewing) {
				this.emit(StickerPreviewManager.events.hidePreview);
				this.#suppressNextClick();
			}
			this.#reset();
		}
		#suppressNextClick() {
			const blockClick = event => {
				event.stopPropagation();
				event.preventDefault();
				event.stopImmediatePropagation();
			};
			main_core.Event.bind(window, 'click', blockClick, {
				capture: true,
				once: true
			});
			// we need to unbind the click listener after some time in case the click event doesn't happen (bug #238345)
			setTimeout(() => {
				main_core.Event.unbind(window, 'click', blockClick, {
					capture: true
				});
			}, CLICK_SUPPRESSION_UNBIND_DELAY);
		}
		#reset() {
			clearTimeout(this.#pressTimer);
			clearInterval(this.#checkInterval);
			this.#pressTimer = null;
			this.#checkInterval = null;
			this.#isPreviewing = false;
			this.#currentSticker = null;
			this.#lastMoveEvent = null;
			main_core.Event.unbind(document, 'mouseup', this.#onMouseUpHandler);
			main_core.Event.unbind(document, 'mousemove', this.#onMouseMoveHandler);
		}
		#getNewStickerFromMoveEvent() {
			if (!this.#lastMoveEvent) {
				return null;
			}
			const {
				clientX,
				clientY
			} = this.#lastMoveEvent;
			const element = document.elementFromPoint(clientX, clientY);
			const container = element?.closest('[data-sticker-id]');
			if (!container) {
				return null;
			}
			const stickerIdentifier = this.#getStickerIdentifier(container);
			if (!stickerIdentifier || this.#isSameSticker(stickerIdentifier)) {
				return null;
			}
			return im_v2_application_core.Core.getStore().getters['stickers/get'](stickerIdentifier);
		}
		#getStickerIdentifier(container) {
			const {
				stickerId,
				stickerPackId,
				stickerPackType
			} = container.dataset;
			if (!stickerId || !stickerPackId || !stickerPackType) {
				return null;
			}
			return {
				id: Number.parseInt(stickerId, 10),
				packId: Number.parseInt(stickerPackId, 10),
				packType: stickerPackType
			};
		}
		#isSameSticker(newSticker) {
			if (!this.#currentSticker || !newSticker) {
				return false;
			}
			return this.#currentSticker.id === newSticker.id && this.#currentSticker.packId === newSticker.packId && this.#currentSticker.packType === newSticker.packType;
		}
	}

	/**
	 * One observer for the whole sticker grid: the picker keeps hundreds of cells in the markup without
	 * virtualisation, so an observer per cell is not an option. A cell registers its own handler when it
	 * appears and drops it when it goes away; the grid disposes of the observer with itself.
	 *
	 * Being on screen is the only thing that lets a cell play, so every observed element has to be one
	 * that plays while it is visible and stops as soon as it is not. On screen means both at once: in
	 * the area of the page and on a page the user is looking at. A page put in the background reports
	 * no intersections of its own, so without the second half a picker left open in a tab switched away
	 * from would keep its cells playing - and its decoders taken - for as long as the user is elsewhere.
	 * A tab coming back gives the players to the cells that are still in the area.
	 *
	 * The area is watched as it is, without a margin around it: the players are counted against one
	 * limit, and a cell past the border of the area would take one of them away from a cell in it. A
	 * scroll jittering on the border recreates the player of the cell there, and that is the price.
	 */
	class VisibleStickersObserver {
		#observer;
		#handlers = new Map();
		// the last word of the browser on the geometry, whatever the page itself is doing
		#inArea = new Set();
		#pageVisibilityHandler;
		constructor() {
			this.#observer = new IntersectionObserver(entries => this.#handleIntersection(entries), {
				threshold: 0
			});
			this.#pageVisibilityHandler = this.#handlePageVisibility.bind(this);
			main_core.Event.bind(document, 'visibilitychange', this.#pageVisibilityHandler);
		}
		observe(element, onVisibilityChange) {
			this.#handlers.set(element, onVisibilityChange);
			this.#observer.observe(element);
		}
		unobserve(element) {
			this.#observer.unobserve(element);
			this.#handlers.delete(element);
			this.#inArea.delete(element);
		}
		destroy() {
			main_core.Event.unbind(document, 'visibilitychange', this.#pageVisibilityHandler);
			this.#observer.disconnect();
			this.#handlers.clear();
			this.#inArea.clear();
		}
		#handleIntersection(entries) {
			entries.forEach(entry => {
				if (entry.isIntersecting) {
					this.#inArea.add(entry.target);
				} else {
					this.#inArea.delete(entry.target);
				}
				this.#notify(entry.target, entry.isIntersecting);
			});
		}

		// only the cells inside the area change hands: the ones outside it are not playing either way
		#handlePageVisibility() {
			this.#inArea.forEach(element => this.#notify(element, true));
		}
		#notify(element, isInArea) {
			this.#handlers.get(element)?.(isInArea && !document.hidden);
		}
	}

	// Fixed grid width: exactly four cells per row, whatever the popup width. The add-sticker cell counts
	// as a member too, so it flows into the last row of stickers instead of starting a row of its own.
	const COLUMNS = 4;
	// @vue/component
	const PackStickers = {
		name: 'PackStickers',
		components: {
			StickerItem,
			AddStickerButton,
			StickerPreview
		},
		inject: {
			disableAutoHide: 'disableAutoHide',
			enableAutoHide: 'enableAutoHide',
			// Provided by a surface that lays the stickers out as a grid: only there does a cell need a name
			// of its own. The pack popup of a sticker message provides nothing.
			buildStickerLabel: {
				default: null
			}
		},
		props: {
			pack: {
				type: Object,
				required: true
			},
			withAddButton: {
				type: Boolean,
				default: true
			}
		},
		emits: ['clickSticker', 'openContextMenuSticker', 'stickerKeydown'],
		provide() {
			this.stickersObserver = new VisibleStickersObserver();
			return {
				stickersObserver: this.stickersObserver
			};
		},
		data() {
			return {
				previewSticker: null
			};
		},
		computed: {
			isRecentPack() {
				return im_v2_lib_sticker.StickerManager.isRecentPack(this.pack);
			},
			recentStickers() {
				return this.$store.getters['stickers/recent/get'];
			},
			stickers() {
				if (this.isRecentPack) {
					return this.recentStickers;
				}
				return this.$store.getters['stickers/getByPack']({
					id: this.pack.id,
					type: this.pack.type
				});
			},
			canAddStickers() {
				if (!im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByUserType(im_v2_const.ActionByUserType.changeStickerPack)) {
					return false;
				}
				if (!this.withAddButton) {
					return false;
				}
				return this.pack.type === im_v2_const.StickerPackType.custom && this.pack.authorId === im_v2_application_core.Core.getUserId();
			},
			// The label provider doubles as the grid gate: with it the stickers are laid out as real rows, and
			// StickerItem reads the same label to become a gridcell.
			isGridContext() {
				return this.buildStickerLabel !== null;
			},
			rows() {
				const cells = this.stickers.map((sticker, index) => {
					return {
						type: 'sticker',
						key: this.getStickerUniqueKey(sticker),
						sticker,
						label: this.getStickerLabel(index)
					};
				});
				if (this.canAddStickers) {
					cells.push({
						type: 'add',
						key: 'add-sticker-button'
					});
				}
				const rows = [];
				for (let index = 0; index < cells.length; index += COLUMNS) {
					rows.push(cells.slice(index, index + COLUMNS));
				}
				return rows;
			}
		},
		beforeUnmount() {
			this.unsubscribeFromPreviewManager();
		},
		// the cells give their observation up on their own, and they do it after their grid is unmounted
		unmounted() {
			this.stickersObserver.destroy();
		},
		methods: {
			getStickerUniqueKey(sticker) {
				return `${sticker.packId}:${sticker.packType}:${sticker.id}`;
			},
			getStickerLabel(index) {
				if (this.buildStickerLabel === null) {
					return '';
				}
				return this.buildStickerLabel(this.pack.name, index + 1);
			},
			onMouseDown(event, sticker) {
				this.subscribeToPreviewManager();
				StickerPreviewManager.getInstance().trackLongPress(event, sticker);
			},
			subscribeToPreviewManager() {
				this.unsubscribeFromPreviewManager();
				const previewManager = StickerPreviewManager.getInstance();
				previewManager.subscribe(StickerPreviewManager.events.showPreview, this.onPreviewShow);
				previewManager.subscribe(StickerPreviewManager.events.hidePreview, this.onPreviewHide);
			},
			unsubscribeFromPreviewManager() {
				const previewManager = StickerPreviewManager.getInstance();
				previewManager.unsubscribe(StickerPreviewManager.events.showPreview, this.onPreviewShow);
				previewManager.unsubscribe(StickerPreviewManager.events.hidePreview, this.onPreviewHide);
			},
			onPreviewShow(event) {
				const {
					sticker
				} = event.getData();
				this.previewSticker = sticker;
				this.disableAutoHide();
			},
			onPreviewHide() {
				this.previewSticker = null;
				this.enableAutoHide();
				this.unsubscribeFromPreviewManager();
			},
			// Keyboard activation goes through the very same event: the surface around the grid decides what
			// picking a sticker means - sending it from the emote popup, opening its menu from a message.
			onClickSticker(event, sticker) {
				this.$emit('clickSticker', {
					event,
					sticker
				});
			},
			// The raw key press, for the same reason: which combination opens the menu of a sticker is known to
			// the surface that owns that menu, not to the grid.
			onStickerKeydown(event, sticker) {
				this.$emit('stickerKeydown', {
					event,
					sticker
				});
			},
			cancelLongPressTracking() {
				StickerPreviewManager.getInstance().cancelLongPressTracking();
			}
		},
		template: `
		<div class="bx-im-pack-stickers__container" data-testid="im-sticker-pack-stickers">
			<template v-if="isGridContext">
				<div
					v-for="(row, rowIndex) in rows"
					:key="rowIndex"
					class="bx-im-pack-stickers__row"
					role="row"
				>
					<template v-for="cell in row" :key="cell.key">
						<StickerItem
							v-if="cell.type === 'sticker'"
							:sticker="cell.sticker"
							:label="cell.label"
							@click="onClickSticker($event, cell.sticker)"
							@mousedown="onMouseDown($event, cell.sticker)"
							@keydown="onStickerKeydown($event, cell.sticker)"
							@contextmenu.prevent="$emit('openContextMenuSticker', { event: $event, sticker: cell.sticker })"
						/>
						<AddStickerButton v-else :pack="pack" />
					</template>
				</div>
			</template>
			<template v-else>
				<StickerItem
					v-for="sticker in stickers"
					:key="getStickerUniqueKey(sticker)"
					:sticker="sticker"
					@click="onClickSticker($event, sticker)"
					@mousedown="onMouseDown($event, sticker)"
					@contextmenu.prevent="$emit('openContextMenuSticker', { event: $event, sticker })"
				/>
				<AddStickerButton v-if="canAddStickers" :pack="pack" />
			</template>
			<StickerPreview
				v-if="previewSticker"
				:sticker="previewSticker"
				@close="cancelLongPressTracking"
			/>
		</div>
	`
	};

	exports.AnimatedSticker = AnimatedSticker;
	exports.MAX_PLAYING_STICKERS = MAX_PLAYING_STICKERS;
	exports.MIN_PLAYING_STICKERS = MIN_PLAYING_STICKERS;
	exports.PackStickers = PackStickers;
	exports.StickerPackForm = StickerPackForm;
	exports.StickerPreview = StickerPreview;
	exports.VisibleStickersObserver = VisibleStickersObserver;
	exports.getPlaybackBudget = getPlaybackBudget;
	exports.playbackScheduler = playbackScheduler;
	exports.releaseVideoElement = releaseVideoElement;

})(this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {}, BX, BX.Vue3, BX.Messenger.v2.Lib, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.UI.IconSet, BX.Messenger.v2.Css, BX.Event);
//# sourceMappingURL=registry.bundle.js.map
