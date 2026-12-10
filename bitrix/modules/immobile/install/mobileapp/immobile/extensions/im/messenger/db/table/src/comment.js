/**
 * @module im/messenger/db/table/comment
 */
jn.define('im/messenger/db/table/comment', (require, exports, module) => {
	const {
		Table,
		FieldType,
		FieldDefaultValue,
	} = require('im/messenger/db/table/table');

	class CommentTable extends Table
	{
		getName()
		{
			return 'b_im_comment';
		}

		getPrimaryKey()
		{
			return 'commentChatId';
		}

		getFields()
		{
			return [
				{ name: 'commentChatId', type: FieldType.integer, unique: true, index: true },
				{ name: 'parentMessageId', type: FieldType.integer, index: true },
				// indexed: the relation is looked up by the parent chat on every opening of a chat
				// that hosts discussions, and that is any chat with threads and not the channels alone
				{ name: 'parentChatId', type: FieldType.integer, index: true },
				// no default value on purpose: neither the legacy count nor the author list is read
				// as a number, so an empty column of a migrated row stays "no data yet"
				{ name: 'messageCount', type: FieldType.integer },
				// the number the plate shows; messageCount stays beside it as the legacy value and
				// keeps counting the replies already deleted, so the two are not interchangeable.
				// The default is a null and not a zero: a zero is a real answer of the server, while
				// the null says the number is unknown. Declaring it also keeps the native add() from
				// putting an empty string of its own into an integer column.
				{ name: 'replyCount', type: FieldType.integer, defaultValue: FieldDefaultValue.null },
				{ name: 'lastUserIds', type: FieldType.array },
				{ name: 'isUserSubscribed', type: FieldType.boolean, defaultValue: false },
			];
		}
	}

	module.exports = {
		CommentTable,
	};
});
