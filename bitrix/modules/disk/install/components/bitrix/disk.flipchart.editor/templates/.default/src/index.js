import WebSDK from './flip-board-sdk/src/lib/flip-board-sdk';
import Board from './board.js';
import MentionMembers from './mention-members';
import { shareInChat } from './share-in-chat';

const SDK = WebSDK;

export {
	Board,
	MentionMembers,
	SDK,
	shareInChat,
};
