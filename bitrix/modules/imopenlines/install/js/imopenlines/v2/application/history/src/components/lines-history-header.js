import { SidePanel } from 'main.sidepanel';
import { BIcon, Outline as OutlineIcons } from 'ui.icon-set.api.vue';

import { GetParameter, Path } from 'im.v2.const';
import { ChatAvatar, AvatarSize } from 'im.v2.component.elements.avatar';
import { ChatTitle } from 'im.v2.component.elements.chat-title';
import { Opener } from 'im.v2.lib.opener';

import { VoteHeadDialog } from 'imopenlines.v2.component.vote-head';

import './css/lines-history-header.css';

const ACTION_ICON_SIZE = 24;

// @vue/component
export const LinesHistoryHeader = {
	name: 'LinesHistoryHeader',
	components: { ChatAvatar, ChatTitle, VoteHeadDialog, BIcon },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
		sessionData: {
			type: Object,
			default: null,
		},
	},
	data(): Object
	{
		return {
			showVotePopup: false,
			voteRating: this.sessionData?.sessionVoteHead ?? 0,
			voteComment: this.sessionData?.sessionCommentHead ?? '',
		};
	},
	computed:
	{
		AvatarSize: () => AvatarSize,
		ActionIconSize: () => ACTION_ICON_SIZE,
		JoinIcon: () => OutlineIcons.OPEN_CHAT,
		VoteIcon: () => OutlineIcons.FAVORITE,
		canJoin(): boolean
		{
			return this.sessionData?.canJoin ?? false;
		},
		canVoteAsHead(): boolean
		{
			return this.sessionData?.canVoteAsHead ?? false;
		},
		sessionId(): number
		{
			return this.sessionData?.sessionId ?? 0;
		},
	},
	created()
	{
		this.voteBindElement = null;
	},
	methods:
	{
		onJoinClick()
		{
			const entityId = this.sessionData?.entityId ?? '';
			if (entityId === '')
			{
				return;
			}

			const dialogId = `imol|${entityId}`;
			Opener.openNewTab(`${Path.online}?${GetParameter.openLines}=${encodeURIComponent(dialogId)}`);
			// an argument-less close targets the top slider — the history window itself
			SidePanel.Instance.close();
		},
		onVoteClick()
		{
			this.voteBindElement = this.$refs.voteButton;
			this.showVotePopup = true;
		},
		onCloseVotePopup()
		{
			this.showVotePopup = false;
		},
		onVoteSaved({ rating, comment }: { rating: number, comment: string })
		{
			this.voteRating = rating;
			this.voteComment = comment;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-imol-history-header">
			<div class="bx-imol-history-header__info">
				<ChatAvatar :avatarDialogId="dialogId" :size="AvatarSize.M" />
				<div class="bx-imol-history-header__title">
					<ChatTitle :dialogId="dialogId" :withLeftIcon="false" />
				</div>
			</div>
			<div class="bx-imol-history-header__actions">
				<span
					v-if="canVoteAsHead"
					ref="voteButton"
					class="bx-imol-history-header__action"
					:class="{ '--active': showVotePopup }"
					data-testid="history-header-vote-button"
					:title="loc('IMOL_HISTORY_VOTE_HEAD')"
					@click="onVoteClick"
				>
					<BIcon :name="VoteIcon" :size="ActionIconSize" />
				</span>
				<span
					v-if="canJoin"
					class="bx-imol-history-header__action"
					data-testid="history-header-join-button"
					:title="loc('IMOL_HISTORY_JOIN')"
					@click="onJoinClick"
				>
					<BIcon :name="JoinIcon" :size="ActionIconSize" />
				</span>
			</div>
			<VoteHeadDialog
				v-if="showVotePopup && sessionId > 0"
				:showPopup="showVotePopup"
				:bindElement="voteBindElement"
				:sessionId="sessionId"
				:rating="voteRating"
				:comment="voteComment"
				@close="onCloseVotePopup"
				@saved="onVoteSaved"
			/>
		</div>
	`,
};
