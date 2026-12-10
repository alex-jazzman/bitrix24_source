/* eslint-disable */
declare namespace BX.Messenger.v2.Lib {
	const ReactionManager: {
		toggleReaction(messageId: number, reaction: string): void;
		canSetReactions(messageId: number): boolean;
	};
}
