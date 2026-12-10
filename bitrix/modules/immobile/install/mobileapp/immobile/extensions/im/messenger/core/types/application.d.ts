declare interface MessengerCoreInitializeOptions {
	localStorage: {
		enable: boolean,
		readOnly: boolean,
	},
}

declare type MessengerCoreRepository = {
	option: OptionRepository,
	recent: RecentRepository,
	dialog: DialogRepository,
	file: FileRepository,
	user: UserRepository,
	message: MessageRepository,
	tempMessage: TempMessageRepository,
	reaction: ReactionRepository,
	queue: QueueRepository,
	smile: SmileRepository,
	pinMessage: PinMessageRepository,
	personalPinMessage: PersonalPinMessageRepository,
	copilot?: CopilotRepository,
	draft?: DraftRepository,
	comment: CommentRepository,
	vote: VoteRepository,
	readMessageQueue: ReadMessageQueueRepository,
	transcript: TranscriptRepository,
	sticker: StickerRepository,
	counter: CounterRepository,
	folder: FolderRepository,
	folderPin: FolderPinRepository,
}
