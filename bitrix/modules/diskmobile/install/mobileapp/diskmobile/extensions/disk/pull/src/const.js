/**
 * @module disk/pull/src/const
 */
jn.define('disk/pull/src/const', (require, exports, module) => {
	const Command = {
		OBJECT_ADDED: 'objectAdded',
		OBJECT_RENAMED: 'objectRenamed',
		CONTENT_UPDATED: 'contentUpdated',
		OBJECT_MARK_DELETED: 'objectMarkDeleted',
		NEW_RECENTS_FILE: 'newRecentsFile',
		RECENT_FILE_MOVED: 'recentFileMoved',
	};

	const ObjectType = {
		FOLDER: 2,
		FILE: 3,
	};

	const UnifiedLinkPullStrategy = {
		RELOAD_LIST: 'reloadList',
		UPDATE_ROW: 'updateRow',
		DEFAULT: 'default',
	};

	module.exports = { Command, ObjectType, UnifiedLinkPullStrategy };
});
