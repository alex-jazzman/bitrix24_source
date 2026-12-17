import { Loc, Type } from 'main.core';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { Utils } from 'im.v2.lib.utils';
import { FooterElementBehavior, type MapBlockType } from 'im.v2.const';
import { type ImModelMessage } from 'im.v2.model';

import { BaseBlock } from '../base/base';
import { openUrl } from '../button/helpers/handle-click';

import './map.css';

const OPEN_KEY = 'Enter';

// @vue/component
export const MapBlock = defineComponent({
	name: 'MapBlock',
	components: { BaseBlock, BIcon } as { BaseBlock: typeof BaseBlock, BIcon: typeof BIcon },
	props: {
		message: {
			type: Object,
			required: true,
		},
		block: {
			type: Object as PropType<MapBlockType>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	computed: {
		OutlineIcons(): typeof OutlineIcons
		{
			return OutlineIcons;
		},
		mapBlock(): MapBlockType
		{
			return this.block;
		},
		hasStatus(): boolean
		{
			return Type.isStringFilled(this.mapBlock.status);
		},
		hasText(): boolean
		{
			return Type.isStringFilled(this.mapBlock.text);
		},
		imageSource(): string
		{
			const isImage = Utils.text.isUrlImageLike(this.mapBlock.imageUrl);
			if (!isImage)
			{
				return '';
			}

			return this.mapBlock.imageUrl;
		},
		hasMarker(): boolean
		{
			return !this.hasStatus && Type.isStringFilled(this.imageSource);
		},
		actionUrl(): string | null
		{
			const action = this.mapBlock.action;
			if (!Type.isPlainObject(action) || action.type !== FooterElementBehavior.linkButton)
			{
				return null;
			}

			return Type.isStringFilled(action.url) ? action.url : null;
		},
		hasAction(): boolean
		{
			return this.actionUrl !== null;
		},
		accessibleName(): string
		{
			if (!this.hasText)
			{
				return Loc.getMessage('IM_MESSAGE_BUILDER_MAP_OPEN_ARIA') ?? '';
			}

			return Loc.getMessage('IM_MESSAGE_BUILDER_MAP_OPEN_WITH_ADDRESS_ARIA', {
				'#ADDRESS#': this.mapBlock.text ?? '',
			}) ?? '';
		},
		imageAlt(): string
		{
			if (this.hasText)
			{
				return this.mapBlock.text ?? '';
			}

			return Loc.getMessage('IM_MESSAGE_BUILDER_MAP_IMAGE_ARIA') ?? '';
		},
		actionListeners(): { click?: () => void, keydown?: (event: KeyboardEvent) => void }
		{
			if (!this.hasAction)
			{
				return {};
			}

			return { click: this.onActionClick, keydown: this.onActionKeydown };
		},
	},
	methods: {
		onActionClick(): void
		{
			if (this.actionUrl === null)
			{
				return;
			}

			openUrl(this.actionUrl, {
				messageId: (this.message as ImModelMessage).id,
				blockId: this.mapBlock.id,
			});
		},
		onActionKeydown(event: KeyboardEvent): void
		{
			if (event.key !== OPEN_KEY)
			{
				return;
			}

			event.preventDefault();
			this.onActionClick();
		},
	},
	template: `
		<BaseBlock
			:message="message"
			:block="block"
			:dialogId="dialogId"
		>
			<div class="bx-im-message-block-map__container" data-testid="im-message-block-map">
				<div
					:class="{ '--clickable': hasAction }"
					:role="hasAction ? 'link' : undefined"
					:tabindex="hasAction ? 0 : undefined"
					:aria-label="hasAction ? accessibleName : undefined"
					class="bx-im-message-block-map__image-container"
					data-testid="im-message-block-map-image-container"
					v-on="actionListeners"
				>
					<img :src="imageSource" :alt="imageAlt" class="bx-im-message-block-map__image">
					<div
						v-if="hasStatus"
						:title="mapBlock.status"
						class="bx-im-message-block-map__location-status --ellipsis"
					>
						{{ mapBlock.status }}
					</div>
					<div v-if="hasMarker" class="bx-im-message-block-map__marker" data-testid="im-message-block-map-marker" />
				</div>
				<div v-if="hasText" class="bx-im-message-block-map__location">
					<BIcon :name="OutlineIcons.LOCATION" class="bx-im-message-block-map__location-icon" />
					<div
						:title="mapBlock.text" 
						class="bx-im-message-block-map__location-text --line-clamp-2"
					>
						{{ mapBlock.text }}
					</div>
				</div>
			</div>
		</BaseBlock>
	`,
});
