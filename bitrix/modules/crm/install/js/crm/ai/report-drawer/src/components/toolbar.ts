import { defineComponent, type PropType } from 'ui.vue3';
import { Type } from 'main.core';

import { Anchor } from './elements/anchor';
import { InfoButton } from './elements/info-button';
import { AiDrawerPlayer, type PlaybackRequest } from './elements/ai-drawer-player';

import {
	type AnchorData,
	type CallRecordData,
	type InfoPopupData,
} from '../types';

export const Toolbar = defineComponent({
	name: 'ReportToolbar',

	components: {
		Anchor,
		InfoButton,
		AiDrawerPlayer,
	},

	props: {
		anchors: {
			type: Array<AnchorData>,
			required: true,
		},
		activeAnchorBlockId: {
			type: String,
			default: null,
		},
		record: {
			type: Object as PropType<CallRecordData>,
			default: undefined,
		},
		playbackRequest: {
			type: Object as PropType<PlaybackRequest>,
			default: null,
		},
		infoPopup: {
			type: Object as PropType<InfoPopupData>,
			default: undefined,
		},
	},

	emits: ['anchorActivated'],

	computed: {
		hasRecord(): boolean
		{
			return !Type.isNil(this.record);
		},
		hasInfoPopup(): boolean
		{
			return !Type.isNil(this.infoPopup);
		},
	},

	methods: {
		handleAnchorActivated(blockId: string): void
		{
			this.$emit('anchorActivated', blockId);
		},
	},

	template: `
		<div class="crm-ai-report-drawer__toolbar" data-testid="crm-ai-report-drawer-toolbar">
			<div class="crm-ai-report-drawer__toolbar-left">
				<AiDrawerPlayer v-if="hasRecord" :recordData="record" :playbackRequest="playbackRequest" />
				<InfoButton v-if="hasInfoPopup" :infoPopupData="infoPopup" />
			</div>
			<span class="crm-ai-report-drawer__anchors">
				<Anchor
					v-for="anchor in anchors"
					:key="anchor.blockId"
					:blockId="anchor.blockId"
					:text="anchor.text"
					:isActive="anchor.blockId === activeAnchorBlockId"
					@activated="handleAnchorActivated"
				/>
			</span>
		</div>
	`,
});
