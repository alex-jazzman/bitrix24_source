import {DialoguesMessengerModel, DialoguesModelActions, DialoguesModelMutation} from "../../model/dialogues/src/types";
import {ApplicationModelActions, ApplicationModelMutation} from "../../model/application/src/types";
import {FilesModelActions, FilesModelMutation} from "../../model/files/src/types";
import {MessagesMessengerModel, MessagesModelActions, MessagesModelMutation} from "../../model/messages/src/types/messages";
import {RecentMessengerModel, RecentModelActions, RecentModelActionParams, RecentModelMutation} from "../../model/recent/src/types";
import {UsersModel, UsersModelActions, UsersModelMutation} from "../../model/users/src/types";
import {DraftModelActions, DraftModelMutation} from "../../model/draft/src/types";
import {ReactionsModelActions, ReactionsModelMutation} from "../../model/messages/src/reactions/types";
import {SidebarModelActions, SidebarModelMutation} from "../../model/sidebar/src/types";
import {
	RecentSearchModel,
} from "../../model/recent/src/search/types";
import {QueueModelActions, QueueModelMutation} from "../../model/queue/src/types";
import {PinModelActions, PinModelMutation} from "../../model/messages/src/pin/types";
import {PersonalPinModelActions, PersonalPinModelMutation} from "../../model/messages/src/personal-pin/types";
import {CommentMessengerModel, CommentModelActions, CommentModelMutation} from "../../model/comment/src/types";
import {SidebarFilesModelActions, SidebarFilesModelMutation} from "../../model/sidebar/src/files/types";
import {SidebarLinksModelActions, SidebarLinksModelMutation} from "../../model/sidebar/src/links/types";
import { CollabModelActions, CollabModelMutation } from "../../model/dialogues/src/collab/types";
import { CopilotModelActions, CopilotModelMutation } from "../../model/dialogues/src/copilot/types";
import {CounterModelMutation, CounterModelActions, CounterMessengerModel} from "../../model/counter/src/types";
import { VoteModelActions, VoteModelMutation } from "../../model/messages/src/vote/types";
import {
	AnchorModelActions,
	AnchorModelMutation,
	AnchorMessengerModel,
	AnchorModelActionParams,
} from "../../model/anchor/src/types";
import { TranscriptModelMutation, TranscriptModelActions } from "../../model/files/src/transcript/types";
import { PlaybackModelActions, PlaybackModelMutation } from "../../model/messages/src/playback/types";
import { StickerPackActionParams, StickerPackActions, StickerPackMutation } from "../../model/sticker-pack/src/types";
import { OpenlinesModelActions, OpenlinesModelMutation } from "../../model/dialogues/src/openlines/type";
import {
	RecentFilteredMessengerModel,
	RecentFilteredModelActionParams,
	RecentFilteredModelActions,
	RecentFilteredModelMutation
} from "../../model/recent/src/filter/types";
import {BlockMessengerModelActions, BlockMessengerModelMutation} from "../../model/messages/src/block/types";
import {
	ScheduledMessageModelActions,
	ScheduledMessageModelMutation,
} from "../../model/scheduled-message/src/types";
import { FolderPinModelActions, FolderPinModelMutations } from "../../model/folder-pin/src/types";

export type MessengerStoreActions =
	FilesModelActions
	| ApplicationModelActions
	| DialoguesModelActions
	| MessagesModelActions
	| RecentModelActions
	| UsersModelActions
	| DraftModelActions
	| ReactionsModelActions
	| PlaybackModelActions
	| SidebarModelActions
	| QueueModelActions
	| PinModelActions
	| PersonalPinModelActions
	| CommentModelActions
	| SidebarFilesModelActions
	| SidebarLinksModelActions
	| CollabModelActions
	| CounterModelActions
	| CopilotModelActions
	| VoteModelActions
	| AnchorModelActions
	| TranscriptModelActions
	| OpenlinesModelActions
	| StickerPackActions
	| RecentFilteredModelActions
	| BlockMessengerModelActions
	| ScheduledMessageModelActions
	| FolderPinModelActions

export type MessengerStoreMutation =
	ApplicationModelMutation
	| DialoguesModelMutation
	| FilesModelMutation
	| MessagesModelMutation
	| RecentModelMutation
	| UsersModelMutation
	| DraftModelMutation
	| PlaybackModelMutation
	| ReactionsModelMutation
	| SidebarModelMutation
	| QueueModelMutation
	| PinModelMutation
	| PersonalPinModelMutation
	| CommentModelMutation
	| SidebarFilesModelMutation
	| SidebarLinksModelMutation
	| CollabModelMutation
	| CounterModelMutation
	| CopilotModelMutation
	| VoteModelMutation
	| AnchorModelMutation
	| TranscriptModelMutation
	| OpenlinesModelMutation
	| StickerPackMutation
	| RecentFilteredModelMutation
	| BlockMessengerModelMutation
	| ScheduledMessageModelMutation
	| FolderPinModelMutations

export type AllActionParams =
	StickerPackActionParams
	& AnchorModelActionParams
	& RecentFilteredModelActionParams
	& RecentModelActionParams
;

export type ParamsForAction<T extends MessengerStoreActions> =
	T extends keyof AllActionParams
		? AllActionParams[T]
		: any;

type MessengerCoreStore = {
	dispatch<T extends MessengerStoreActions>(actionName: T, params?: ParamsForAction<T>) : Promise<any>,
	getters: any,
	state: { // use it only for testing!!!
		messagesModel: ReturnType<MessagesMessengerModel['state']>,
		commentModel: ReturnType<CommentMessengerModel['state']>,
		dialoguesModel: ReturnType<DialoguesMessengerModel['state']>,
		recentModel: ReturnType<RecentMessengerModel['state']>
			& { recentFilteredModel: ReturnType<RecentFilteredMessengerModel['state']> }
		,
		usersModel: ReturnType<UsersModel['state']>,
		anchorModel: ReturnType<AnchorMessengerModel['state']>,
		counterModel: ReturnType<CounterMessengerModel['state']>,
	}
}

export class MessengerCoreStoreManager
{
	on(mutationName: MessengerStoreMutation, handler: Function): MessengerCoreStoreManager
	once(mutationName: MessengerStoreMutation, handler: Function): MessengerCoreStoreManager
	off(mutationName: MessengerStoreMutation, handler: Function): MessengerCoreStoreManager
	get isMultiContextMode(): boolean
	get store(): MessengerCoreStore

}
