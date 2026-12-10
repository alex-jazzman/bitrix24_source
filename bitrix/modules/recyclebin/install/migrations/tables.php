<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_recyclebin')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('NAME', 255);
	$columns->char('SITE_ID', 2);
	$columns->varchar('ENTITY_ID', 64)->notNull();
	$columns->varchar('MODULE_ID', 64)->notNull();
	$columns->varchar('ENTITY_TYPE', 64)->notNull();
	$columns->datetime('TIMESTAMP')->notNull();
	$columns->int('USER_ID');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_RECYCLEBIN_USER_ID', ['USER_ID']);
	$table->addIndex('IX_RECYCLEBIN_ENTITY_TYPE_ID', ['ENTITY_TYPE', 'ID']);
	$table->addIndex('IX_RECYCLEBIN_TIMESTAMP', ['TIMESTAMP']);
	$table->addIndex('IX_RECYCLEBIN_ENTITY_ID', ['ENTITY_ID']);
	$table->addIndex('IX_RECYCLEBIN_MODULE_ID_TIMESTAMP', ['MODULE_ID', 'TIMESTAMP']);
});

$migration->table('b_recyclebin_data')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('RECYCLEBIN_ID')->notNull();
	$columns->varchar('ACTION', 64)->notNull();
	$columns->mediumText('DATA')->notNull();
	$columns->longBlob('DATA_COMPRESSED');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_RECYCLEBIN_DATA_RECYCLEBIN_ACTION_ID', ['RECYCLEBIN_ID', 'ACTION', 'ID']);
});

$migration->table('b_recyclebin_files')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('RECYCLEBIN_ID')->notNull();
	$columns->int('FILE_ID')->notNull();
	$columns->varchar('STORAGE_TYPE', 64);
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_RECYCLEBIN_FILES_RECYCLEBIN_ID', ['RECYCLEBIN_ID']);
	$table->addIndex('IX_RECYCLEBIN_FILES_FILE_ID', ['FILE_ID']);
});

$migration->table('b_recyclebin_entity_uf')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('RECYCLEBIN_ID')->notNull();
	$columns->varchar('UF_ENTITY_ID', 50)->notNull();
	$columns->longText('DATA')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_RECYCLEBIN_ENTITY_UF_RECYCLEBIN_ID', ['RECYCLEBIN_ID']);
});

