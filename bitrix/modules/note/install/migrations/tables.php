<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_note_collection')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255)->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->int('POSITION')->notNull()->default('0');
	$columns->int('POLICY_LEVEL')->notNull()->default('0');
	$columns->char('IS_ARCHIVED', 1)->notNull()->default('N');
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->int('UPDATED_BY')->notNull();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('TRASHED_AT');
	$columns->int('TRASHED_BY');
	// Moment the destruction of the base for good began. Written before the first chunk of documents
	// is destroyed and cleared only together with the row itself: a purge cut short by the time
	// budget leaves a base part of whose documents is already gone, and such a base is not restored.
	$columns->datetime('PURGE_STARTED_AT');
	// One emoji of the base; NULL means none. 128 holds the widest accepted value: at most twelve code
	// points, each a ten-character :hex: shortcode once a 4-byte one is encoded.
	$columns->varchar('EMOJI', 128);
	// Every list of knowledge bases filters by both states at once, so one index serves them both.
	$table->addIndex('ix_note_collection_sort', ['TRASHED_AT', 'IS_ARCHIVED', 'POSITION', 'ID']);
});

$migration->table('b_note_document')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('COLLECTION_ID')->notNull();
	$columns->int('PARENT_ID');
	$columns->varchar('TITLE', 255)->notNull();
	$columns->mediumText('MARKDOWN')->notNull();
	$columns->mediumText('YJS_STATE');
	$columns->varchar('CONTENT_FORMAT', 5)->notNull()->default('yjs');
	$columns->int('POSITION')->notNull()->default('0');
	$columns->char('IS_ARCHIVED', 1)->notNull()->default('N');
	// The collection's "About the knowledge base" description: one main document per collection,
	// kept out of the document tree (PARENT_ID is always NULL).
	$columns->char('IS_MAIN', 1)->notNull()->default('N');
	$columns->datetime('ARCHIVED_AT');
	$columns->int('ARCHIVED_BY');
	$columns->int('CREATED_BY')->notNull();
	$columns->int('UPDATED_BY')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp();
	// Moment the MARKDOWN projection was built. Distinct from UPDATED_AT, which structural
	// operations (archive/move) also bump. Nullable, no backfill: an old row's projection predates
	// this column, so NULL reads as "projection age unknown". No DB default: writers set it explicitly.
	$columns->datetime('CONTENT_UPDATED_AT');
	// Internal cursor: id of the last patch folded into the projection (meaningful for yjs only).
	// bigint, not int: the value is an id from b_note_document_updates, and the forward-only guard makes
	// a truncated cursor permanent - once a value above every real patch id is stored, no later
	// projection write is ever accepted and MARKDOWN freezes. The journal is still int; when it grows to
	// bigint this column must already be wide enough to hold what it stores.
	$columns->bigInt('MATERIALIZED_UPTO_ID');
	// Dirty flag "derived projections (search, links) need a rebuild". The freshness agent
	// drains 'Y'. Old rows default to 'N' — prior compactions already indexed them.
	$columns->char('IS_DERIVED_STALE', 1)->notNull()->default('N');
	// One emoji of the document; NULL means none. 128 holds the widest accepted value: at most twelve
	// code points, each a ten-character :hex: shortcode once a 4-byte one is encoded.
	$columns->varchar('EMOJI', 128);
	// 'Y' while the title is still the server default given on creation from the UI ("Untitled");
	// cleared by any title change. Old rows default to 'N', no backfill.
	$columns->char('IS_TITLE_DEFAULT', 1)->notNull()->default('N');
	$table->addIndex('IX_NOTE_DOC_BRANCH', ['COLLECTION_ID', 'PARENT_ID', 'IS_ARCHIVED', 'POSITION', 'ID']);
	$table->addIndex('IX_NOTE_DOC_BRANCH_REORDER', ['COLLECTION_ID', 'PARENT_ID', 'POSITION']);
	$table->addIndex('IX_NOTE_DOC_ARCHIVE', ['IS_ARCHIVED', 'ARCHIVED_AT', 'ID']);
	// Plain btree; pgsql varchar_pattern_ops converged by updater (task 715284).
	$table->addIndex('IX_NOTE_DOC_TITLE', ['IS_ARCHIVED', 'TITLE']);
	// Load-bearing for the stream of documents of the bases a reader holds:
	// COLLECTION_ID IN (...) AND IS_MAIN = 'N' ordered by (COLLECTION_ID DESC, ID DESC), where the
	// primary key suffix of the index gives the ID order for free. The drop planned for a later
	// release is cancelled: IX_NOTE_DOCUMENT_STATE_BRANCH does not replace it, it starts with
	// (COLLECTION_ID, IS_MAIN, IS_ARCHIVED) and so has no ID order across states.
	$table->addIndex('IX_NOTE_DOC_MAIN', ['COLLECTION_ID', 'IS_MAIN']);
	// Section page of the archive: covers the whole selection before the parent join -
	// equalities (collection, main, state), then the sort key, then PARENT_ID as payload. Without
	// PARENT_ID in the index the root predicate reads a row per scanned key.
	$table->addIndex('IX_NOTE_DOCUMENT_STATE_BRANCH', ['COLLECTION_ID', 'IS_MAIN', 'IS_ARCHIVED', 'ARCHIVED_AT', 'ID', 'PARENT_ID']);
	// Dirty-queue scan for the freshness agent: WHERE IS_DERIVED_STALE='Y' ... ORDER BY ID.
	$table->addIndex('IX_NOTE_DOC_DERIVED_STALE', ['IS_DERIVED_STALE', 'ID']);
	// Serves the two by-author reads of the annual summary: documents a user created within the
	// period, and the reads other employees left on them. CREATED_AT is deliberately left out - one
	// author owns tens to hundreds of documents, so filtering those by date afterwards is cheaper
	// than carrying a third column, and the reads query needs no date on this table at all. Both
	// columns are immutable after insert, so the update-heavy document path never touches this index.
	$table->addIndex('IX_NOTE_DOC_AUTHOR', ['CREATED_BY', 'IS_MAIN']);
	// Flat "My articles" page of one knowledge base: the equalities of the tab query (collection,
	// author, state, main), then its sort key and keyset cursor. Without it the page scans the whole
	// live slice of the base and sorts it - the recycle bin is excluded by a filter placed after the
	// LEFT JOIN, so the join runs on every scanned row.
	$table->addIndex(
		'IX_NOTE_DOCUMENT_AUTHOR_BRANCH',
		['COLLECTION_ID', 'CREATED_BY', 'IS_ARCHIVED', 'IS_MAIN', 'POSITION', 'ID'],
	);
});

