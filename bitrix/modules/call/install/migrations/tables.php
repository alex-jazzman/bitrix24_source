<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_call_session')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TYPE');
	$columns->int('SCHEME');
	$columns->int('INITIATOR_ID');
	$columns->char('IS_PUBLIC', 1)->notNull()->default('N');
	$columns->varchar('PUBLIC_ID', 32);
	$columns->varchar('PROVIDER', 32);
	$columns->varchar('ENTITY_TYPE', 32);
	$columns->varchar('ENTITY_ID', 32);
	$columns->int('PARENT_ID');
	$columns->varchar('PARENT_UUID', 36);
	$columns->varchar('STATE', 50);
	$columns->datetime('START_DATE');
	$columns->datetime('END_DATE');
	$columns->int('CHAT_ID');
	$columns->varchar('LOG_URL', 2000);
	$columns->varchar('UUID', 36);
	$columns->varchar('SECRET_KEY', 10);
	$columns->varchar('ENDPOINT', 255);
	$columns->char('RECORD_AUDIO', 1)->notNull()->default('N');
	$columns->char('AI_ANALYZE', 1)->notNull()->default('N');
	$columns->char('RECORD_DESTROYED', 1)->default('N');
	$table->addUniqueIndex('IX_CALL_PID', ['PUBLIC_ID']);
	$table->addIndex('IX_CALL_ENT_TYPE', ['ENTITY_TYPE', 'ENTITY_ID', 'TYPE', 'PROVIDER', 'END_DATE']);
	$table->addIndex('IX_CALL_CHAT_ID', ['CHAT_ID']);
	$table->addIndex('IX_CALL_UUID', ['UUID']);
	$table->addIndex('IX_CALL_STATE_START', ['STATE', 'START_DATE']);
});

$migration->table('b_call_user')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('CALL_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('STATE', 50);
	$columns->datetime('FIRST_JOINED');
	$columns->datetime('LAST_SEEN');
	$columns->char('IS_MOBILE', 1);
	$columns->char('SHARED_SCREEN', 1);
	$columns->char('RECORDED', 1);
	$table->addPrimaryKeys(['CALL_ID', 'USER_ID']);
	// Mirror of the primary key, for the reverse question - which calls this user took part in.
	$table->addIndex('IX_CALL_USER_USER_CALL', ['USER_ID', 'CALL_ID']);
});

$migration->table('b_call_conference')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('ALIAS_ID')->notNull();
	$columns->text('PASSWORD');
	$columns->text('INVITATION');
	$columns->char('IS_BROADCAST', 1)->notNull()->default('N');
	$columns->datetime('CONFERENCE_START');
	$columns->datetime('CONFERENCE_END');
	$table->addPrimaryKey('ID');
});

$migration->table('b_call_conference_user_role')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('CONFERENCE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('ROLE', 64);
	$table->addPrimaryKeys(['CONFERENCE_ID', 'USER_ID']);
});

$migration->table('b_call_chat_entity')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CHAT_ID')->notNull();
	$columns->int('CALL_TOKEN_VERSION')->notNull();
	$table->addIndex('IX_CALL_CHAT_ID', ['CHAT_ID']);
});

$migration->table('b_call_track')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CALL_ID')->notNull();
	$columns->int('EXTERNAL_TRACK_ID');
	$columns->int('FILE_ID');
	$columns->int('DISK_FILE_ID');
	$columns->datetime('DATE_CREATE')->notNull()->defaultCurrentTimestamp();
	$columns->varchar('TYPE', 50);
	$columns->int('DURATION');
	$columns->text('DOWNLOAD_URL');
	$columns->varchar('FILE_NAME', 100);
	$columns->bigInt('FILE_SIZE');
	$columns->varchar('FILE_MIME_TYPE', 50);
	$columns->char('DOWNLOADED', 1)->notNull()->default('N');
	$columns->varchar('TEMP_PATH', 255);
	$table->addIndex('IX_CALL_TRACK_CALL', ['CALL_ID', 'TYPE']);
	$table->addIndex('IX_CALL_TRACK_ADDED', ['DATE_CREATE']);
	$table->addIndex('IX_CALL_TRACK_EXT', ['EXTERNAL_TRACK_ID']);
});

