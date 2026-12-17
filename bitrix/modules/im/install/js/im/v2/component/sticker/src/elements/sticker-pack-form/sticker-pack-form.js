import { Loc, Runtime } from 'main.core';
import { markRaw } from 'ui.vue3';

import { Notifier } from 'im.v2.lib.notifier';

import type { JsonObject } from 'main.core';

const FORM_EXTENSION = 'im.v2.component.sticker-pack-form';

type FormExtension = {
	StickerPackForm: Object,
};

/**
 * The form of a sticker pack, loaded when it is opened. The form brings the uploader of ui, the
 * decoding of a WEBM and the drawing of its frame with it - none of which the feed or the picker
 * needs before the user asks for the form - so the surfaces mount this shell, and the shell fetches
 * the form itself the moment it is shown.
 */
// @vue/component
export const StickerPackForm = {
	name: 'StickerPackForm',
	props: {
		pack: {
			/** @type ImModelStickerPack */
			type: Object,
			default: null,
		},
	},
	emits: ['close'],
	data(): JsonObject
	{
		return {
			form: null,
		};
	},
	async created()
	{
		try
		{
			const { StickerPackForm: form }: FormExtension = await Runtime.loadExtension(FORM_EXTENSION);
			this.form = markRaw(form);
		}
		catch (error)
		{
			// a form that could not be fetched leaves nothing to fill: the surface is told the form is gone
			console.error('StickerPackForm: form extension is not loaded', error);
			Notifier.sticker.onUploadError(Loc.getMessage('IM_NOTIFIER_DEFAULT_ERROR'));
			this.$emit('close');
		}
	},
	template: `
		<component :is="form" v-if="form" :pack="pack" @close="$emit('close')" />
	`,
};