$migration->table('b_note_template')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	// The rights of a template live here, not in b_note_document_access: the owner edits it, a public one
	// is read by everybody.
	$columns->int('OWNER_ID')->notNull();
	$columns->char('IS_PUBLIC', 1)->notNull()->default('N');
	$columns->varchar('SOURCE_TITLE', 255)->notNull();
	$columns->varchar('DESCRIPTION', 1000)->notNull()->default('');
	// The opening lines of the text as plain text: the preview of a card in the window of templates.
	$columns->varchar('EXCERPT', 1000)->notNull()->default('');
	$columns->datetime('EDITED_AT');
	// The last save of the template document, the order of the lists of the window of templates.
	$columns->datetime('UPDATED_AT')->notNull();
	$table->addPrimaryKey('DOCUMENT_ID');
	$table->addIndex('IX_NOTE_TEMPLATE_OWNER', ['OWNER_ID', 'UPDATED_AT', 'DOCUMENT_ID']);
	$table->addIndex('IX_NOTE_TEMPLATE_PUBLIC', ['IS_PUBLIC', 'UPDATED_AT', 'DOCUMENT_ID']);
	$table->addIndex('IX_NOTE_TEMPLATE_UPDATED', ['UPDATED_AT', 'DOCUMENT_ID']);
});

$migration->table('b_note_document_file')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->int('FILE_ID')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKeys(['DOCUMENT_ID', 'FILE_ID']);
	$table->addUniqueIndex('IX_NOTE_DOC_FILE_UNIQ_FILE', ['FILE_ID']);
});

$migration->table('b_note_role')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('NAME', 250)->notNull();
	$table->addPrimaryKey('ID');
});

$migration->table('b_note_role_relation')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('ROLE_ID')->unsigned()->notNull();
	$columns->varchar('RELATION', 8)->notNull()->default('');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_NOTE_ROLE_REL', ['ROLE_ID', 'RELATION']);
});

$migration->table('b_note_permission')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('ROLE_ID')->unsigned()->notNull();
	$columns->varchar('PERMISSION_ID', 32)->notNull()->default('0');
	$columns->int('VALUE')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_NOTE_PERM', ['ROLE_ID', 'PERMISSION_ID', 'VALUE']);
});

$migration->table('b_note_collection_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('COLLECTION_ID')->notNull();
	$columns->varchar('SUBJECT_CODE', 50)->notNull();
	$columns->int('LEVEL')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addUniqueIndex('IX_NOTE_COLLECTION_ACCESS_UNIQ', ['COLLECTION_ID', 'SUBJECT_CODE']);
	$table->addIndex('IX_NOTE_COLL_ACCESS_SUBJECT', ['SUBJECT_CODE', 'COLLECTION_ID', 'LEVEL']);
});

