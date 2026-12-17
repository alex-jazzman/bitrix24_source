import { markRaw } from 'ui.vue3';
import { TileWidgetComponent, TileWidgetSlot } from 'ui.uploader.tile-widget';

import { Notifier } from 'im.v2.lib.notifier';
import { VisibleStickersObserver } from 'im.v2.component.sticker';

import { Uploader } from '../classes/uploader';
import { UploadButton } from './upload-button/upload-button';
import { TileAnimation } from './tile-animation/tile-animation';

import type { JsonObject } from 'main.core';
import type { RunActionError } from 'im.v2.lib.rest';
import type { TileWidgetOptions } from 'ui.uploader.tile-widget';
import type { UploaderOptions } from 'ui.uploader.core';
import type { StickerUploadState } from '../classes/uploader';

const UploaderWidgetOptions: TileWidgetOptions = {
	readonly: false,
	hideDropArea: false,
	slots: {
		[TileWidgetSlot.BEFORE_DROP_AREA]: markRaw(UploadButton),
		[TileWidgetSlot.ITEM_EXTRA_ACTION]: markRaw(TileAnimation),
	},
};

export const UploaderWidget = {
	name: 'UploaderWidget',
	components: { TileWidgetComponent },
	props: {
		withAnimatedStickers: {
			type: Boolean,
			default: false,
		},
		/** The pack is being saved: the tiles stay as they are until the server has answered for them */
		isSaving: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['uploadedStickers'],
	/**
	 * One observer for all the tiles: the form takes up to fifty files, most of them out of sight
	 * in the slider, and every playing tile is a media player the browser gives out in a limited
	 * number - the more so as the video preview of ui leaks one on every file it looks at.
	 */
	provide(): JsonObject
	{
		this.stickersObserver = new VisibleStickersObserver();

		return { stickersObserver: this.stickersObserver };
	},
	data(): JsonObject
	{
		// the widget reads its options as they change, so they belong to this very form
		return { widgetOptions: { ...UploaderWidgetOptions } };
	},
	computed: {
		uploaderOptions(): UploaderOptions
		{
			return this.uploader.getOptions();
		},
	},
	watch: {
		/**
		 * A tile removed while the save is out would drop an upload the server is writing into the
		 * pack, so the tiles keep still until the answer comes.
		 */
		isSaving(isSaving: boolean)
		{
			this.widgetOptions.readonly = isSaving;
		},
	},
	created()
	{
		this.uploader = new Uploader({ withAnimatedStickers: this.withAnimatedStickers });
		this.uploader.subscribe(Uploader.UPLOAD_EVENT, (event) => {
			const state: StickerUploadState = event.getData();
			this.$emit('uploadedStickers', state);
		});
		// the uploader itself must not know about the notifier: it would drag the application core
		this.uploader.subscribe(Uploader.UPLOAD_ERROR_EVENT, (event) => {
			Notifier.sticker.onUploadError(event.getData().message);
		});
	},
	beforeUnmount()
	{
		// the widget of ui drops every upload it holds when it goes; the ones a save is out with are the server's
		this.uploader.detachLentStickers();
	},
	unmounted()
	{
		this.stickersObserver.destroy();
		this.uploader.destroy();
	},
	methods: {
		// the form learns the refusals from the server, the uploader knows the file behind every uuid
		refuseStickers(refusals: RunActionError[]): void
		{
			this.uploader.refuseStickers(refusals);
		},
		// the files the server took leave the form: they are in the pack now
		acceptStickers(uuids: string[]): void
		{
			this.uploader.acceptStickers(uuids);
		},
		// the files a save sends are the server's until it answers for them
		lendStickers(uuids: string[]): void
		{
			this.uploader.lendStickers(uuids);
		},
		takeBackStickers(uuids: string[]): void
		{
			this.uploader.takeBackStickers(uuids);
		},
	},
	template: `
		<TileWidgetComponent
			:uploaderOptions="uploaderOptions"
			:widgetOptions="widgetOptions"
		/>
	`,
};
