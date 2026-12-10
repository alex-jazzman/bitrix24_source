/**
 * @module im/messenger/lib/chat-search/src/message-search-item
 */
jn.define('im/messenger/lib/chat-search/src/message-search-item', (require, exports, module) => {
	const { Type } = require('type');
	const { Color } = require('tokens');
	const { BBCodeParser } = require('bbcode/parser');
	const { ChatSearchSelectorSection } = require('im/messenger/const');
	const { ChatAvatar } = require('im/messenger/lib/element/chat-avatar');
	const { DateFormatter } = require('im/messenger/lib/date-formatter');
	const { Feature } = require('im/messenger/lib/feature');

	const PRIVATE_CHAT_TYPE = 'private';
	const TITLE_SEPARATOR = ' · ';
	const ZERO_WIDTH_SPACE = '\u200B';

	const bbCodeParser = new BBCodeParser();

	class MessageSearchItem
	{
		/**
		 * @param {MessageSearchRow} row
		 * @return {object}
		 */
		static toListItem(row)
		{
			const avatar = ChatAvatar.createFromDialogId(String(row.author.id));
			const item = {
				id: `message/${row.messageId}`,
				title: MessageSearchItem.#getTitle(row),
				subtitle: MessageSearchItem.#getSubtitle(row.snippet),
				displayedDate: DateFormatter.getRecentFormat(new Date(row.date)),
				sectionCode: ChatSearchSelectorSection.messages,
				params: MessageSearchItem.#getParams(row),
			};

			if (Feature.isChatRecentItemTypeInSearchOverlayAvailable)
			{
				item.type = 'chat.recent';
				item.avatar = avatar.getRecentItemAvatarProps({ useNotes: false });

				return item;
			}

			item.type = 'info';
			item.avatar = avatar.getRecentSearchItemAvatarProps();
			/** @deprecated use to avatar {AvatarDetail} */
			item.imageUrl = avatar.getAvatarUrl();
			item.useLetterImage = true;

			return item;
		}

		/**
		 * @param {MessageSearchRow} row
		 * @return {string}
		 */
		static #getTitle(row)
		{
			const { author, chat } = row;

			if (chat.type === PRIVATE_CHAT_TYPE || !Type.isStringFilled(chat.title))
			{
				return author.name;
			}

			return `${author.name}${TITLE_SEPARATOR}${chat.title}`;
		}

		/**
		 * The server marks the matches, the client only wraps them: no cropping, no searching
		 * for the query in the text.
		 *
		 * @param {Array<MessageSearchSnippetSegment>} snippet
		 * @return {string}
		 */
		static #getSubtitle(snippet)
		{
			if (!Type.isArrayFilled(snippet))
			{
				return '';
			}

			const withBbCode = Feature.isChatDialogListSupportsSubtitleBbCodes;
			const highlightColor = Color.accentMainPrimaryalt.toHex();

			return snippet
				.map((segment) => {
					const text = MessageSearchItem.#toPlainText(segment.text);

					if (!withBbCode)
					{
						return text;
					}

					const safeText = MessageSearchItem.#defangBbCode(text);

					return segment.highlighted
						? `[color="${highlightColor}"]${safeText}[/color]`
						: safeText
					;
				})
				.join('')
			;
		}

		/**
		 * BB-like sequences of the message must not reach the native subtitle as markup.
		 *
		 * @param {string} text
		 * @return {string}
		 */
		static #toPlainText(text)
		{
			return bbCodeParser.parse(text).toPlainText();
		}

		/**
		 * The parser drops only well-formed pairs of the tags it knows: a lone [/color] and an
		 * unknown [foo] live through it. The text belongs to the author of the message, so a
		 * zero-width space after every bracket left keeps it from closing the highlight wrapper
		 * of the row or opening markup of its own. Same defanging as the nested source name of
		 * a recent item.
		 *
		 * @param {string} text
		 * @return {string}
		 */
		static #defangBbCode(text)
		{
			return text.replaceAll('[', `[${ZERO_WIDTH_SPACE}`);
		}

		/**
		 * params.id is left out on purpose: onSearchItemSelected() reads it as a dialogId
		 * of a found chat and would report the analytics position of a foreign row.
		 *
		 * @param {MessageSearchRow} row
		 * @return {object}
		 */
		static #getParams(row)
		{
			const params = {
				messageId: row.messageId,
				dialogId: row.dialogId,
				chatType: row.chat.type,
			};

			if (!row.parent)
			{
				return params;
			}

			params.parentChatId = row.parent.chatId;
			params.parentDialogId = row.parent.dialogId;
			params.parentTitle = row.parent.title;
			params.postId = row.parent.postId;

			return params;
		}
	}

	module.exports = { MessageSearchItem };
});