$migration->table('b_note_document_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->varchar('SUBJECT_CODE', 50)->notNull();
	$columns->int('LEVEL')->notNull();
	// Inheritance source; 0 is the sentinel for an explicit (non-inherited) grant. NOT NULL because
	// NULL counts as distinct in a unique index on both MySQL and PostgreSQL and would break row uniqueness.
	$columns->int('SOURCE_DOCUMENT_ID')->notNull()->default('0');
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	// Source-aware unique (fresh install). Upgraded portals converge to the same name via the
	// updater, which drops the legacy 2-column IX_NOTE_DOCUMENT_ACCESS_UNIQ and adds this one.
	$table->addUniqueIndex('IX_NOTE_DOC_ACCESS_SRC_UNIQ', ['DOCUMENT_ID', 'SUBJECT_CODE', 'SOURCE_DOCUMENT_ID']);
	$table->addIndex('IX_NOTE_DOC_ACCESS_SUBJECT', ['SUBJECT_CODE', 'DOCUMENT_ID', 'LEVEL']);
	$table->addIndex('IX_NOTE_DOC_ACCESS_SOURCE', ['SOURCE_DOCUMENT_ID', 'DOCUMENT_ID']);
	// Own grants of a subject: explicit grants (SOURCE_DOCUMENT_ID = 0) newest first by CREATED_AT, and
	// the distinct roots of the subtrees granted to it, without reading the inherited rows below them.
	$table->addIndex(
		'IX_NOTE_DOCUMENT_ACCESS_OWN',
		['SUBJECT_CODE', 'SOURCE_DOCUMENT_ID', 'CREATED_AT', 'DOCUMENT_ID', 'LEVEL'],
	);
});

$migration->table('b_note_import_session')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CREATED_BY')->notNull();
	$columns->varchar('STATUS', 32)->notNull()->default('connecting');
});

$migration->table('b_note_import_map')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('SOURCE_TYPE', 32)->notNull();
	$columns->varchar('EXTERNAL_ID', 128)->notNull();
	$columns->varchar('URL_ID', 16);
	$columns->int('DOCUMENT_ID');
	$columns->int('COLLECTION_ID');
	$table->addUniqueIndex('UX_IMPORT_MAP', ['SOURCE_TYPE', 'EXTERNAL_ID']);
	$table->addIndex('IX_IMPORT_MAP_URL_ID', ['SOURCE_TYPE', 'URL_ID']);
});

$migration->table('b_note_unresolved_mention')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->varchar('SOURCE_TYPE', 32)->notNull();
	$columns->varchar('EXTERNAL_ID', 128)->notNull();
	$table->addIndex('IX_UNRESOLVED', ['SOURCE_TYPE', 'EXTERNAL_ID']);
	$table->addIndex('IX_UNRESOLV_DOC', ['DOCUMENT_ID']);
});

$migration->table('b_note_document_updates')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->mediumText('PATCH')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addIndex('IX_NOTE_DOC_UPD_DOCID', ['DOCUMENT_ID', 'ID']);
});

$migration->table('b_note_document_search')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->mediumText('BODY')->notNull();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp()->currentTimestampOnUpdate();
	$columns->text('TITLE');
	$table->addUniqueIndex('UX_NOTE_DOCUMENT_SEARCH_DOCUMENT', ['DOCUMENT_ID']);
	$table->addFulltextIndex('FT_NOTE_DOCUMENT_SEARCH_BODY', ['BODY']);
	$table->addFulltextIndex('IXF_NOTE_DOCUMENT_SEARCH_TITLE', ['TITLE']);
});