$migration->table('b_call_ai_task')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CALL_ID')->notNull();
	$columns->int('TRACK_ID');
	$columns->int('OUTCOME_ID');
	$columns->varchar('TYPE', 50);
	$columns->datetime('DATE_CREATE')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('DATE_FINISHED');
	$columns->varchar('STATUS', 32)->notNull();
	$columns->varchar('HASH', 50);
	$columns->varchar('LANGUAGE_ID', 10);
	$columns->varchar('ERROR_CODE', 100);
	$columns->text('ERROR_MESSAGE');
	$table->addIndex('IX_CALL_AI_QUEUE_HASH', ['HASH']);
	$table->addIndex('IX_CALL_AI_QUEUE_CALL', ['CALL_ID']);
	$table->addIndex('IX_CALL_AI_QUEUE_TRACK', ['TRACK_ID']);
	$table->addIndex('IX_CALL_AI_QUEUE_OUTCOME', ['OUTCOME_ID']);
	$table->addIndex('IX_CALL_AI_QUEUE_ADDED', ['DATE_CREATE']);
});

$migration->table('b_call_outcome')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CALL_ID')->notNull();
	$columns->int('TRACK_ID');
	$columns->varchar('TYPE', 50);
	$columns->datetime('DATE_CREATE')->notNull()->defaultCurrentTimestamp();
	$columns->varchar('LANGUAGE_ID', 10);
	$columns->longText('CONTENT');
	$table->addIndex('IX_CALL_OUTCOME_CALL', ['CALL_ID', 'TYPE']);
	$table->addIndex('IX_CALL_OUTCOME_TRACK', ['TRACK_ID']);
	$table->addIndex('IX_CALL_OUTCOME_ADDED', ['DATE_CREATE']);
});

$migration->table('b_call_outcome_property')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('OUTCOME_ID')->notNull();
	$columns->varchar('CODE', 100)->notNull();
	$columns->longText('CONTENT');
	$table->addIndex('IX_CALL_OUTCOME_PROP_OUTCOME', ['OUTCOME_ID']);
	$table->addIndex('IX_CALL_OUTCOME_PROP_TYPE', ['OUTCOME_ID', 'CODE']);
});

// Asked before the journal is created: one that is there already was kept by an uninstall of an earlier
// install, and create() does not look into it. See the option of the journal at the end of the file.
$journalKeptByEarlierInstall = $migration->context()->tableExists('b_call_userlog');

$migration->table('b_call_userlog')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('SOURCE_TYPE', 64)->notNull();
	$columns->int('SOURCE_CALL_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('STATUS', 64)->notNull();
	$columns->datetime('STATUS_TIME')->notNull();
	// Last on purpose: an ALTER can only append, so a portal that got the column by update
	// (dev/updates/26/26.1100.0) has it last too, and the two schemas stay comparable.
	$columns->varchar('DIRECTION', 16);
	// The row of a user in a call, which every event of the call writes.
	$table->addUniqueIndex('UX_SOURCE_USER', ['SOURCE_TYPE', 'SOURCE_CALL_ID', 'USER_ID']);
	// Only this index leads with USER_ID: another (USER_ID, X, ...) would be read past the cursor of a page.
	// The journal of a user in its order, whatever the side or the status.
	$table->addIndex('IX_USER_STATUS_TIME', ['USER_ID', 'STATUS_TIME', 'ID']);
	// A tab of the journal - one side of a user - in its order; also whether a user has rows without a side.
	$table->addIndex('IX_CALL_USERLOG_DIRECTION_USER_TIME', ['DIRECTION', 'USER_ID', 'STATUS_TIME', 'ID']);
	// A status of its own of a user in the order of the journal.
	$table->addIndex('IX_CALL_USERLOG_STATUS_USER_TIME', ['STATUS', 'USER_ID', 'STATUS_TIME', 'ID']);
	// The rows past the term the journal keeps them for.
	$table->addIndex('IX_STATUS_TIME', ['STATUS_TIME']);
});

$migration->table('b_call_userlog_counters')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USERLOG_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$table->addUniqueIndex('UX_USERLOG_USER', ['USERLOG_ID', 'USER_ID']);
	$table->addIndex('IX_USER_ID', ['USER_ID']);
});

// Asked before the search table is created, for the reason the journal is asked above. See the option of the search
// table at the end of the file.
$searchTableKeptByEarlierInstall = $migration->context()->tableExists('b_call_userlog_index');

