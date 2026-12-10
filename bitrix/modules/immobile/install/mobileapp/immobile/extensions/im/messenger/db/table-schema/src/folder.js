/**
 * @module im/messenger/db/table-schema/src/folder
 */
jn.define('im/messenger/db/table-schema/src/folder', (require, exports, module) => {
	const {
		IntegerField,
		StringField,
		BooleanField,
	} = require('im/messenger/db/schema/field');
	const { FieldDefaultValue } = require('im/messenger/db/const');
	const { Index } = require('im/messenger/db/schema/index');
	const { BaseSchema } = require('im/messenger/db/schema/base-schema');

	class FolderSchema extends BaseSchema
	{
		static id = new IntegerField('id').configurePrimary();
		static parentChatId = new IntegerField('parentChatId')
			.configureDefaultValue(FieldDefaultValue.zeroInteger);
		static type = new StringField('type').configureDefaultValue('personal');
		static code = new StringField('code');
		static title = new StringField('title')
			.configureDefaultValue(FieldDefaultValue.emptyText);
		static sort = new IntegerField('sort')
			.configureDefaultValue(FieldDefaultValue.zeroInteger);
		static recentSection = new StringField('recentSection');
		static description = new StringField('description');
		// The default is the JS literal, not FieldDefaultValue.falseBoolean: the value is put
		// through the field serializer for both the DDL and a missing INSERT key, and the
		// non-empty string '0' serializes back to '1'.
		static hiddenBySystem = new BooleanField('hiddenBySystem')
			.configureDefaultValue(false);
		static hiddenByUser = new BooleanField('hiddenByUser')
			.configureDefaultValue(false);
		// The notification rule of the folder. The default is the same JS literal and for the same
		// reason as the two flags above: a folder of a base written before the column sounds.
		static isMuted = new BooleanField('isMuted')
			.configureDefaultValue(false);

		static getTableName()
		{
			return 'b_im_folder';
		}

		/** @protected */
		static getMap()
		{
			return [
				this.id,
				this.parentChatId,
				this.type,
				this.code,
				this.title,
				this.sort,
				this.recentSection,
				this.description,
				this.hiddenBySystem,
				this.hiddenByUser,
				this.isMuted,
			];
		}

		static getIndexes()
		{
			return [
				new Index([this.parentChatId]),
				new Index([this.sort]),
			];
		}
	}

	module.exports = { FolderSchema };
});
