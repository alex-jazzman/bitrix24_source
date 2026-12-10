import {ProgressBarManager} from 'call.legacy.component.progressbar';

import {Background} from '../classes/items/background';

import '../css/background-item.css';

// @vue/component
export const BackgroundComponent = {
	props:
	{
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
	data()
	{
		return {
			// a css background-image is fetched whether or not the item is on screen, and the
			// shipped catalogue is about 2 MB of jpeg before the intranet themes are added
			previewVisible: false,
		};
	},
	computed:
	{
		background(): Background
		{
			return this.element;
		},
		containerClasses(): string[]
		{
			const classes = [];

			if (this.isSelected)
			{
				classes.push('--selected');
			}

			if (!this.background.isSupported)
			{
				classes.push('--unsupported');
			}

			if (this.background.isLoading)
			{
				classes.push('--loading');
			}

			return classes;
		},
		imageStyle(): {backgroundImage: string}
		{
			let backgroundImage = '';
			if (this.previewVisible && this.background.preview)
			{
				backgroundImage = `url('${this.background.preview}')`;
			}

			return {backgroundImage};
		}
	},
	watch:
	{
		'background.uploadState.status'()
		{
			this.getProgressBarManager().update();
		},
		'background.uploadState.progress'()
		{
			this.getProgressBarManager().update();
		}
	},
	mounted()
	{
		this.initProgressBar();
		this.observePreview();
	},
	beforeUnmount()
	{
		this.removeProgressBar();
		this.stopObservingPreview();
	},
	methods:
	{
		// The url reaches the browser only once the item has been scrolled to, so the gallery
		// shows its first screen without waiting for previews nobody has looked at yet.
		observePreview()
		{
			if (typeof IntersectionObserver === 'undefined')
			{
				this.previewVisible = true;

				return;
			}

			this.previewObserver = new IntersectionObserver((entries) => {
				if (!entries.some((entry) => entry.isIntersecting))
				{
					return;
				}

				this.previewVisible = true;
				this.stopObservingPreview();
			// a screenful of margin: the picture is on its way before the item is actually seen
			}, {rootMargin: '200px'});

			this.previewObserver.observe(this.$refs['container']);
		},
		stopObservingPreview()
		{
			this.previewObserver?.disconnect();
			this.previewObserver = null;
		},
		initProgressBar()
		{
			if (!this.background.uploadState || this.background.uploadState.progress === 100)
			{
				return;
			}

			this.progressBarManager = new ProgressBarManager({
				container: this.$refs['container'],
				uploadState: this.background.uploadState
			});

			this.progressBarManager.subscribe(ProgressBarManager.event.cancel, () => {
				this.$emit('cancel', this.background);
			});
			this.progressBarManager.subscribe(ProgressBarManager.event.destroy, () => {
				if (this.progressBar)
				{
					this.progressBar = null;
				}
			});

			this.progressBarManager.start();
		},
		removeProgressBar()
		{
			if (!this.progressBarManager)
			{
				return;
			}

			this.progressBarManager.destroy();
		},
		getProgressBarManager(): ProgressBarManager
		{
			return this.progressBarManager;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		}
	},
	template:
	`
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
