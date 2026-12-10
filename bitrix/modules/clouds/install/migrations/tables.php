<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_clouds_file_bucket')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->char('ACTIVE', 1)->default('Y');
	$columns->int('SORT')->default('500');
	$columns->char('READ_ONLY', 1)->default('N');
	$columns->varchar('SERVICE_ID', 50);
	$columns->varchar('BUCKET', 63);
	$columns->varchar('LOCATION', 50);
	$columns->varchar('CNAME', 100);
	$columns->int('FILE_COUNT')->default('0');
	$columns->double('FILE_SIZE')->default('0');
	$columns->int('LAST_FILE_ID');
	$columns->varchar('PREFIX', 100);
	$columns->text('SETTINGS');
	$columns->text('FILE_RULES');
	$columns->char('FAILOVER_ACTIVE', 1)->default('N');
	$columns->int('FAILOVER_BUCKET_ID');
	$columns->char('FAILOVER_COPY', 1)->default('N');
	$columns->char('FAILOVER_DELETE', 1)->default('N');
	$columns->int('FAILOVER_DELETE_DELAY');
	$table->addPrimaryKey('ID');
});

$migration->table('b_clouds_file_upload')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('ID', 32)->notNull();
	$columns->datetime('TIMESTAMP_X')->notNull();
	$columns->varchar('FILE_PATH', 500)->notNull();
	$columns->bigInt('FILE_SIZE');
	$columns->varchar('TMP_FILE', 500);
	$columns->int('BUCKET_ID')->notNull();
	$columns->int('PART_SIZE')->notNull();
	$columns->int('PART_NO')->notNull();
	$columns->int('PART_FAIL_COUNTER')->notNull();
	$columns->mediumText('NEXT_STEP');
	$table->addPrimaryKey('ID');
});

$migration->table('b_clouds_file_resize')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('TIMESTAMP_X')->notNull();
	$columns->int('ERROR_CODE')->notNull()->default('0');
	$columns->int('FILE_ID');
	$columns->text('PARAMS');
	$columns->varchar('FROM_PATH', 500);
	$columns->varchar('TO_PATH', 500);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_file_resize_ts', ['TIMESTAMP_X']);
	$table->addIndex('ix_b_file_resize_path', ['TO_PATH(100)']);
	$table->addIndex('ix_b_file_resize_file', ['FILE_ID']);
	$table->addIndex('ix_b_clouds_file_resize_cleanup', ['ERROR_CODE', 'TIMESTAMP_X']);
});

$migration->table('b_clouds_copy_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('TIMESTAMP_X')->notNull();
	$columns->char('OP', 1)->notNull();
	$columns->int('SOURCE_BUCKET_ID')->notNull();
	$columns->varchar('SOURCE_FILE_PATH', 500)->notNull();
	$columns->int('TARGET_BUCKET_ID')->notNull();
	$columns->varchar('TARGET_FILE_PATH', 500)->notNull();
	$columns->int('FILE_SIZE')->notNull()->default('-1');
	$columns->int('FILE_POS')->notNull()->default('0');
	$columns->int('FAIL_COUNTER')->notNull()->default('0');
	$columns->char('STATUS', 1)->notNull()->default('Y');
	$columns->varchar('ERROR_MESSAGE', 500);
	$table->addPrimaryKey('ID');
});

$migration->table('b_clouds_delete_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('TIMESTAMP_X')->notNull();
	$columns->int('BUCKET_ID')->notNull();
	$columns->varchar('FILE_PATH', 500)->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_clouds_delete_queue_1', ['BUCKET_ID', 'FILE_PATH(100)']);
});

$migration->table('b_clouds_file_save')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('TIMESTAMP_X')->notNull();
	$columns->int('BUCKET_ID')->notNull();
	$columns->varchar('SUBDIR', 255);
	$columns->varchar('FILE_NAME', 255)->notNull();
	$columns->varchar('EXTERNAL_ID', 50);
	$columns->bigInt('FILE_SIZE');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_EXTERNAL_ID', ['EXTERNAL_ID']);
});

$migration->table('b_clouds_file_hash')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('BUCKET_ID')->notNull();
	$columns->varchar('FILE_PATH', 760)->notNull();
	$columns->bigInt('FILE_SIZE');
	$columns->datetime('FILE_MTIME');
	$columns->varchar('FILE_HASH', 50);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_clouds_file_hash', ['BUCKET_ID', 'FILE_PATH(190)']);
});

$migration->table('b_clouds_size_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('BUCKET_ID')->notNull();
	$columns->int('FILE_COUNT')->notNull();
	$columns->bigInt('FILE_SIZE');
	$table->addPrimaryKey('ID');
});