$migration->table('b_note_recycle_bin')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->datetime('TRASHED_AT')->notNull();
	$columns->int('TRASHED_BY')->notNull();
	$columns->varchar('ORIGIN', 40)->notNull();
	// Copy of the document's knowledge base, kept here so that a section of the bin is read from
	// this table alone. 0 means the document has no base at all.
	$columns->int('COLLECTION_ID')->notNull()->default('0');
	// Top level of a section of the bin: the document is not the description of a base and no parent
	// of it lies in the bin beside it. Written when the row is created and corrected when a
	// neighbouring row appears or leaves - see RecycleBinRepository.
	$columns->char('IS_ROOT', 1)->notNull()->default('N');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('UX_NOTE_RECYCLEBIN_DOC', ['DOCUMENT_ID']);
	$table->addIndex('IX_NOTE_RECYCLEBIN_AT_ID', ['TRASHED_AT', 'ID']);
	$table->addIndex('IX_NOTE_RECYCLEBIN_BY', ['TRASHED_BY']);
	// Sections of the bin and the page inside one: IS_ROOT and the base are equalities, so the two
	// columns that follow give both the grouping and the order, and a page stops at its limit
	// instead of aggregating the whole bin.
	$table->addIndex('ix_note_recycle_bin_root', ['IS_ROOT', 'COLLECTION_ID', 'TRASHED_AT', 'ID']);
	// Flat page of the bin of several bases at once, in the order the document list pages by
	// (COLLECTION_ID DESC, DOCUMENT_ID DESC). ix_note_recycle_bin_root does not serve it: it starts
	// with IS_ROOT, and the flat page names every trashed document, not only the tops of sections.
	$table->addIndex('ix_note_recycle_bin_collection', ['COLLECTION_ID', 'DOCUMENT_ID']);
});

$migration->table('b_note_event')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->varchar('SCOPE', 10)->notNull();
	$columns->int('ENTITY_ID')->notNull();
	$columns->varchar('EVENT_TYPE', 32)->notNull();
	$columns->int('USER_ID');
	$columns->int('VERSION_ID');
	$columns->varchar('SOURCE_TYPE', 32);
	$columns->int('SOURCE_ID');
	$columns->int('RESTORED_FROM_VERSION_ID');
	// When the source of a restore was made: the feed names it by this date after the version expires.
	$columns->datetime('RESTORED_FROM_CREATED_AT');
	// CREATED_AT is always supplied by the app on insert, so no DB default (parity with legacy schema).
	$columns->datetime('CREATED_AT')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_NOTE_EVENT_FEED', ['SCOPE', 'ENTITY_ID', 'ID']);
	$table->addIndex('IX_NOTE_EVENT_FEED_TS', ['SCOPE', 'ENTITY_ID', 'CREATED_AT', 'ID']);
	// Newest event of one type on one entity: compaction asks for it on every run, and without
	// EVENT_TYPE in the index that walk goes back through the whole feed of the document discarding
	// foreign types. EVENT_TYPE sits before ID, so the equality prefix leaves the scan ordered by ID
	// and the LIMIT 1 needs no sort. The two indexes above stay: with EVENT_TYPE in the middle this
	// one cannot serve the type-agnostic feed reads without a filesort.
	$table->addIndex('IX_NOTE_EVENT_TYPE', ['SCOPE', 'ENTITY_ID', 'EVENT_TYPE', 'ID']);
});

$migration->table('b_note_document_version')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->mediumText('MARKDOWN')->notNull();
	$columns->varchar('TITLE', 255)->notNull();
	$columns->int('CREATED_BY');
	$columns->datetime('CREATED_AT')->notNull();
	$table->addIndex('IX_NOTE_DOC_VERSION', ['DOCUMENT_ID', 'ID']);
	$table->addIndex('IX_NOTE_DOC_VERSION_TTL', ['CREATED_AT']);
});

$migration->table('b_note_event_author')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('EVENT_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$table->addPrimaryKeys(['EVENT_ID', 'USER_ID']);
});

$migration->table('b_note_document_view')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->datetime('VIEWED_AT')->notNull();
	$table->addPrimaryKeys(['DOCUMENT_ID', 'USER_ID']);
	$table->addIndex('IX_NOTE_DOC_VIEW_RECENT', ['DOCUMENT_ID', 'VIEWED_AT', 'USER_ID']);
	$table->addIndex('IX_NOTE_DOCUMENT_VIEW_USER', ['USER_ID', 'VIEWED_AT', 'DOCUMENT_ID']);
});

$migration->table('b_note_subscription')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('SCOPE', 10)->notNull();
	$columns->int('ENTITY_ID')->notNull();
	$columns->varchar('MODE', 10)->notNull();
	$columns->datetime('CREATED_AT')->notNull();
	$table->addUniqueIndex('IX_NOTE_SUB_UNIQ', ['USER_ID', 'SCOPE', 'ENTITY_ID']);
	$table->addIndex('IX_NOTE_SUB_TARGET', ['SCOPE', 'ENTITY_ID']);
	// Serves the subscriptions sidebar page: USER_ID, SCOPE and MODE are fixed by the query and ID
	// carries its (ID DESC) keyset order, so the window is read in order instead of being sorted.
	$table->addIndex('IX_NOTE_SUB_PAGE', ['USER_ID', 'SCOPE', 'MODE', 'ID']);
});

