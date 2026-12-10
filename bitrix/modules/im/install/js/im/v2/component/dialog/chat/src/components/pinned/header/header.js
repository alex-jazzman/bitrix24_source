import { HeaderTitle } from './title';
import { HeaderPin } from './header-pin';

import './css/header.css';

import type { ImModelMessage } from 'im.v2.model';

// @vue/component
export const PinnedHeader = {
	name: 'PinnedHeader',
	components:
	{
		HeaderTitle,
		HeaderPin,
	},
	props:
	{
		message: {
			type: Object,
			required: true,
		},
		isPersonalPin: {
			type: Boolean,
			required: true,
		},
		messagePosition: {
			type: Number,
			required: true,
		},
		showUnpinIcon: {
			type: Boolean,
			required: true,
		},
		listPinCounter: {
			type: Number,
			required: true,
		},
		isSingleEntry: {
			type: Boolean,
			required: true,
		},
		isListOpened: {
			type: Boolean,
			required: true,
		},
		isSearchOpened: {
			type: Boolean,
			required: true,
		},
		searchQuery: {
			type: String,
			required: true,
		},
		commonCounter: {
			type: Number,
			required: true,
		},
		personalCounter: {
			type: Number,
			required: true,
		},
		filter: {
			type: String,
			required: true,
		},
		isScrolled: {
			type: Boolean,
			required: true,
		},
		contextDialogId: {
			type: String,
			required: true,
		},
		// Passed on to both halves of the header: while the set of the chat is being read neither the
		// bar nor the panel counts over it.
		isSetComplete: {
			type: Boolean,
			default: true,
		},
	},
	emits: ['toggleList', 'toggleSearch', 'update:searchQuery', 'update:filter', 'messageUnpin', 'messageClick'],
	computed:
	{
		typedMessage(): ImModelMessage
		{
			return this.message;
		},
	},
	template: `
		<div class="bx-im-dialog-chat__pinned_header" data-testid="im-pinned-header">
			<HeaderTitle
				v-if="isListOpened"
				:totalPinCounter="listPinCounter"
				:isSetComplete="isSetComplete"
				:isSearchOpened="isSearchOpened"
				:searchQuery="searchQuery"
				:commonCounter="commonCounter"
				:personalCounter="personalCounter"
				:filter="filter"
				:isScrolled="isScrolled"
				@update:filter="$emit('update:filter', $event)"
				@toggleList="$emit('toggleList')"
				@toggleSearch="$emit('toggleSearch')"
				@update:searchQuery="$emit('update:searchQuery', $event)"
			/>
			<HeaderPin
				v-else
				:message="typedMessage"
				:contextDialogId="contextDialogId"
				:isPersonalPin="isPersonalPin"
				:messagePosition="messagePosition"
				:totalPinCounter="listPinCounter"
				:isSingleEntry="isSingleEntry"
				:showUnpinIcon="showUnpinIcon"
				:isListOpened="isListOpened"
				:isSetComplete="isSetComplete"
				@toggleList="$emit('toggleList')"
				@messageUnpin="$emit('messageUnpin', typedMessage.id)"
				@messageClick="$emit('messageClick', typedMessage.id)"
			/>
		</div>
	`,
};
