<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_medialib_collection')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255)->notNull();
	$columns->text('DESCRIPTION');
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$columns->datetime('DATE_UPDATE')->notNull();
	$columns->int('OWNER_ID');
	$columns->int('PARENT_ID');
	$columns->char('SITE_ID', 2);
	$columns->varchar('KEYWORDS', 255);
	$columns->int('ITEMS_COUNT');
	$columns->int('ML_TYPE')->notNull()->default('0');
});

$migration->table('b_medialib_collection_item')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('COLLECTION_ID')->notNull();
	$columns->int('ITEM_ID')->notNull();
	$table->addPrimaryKeys(['ITEM_ID', 'COLLECTION_ID']);
});

$migration->table('b_medialib_item')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255)->notNull();
	$columns->char('ITEM_TYPE', 30);
	$columns->text('DESCRIPTION');
	$columns->datetime('DATE_CREATE')->notNull();
	$columns->datetime('DATE_UPDATE')->notNull();
	$columns->int('SOURCE_ID')->notNull();
	$columns->varchar('KEYWORDS', 255);
	$columns->text('SEARCHABLE_CONTENT');
});

$migration->table('b_group_collection_task')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('GROUP_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->int('COLLECTION_ID')->notNull();
	$table->addPrimaryKeys(['GROUP_ID', 'TASK_ID', 'COLLECTION_ID']);
});

$migration->table('b_medialib_type')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255);
	$columns->varchar('CODE', 255)->notNull();
	$columns->varchar('EXT', 255)->notNull();
	$columns->char('SYSTEM', 1)->notNull()->default('N');
	$columns->text('DESCRIPTION');
});

$migration->table('b_file_search')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('SESS_ID', 255)->notNull();
	// Rows are inserted without TIMESTAMP_X and the cleanup query filters by it: mysql got the
	// default and the auto-update implicitly from "timestamp not null", pgsql declared the default
	// explicitly. Both are spelled out here; the pgsql renderer ignores the auto-update part.
	$columns->timestamp('TIMESTAMP_X')->notNull()->defaultCurrentTimestamp()->currentTimestampOnUpdate();
	$columns->varchar('F_PATH', 255);
	$columns->int('B_DIR')->notNull()->default('0');
	$columns->int('F_SIZE')->notNull()->default('0');
	$columns->int('F_TIME')->notNull()->default('0');
});

$migration->table('b_sticker')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->char('SITE_ID', 2);
	$columns->varchar('PAGE_URL', 255)->notNull();
	$columns->varchar('PAGE_TITLE', 255)->notNull();
	$columns->datetime('DATE_CREATE')->notNull();
	$columns->datetime('DATE_UPDATE')->notNull();
	$columns->int('MODIFIED_BY')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->char('PERSONAL', 1)->notNull()->default('N');
	$columns->text('CONTENT');
	$columns->int('POS_TOP');
	$columns->int('POS_LEFT');
	$columns->int('WIDTH');
	$columns->int('HEIGHT');
	$columns->int('COLOR');
	$columns->char('COLLAPSED', 1)->notNull()->default('N');
	$columns->char('COMPLETED', 1)->notNull()->default('N');
	$columns->char('CLOSED', 1)->notNull()->default('N');
	$columns->char('DELETED', 1)->notNull()->default('N');
	$columns->int('MARKER_TOP');
	$columns->int('MARKER_LEFT');
	$columns->int('MARKER_WIDTH');
	$columns->int('MARKER_HEIGHT');
	$columns->text('MARKER_ADJUST');
});

$migration->table('b_sticker_group_task')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('GROUP_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$table->addPrimaryKeys(['GROUP_ID', 'TASK_ID']);
});