$migration->table('b_note_favorite')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('ENTITY_TYPE', 10)->notNull();
	$columns->int('ENTITY_ID')->notNull();
	$columns->int('POSITION')->notNull()->default('0');
	$columns->datetime('CREATED_AT')->notNull();
	$table->addUniqueIndex('IX_NOTE_FAV_UNIQ', ['USER_ID', 'ENTITY_TYPE', 'ENTITY_ID']);
	// Serves the only read pattern: one user's page ordered by (POSITION DESC, ID DESC).
	$table->addIndex('IX_NOTE_FAV_PAGE', ['USER_ID', 'POSITION', 'ID']);
	// Cascade cleanup filters by target only, so neither user-first index above applies to it.
	$table->addIndex('IX_NOTE_FAV_TARGET', ['ENTITY_TYPE', 'ENTITY_ID']);
});

$migration->table('b_note_document_link')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('SOURCE_ID')->notNull();
	$columns->int('TARGET_ID')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKey('ID');
	// Also the only index needed for the forward direction: reads by source hit its leading column.
	$table->addUniqueIndex('UX_NOTE_DOCLINK_PAIR', ['SOURCE_ID', 'TARGET_ID']);
	// Backlink read: sources of one target, covered so the row lookup is skipped.
	$table->addIndex('IX_NOTE_DOCLINK_TARGET', ['TARGET_ID', 'SOURCE_ID']);
});

$migration->table('b_note_external_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('TOKEN', 64);
	$columns->char('IS_ENABLED', 1)->notNull()->default('N');
	$columns->int('ACCESS_LEVEL')->notNull()->default('10');
	$columns->varchar('PASSWORD_HASH', 255);
	$columns->date('EXPIRES_AT');
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->int('UPDATED_BY')->notNull();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addUniqueIndex('ux_note_external_access_token', ['TOKEN']);
});

$migration->table('b_note_external_access_collection')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ACCESS_ID')->notNull();
	$columns->int('COLLECTION_ID')->notNull();
	$table->addPrimaryKeys(['ACCESS_ID', 'COLLECTION_ID']);
	$table->addUniqueIndex('ux_note_external_access_collection_collection_id', ['COLLECTION_ID']);
});

$migration->table('b_note_document_access_request')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	// Handle the notification answer comes back with: 128 random bits as 32 lowercase hex digits.
	$columns->varchar('REQUEST_ID', 32)->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	// The pair is the "one open request per (document, user)" rule itself: a second request for the
	// same pair is refused here, so no read precedes the insert and no code repeats the rule.
	$table->addPrimaryKeys(['DOCUMENT_ID', 'USER_ID']);
	// REQUEST_ID identifies consecutive requests of one pair; a collision on this index means the
	// generator has to draw again, never that the request already exists.
	$table->addUniqueIndex('UX_NOTE_DOCUMENT_ACCESS_REQUEST_REQUEST_ID', ['REQUEST_ID']);
	$table->addIndex('IX_NOTE_DOCUMENT_ACCESS_REQUEST_USER', ['USER_ID', 'DOCUMENT_ID']);
	// Age of a request for the bounded TTL cleanup sweep.
	$table->addIndex('IX_NOTE_DOCUMENT_ACCESS_REQUEST_CREATED_AT', ['CREATED_AT']);
});

$migration->table('b_note_document_access_request_limit')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('DOCUMENT_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	// Step of the delay ladder the pair stands on: 1..5, the last one repeating for every further request.
	$columns->int('STAGE')->notNull();
	// Server time of the last accepted new request; every delay is counted from it. No default and no
	// on-update stamp: the row is written only after the attempt has been allowed, with the time the
	// caller passed in.
	$columns->datetime('LAST_ACCEPTED_AT')->notNull();
	// The limit belongs to the pair and outlives the request it was spent on, so the pair is the key
	// here as well: one state row per (document, user), written only by an accepted request.
	$table->addPrimaryKeys(['DOCUMENT_ID', 'USER_ID']);
	// A deleted user takes his whole state with him, and that sweep knows the user alone: the
	// primary key leads with the document and cannot serve it.
	$table->addIndex('IX_NOTE_DOCUMENT_ACCESS_REQUEST_LIMIT_USER', ['USER_ID', 'DOCUMENT_ID']);
	// Age of a state for the bounded TTL cleanup sweep.
	$table->addIndex('IX_NOTE_DOCUMENT_ACCESS_REQUEST_LIMIT_LAST_ACCEPTED_AT', ['LAST_ACCEPTED_AT']);
});

$migration->table('b_note_shared_seen')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	// "Mark all as seen" of the "shared with me" section: a grant up to this moment is not new to the user.
	$columns->datetime('SEEN_AT')->notNull();
	$table->addPrimaryKeys(['USER_ID']);
});
