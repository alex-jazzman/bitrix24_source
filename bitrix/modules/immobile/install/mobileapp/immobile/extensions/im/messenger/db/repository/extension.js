/**
 * @module im/messenger/db/repository
 */
jn.define('im/messenger/db/repository', (require, exports, module) => {
	const { OptionRepository } = require('im/messenger/db/repository/option');
	const { RecentRepository } = require('im/messenger/db/repository/recent');
	const { CounterRepository } = require('im/messenger/db/repository/counter');
	const { DialogRepository } = require('im/messenger/db/repository/dialog');
	const { DialogInternalRepository } = require('im/messenger/db/repository/internal/dialog');
	const { CommentRepository } = require('im/messenger/db/repository/comment');
	const { UserRepository } = require('im/messenger/db/repository/user');
	const { FileRepository } = require('im/messenger/db/repository/file');
	const { MessageRepository } = require('im/messenger/db/repository/message');
	const { TempMessageRepository } = require('im/messenger/db/repository/temp-message');
	const { ReactionRepository } = require('im/messenger/db/repository/reaction');
	const { QueueRepository } = require('im/messenger/db/repository/queue');
	const { SmileRepository } = require('im/messenger/db/repository/smile');
	const { PinMessageRepository } = require('im/messenger/db/repository/pin-message');
	const { PersonalPinMessageRepository } = require('im/messenger/db/repository/personal-pin-message');
	const { CopilotRepository } = require('im/messenger/db/repository/copilot');
	const { SidebarFileRepository } = require('im/messenger/db/repository/sidebar/file');
	const { DraftRepository } = require('im/messenger/db/repository/src/draft');
	const { FolderRepository } = require('im/messenger/db/repository/folder');
	const { FolderPinRepository } = require('im/messenger/db/repository/folder-pin');
	const { ChatCommandRepository } = require('im/messenger/db/repository/chat-command');
	const { VoteRepository } = require('im/messenger/db/repository/vote');
	const { ReadMessageQueueRepository } = require('im/messenger/db/repository/read-message-queue');
	const { TranscriptRepository } = require('im/messenger/db/repository/transcript');
	const { StickerRepository } = require('im/messenger/db/repository/sticker');

	module.exports = {
		OptionRepository,
		RecentRepository,
		CounterRepository,
		DialogRepository,
		DialogInternalRepository,
		CommentRepository,
		UserRepository,
		FileRepository,
		MessageRepository,
		TempMessageRepository,
		ReactionRepository,
		QueueRepository,
		SmileRepository,
		PinMessageRepository,
		PersonalPinMessageRepository,
		CopilotRepository,
		SidebarFileRepository,
		DraftRepository,
		FolderRepository,
		FolderPinRepository,
		ChatCommandRepository,
		VoteRepository,
		ReadMessageQueueRepository,
		TranscriptRepository,
		StickerRepository,
	};
});
