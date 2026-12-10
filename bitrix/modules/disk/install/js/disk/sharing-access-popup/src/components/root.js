import { Text } from 'main.core';
import { SharingAccessWrapper } from './wrapper';
import { SharingAccessButtons } from './accessibility-selection-buttons';
import { SharingAccessMainSettings } from './main-settings';

// @vue/component
export const RootApp = {
	name: 'SharingAccessRoot',
	components: {
		SharingAccessWrapper,
		SharingAccessButtons,
		SharingAccessMainSettings,
	},
	props: {
		objectId: { type: [Number, String], required: true },
		uniqueCode: { type: String, default: null },
		initialTab: { type: String, default: null },
		initialAccessRights: { type: Object, default: null },
		mode: { type: String, default: 'default' },
		openChatInNewTab: { type: Boolean, default: false },
		closeDialog: { type: Function, required: true },
	},
	data()
	{
		return {
			isPublic: this.initialTab === 'public',
			tabsId: `disk-sharing-access-tabs-${Text.getRandom(8)}`,
		};
	},
	template: `
		<SharingAccessWrapper data-testid="disk-sharing-access-popup">
			<SharingAccessButtons v-model:isPublic="isPublic" :tabsId="tabsId" />
			<SharingAccessMainSettings
				:objectId="objectId"
				:uniqueCode="uniqueCode"
				:initialAccessRights="initialAccessRights"
				:mode="mode"
				:openChatInNewTab="openChatInNewTab"
				:closeDialog="closeDialog"
				:isPublic="isPublic"
				:tabsId="tabsId"
			/>
		</SharingAccessWrapper>
	`,
};