$migration->table('b_call_userlog_index')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('USERLOG_ID')->notNull();
	$columns->mediumText('SEARCH_CONTENT');
	$columns->varchar('SEARCH_TITLE', 511);
	// Last on purpose, the way DIRECTION is last in b_call_userlog: an ALTER can only append, so a portal that got
	// the column by update has it last too, and the two schemas stay comparable.
	$columns->int('USER_ID');
	$table->addPrimaryKey('USERLOG_ID');
	// The owner of the row, so a search over this table no longer joins the journal to learn whose row it is.
	$table->addIndex('IX_CALL_USERLOG_INDEX_USER', ['USER_ID', 'USERLOG_ID']);
	// Both fulltext indexes below are created on a fresh install. On MySQL, create() over an
	// already-existing table renders no DDL at all - not only for indexes that already exist,
	// but for the whole statement, because the column list itself comes back empty once the
	// table exists (CreateTableBuilder) and the renderer returns before ever reaching the index
	// list (MysqlRenderer::renderCreateTable()). PostgreSQL still renders indexes independently
	// of columns, so there the actual risk is the platform's column-composition dedup not
	// distinguishing fulltext from a regular index on the same column.
	// Reconciling a table an uninstall kept is not the job of this declaration - Table::alter() is a
	// deliberate no-op under ModuleInstall. installDB() reconciles the column and the indexes of the
	// journal b_call_userlog itself, in a migration of its own (installJournalSchema()), and the owner
	// column and index of this table (installSearchSchema()) - both ahead of this file, since on
	// PostgreSQL IX_CALL_USERLOG_DIRECTION_USER_TIME and IX_CALL_USERLOG_INDEX_USER would otherwise
	// name a column a kept table lacks. installJournalSchema() does not read the declaration of the
	// journal: it brings only the column DIRECTION and the indexes of update 26.1100.0, so a later index
	// of the journal is not reconciled there until it is added to that step by hand. The rest of this
	// table and the other tables are reconciled by the site checker (which reads this same declaration)
	// and by the versioned updaters; see call/dev/updates/25/25.1400.0/updater.php, which already
	// backfills IXF_CALL_USERLOG_INDEX_1 for portals that installed before it shipped.
	// SEARCH_CONTENT is read by the first source of the journal search
	// (\Bitrix\Call\Service\CallLog\JournalIndexSearch); SEARCH_TITLE's fulltext twin has no query of its own here.
	$table->addIndex('IX_CALL_USERLOG_INDEX_1', ['SEARCH_TITLE(128)']);
	$table->addFulltextIndex('IXF_CALL_USERLOG_INDEX_1', ['SEARCH_CONTENT']);
	$table->addFulltextIndex('IXF_CALL_USERLOG_INDEX_2', ['SEARCH_TITLE']);
});

// The option is the one the pass \Bitrix\Call\Update\CallUserLogDirectionBackfill declares as OPTION_FILLED.
// It and its states are spelled out as literals because this file is included before the module is
// registered, when no class of the module can be loaded. A journal this install created has no rows
// collected before the column DIRECTION and is declared filled (STATE_FILLED). A journal an uninstall kept
// may come from a version before the column, which had no option: it is declared pending (STATE_PENDING),
// and the pass waits for the column. The call stands after every create(): on an install option()->set()
// writes only once the table b_call_session exists.
// An option the portal already holds is left alone: an uninstall that kept the data kept the option too,
// and a pending state means the journal it kept still has rows without a side. The installer attaches the
// pass again by that state (installJournalDirectionPass()), since the uninstall took its agent away.
if ((string)$migration->option()->get('call', 'call_userlog_direction_filled') === '')
{
	$migration->option()->set('call', 'call_userlog_direction_filled', $journalKeptByEarlierInstall ? 'N' : 'Y');
}

// The option is the one the pass \Bitrix\Call\Update\CallUserLogOwnerBackfill declares as OPTION_FILLED, spelled out
// for the same reason. It is the bookkeeping of the pass and decides only whether the pass is attached: the search
// chooses its shape by the rows of the table, not by this option. A search table this install created has no rows
// indexed before the column USER_ID and is declared filled, so no pass is attached. A search table an uninstall kept
// may come from a version before the column: it is declared pending, and the installer attaches the pass
// (installSearchOwnerPass()). An option the portal already holds is left alone, as the one of the journal is.
if ((string)$migration->option()->get('call', 'call_userlog_index_owner_filled') === '')
{
	$migration->option()->set('call', 'call_userlog_index_owner_filled', $searchTableKeptByEarlierInstall ? 'N' : 'Y');
}

