<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_perf_hit')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('DATE_HIT');
	$columns->char('IS_ADMIN', 1);
	$columns->varchar('REQUEST_METHOD', 50);
	$columns->varchar('SERVER_NAME', 50);
	$columns->int('SERVER_PORT');
	$columns->text('SCRIPT_NAME');
	$columns->text('REQUEST_URI');
	$columns->int('INCLUDED_FILES');
	$columns->int('MEMORY_PEAK_USAGE');
	$columns->char('CACHE_TYPE', 1);
	$columns->int('CACHE_SIZE');
	$columns->int('CACHE_COUNT_R');
	$columns->int('CACHE_COUNT_W');
	$columns->int('CACHE_COUNT_C');
	$columns->int('QUERIES');
	$columns->float('QUERIES_TIME');
	$columns->int('COMPONENTS');
	$columns->float('COMPONENTS_TIME');
	$columns->char('SQL_LOG', 1);
	$columns->float('PAGE_TIME');
	$columns->float('PROLOG_TIME');
	$columns->float('PROLOG_BEFORE_TIME');
	$columns->float('AGENTS_TIME');
	$columns->float('PROLOG_AFTER_TIME');
	$columns->float('WORK_AREA_TIME');
	$columns->float('EPILOG_TIME');
	$columns->float('EPILOG_BEFORE_TIME');
	$columns->float('EVENTS_TIME');
	$columns->float('EPILOG_AFTER_TIME');
	$columns->int('MENU_RECALC');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_B_PERF_HIT_0', ['DATE_HIT']);
});

$migration->table('b_perf_component')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('HIT_ID');
	$columns->int('NN');
	$columns->char('CACHE_TYPE', 1);
	$columns->int('CACHE_SIZE');
	$columns->int('CACHE_COUNT_R');
	$columns->int('CACHE_COUNT_W');
	$columns->int('CACHE_COUNT_C');
	$columns->float('COMPONENT_TIME');
	$columns->int('QUERIES');
	$columns->float('QUERIES_TIME');
	$columns->text('COMPONENT_NAME');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('IX_B_PERF_COMPONENT_0', ['HIT_ID', 'NN']);
});

$migration->table('b_perf_sql')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('HIT_ID');
	$columns->int('COMPONENT_ID');
	$columns->int('NN');
	$columns->float('QUERY_TIME');
	$columns->int('NODE_ID');
	$columns->text('MODULE_NAME');
	$columns->text('COMPONENT_NAME');
	$columns->text('SQL_TEXT');
	$columns->int('SELECTED_ROWS');
	$columns->int('SELECTED_FIELDS');
	$columns->int('FETCHED_ROWS');
	$columns->int('FETCHED_LENGTH');
	$columns->char('HAS_BIG_FIELDS', 1)->default('N');
	$columns->int('AGENT_ID');
	$columns->double('START_TIME');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('IX_B_PERF_SQL_0', ['HIT_ID', 'NN']);
	$table->addIndex('IX_B_PERF_SQL_1', ['COMPONENT_ID']);
	$table->addIndex('IX_B_PERF_SQL_2', ['AGENT_ID']);
});

$migration->table('b_perf_agent')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('HIT_ID');
	$columns->int('MAIN_AGENT_ID');
	$columns->text('AGENT_NAME');
	$columns->varchar('MODULE_ID', 50);
	$columns->float('DURATION');
	$columns->int('QUERIES');
	$columns->float('QUERIES_TIME');
	$columns->char('SUCCESS', 1);
	$columns->datetime('DATE_LOG');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_B_PERF_AGENT_0', ['HIT_ID']);
	$table->addIndex('IX_B_PERF_AGENT_2', ['MAIN_AGENT_ID']);
});

$migration->table('b_perf_sql_backtrace')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('SQL_ID');
	$columns->int('NN');
	$columns->varchar('FILE_NAME', 500);
	$columns->int('LINE_NO');
	$columns->varchar('CLASS_NAME', 500);
	$columns->varchar('FUNCTION_NAME', 500);
	$table->addPrimaryKeys(['SQL_ID', 'NN']);
});

$migration->table('b_perf_cache')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('HIT_ID');
	$columns->int('COMPONENT_ID');
	$columns->int('NN');
	$columns->float('CACHE_SIZE');
	$columns->char('OP_MODE', 1);
	$columns->text('MODULE_NAME');
	$columns->text('COMPONENT_NAME');
	$columns->text('BASE_DIR');
	$columns->text('INIT_DIR');
	$columns->text('FILE_NAME');
	$columns->text('FILE_PATH');
	$columns->double('START_TIME');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('IX_B_PERF_CACHE_0', ['HIT_ID', 'NN']);
	$table->addIndex('IX_B_PERF_CACHE_1', ['COMPONENT_ID']);
});

$migration->table('b_perf_error')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('HIT_ID');
	$columns->int('ERRNO');
	$columns->text('ERRSTR');
	$columns->text('ERRFILE');
	$columns->int('ERRLINE');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_B_PERF_ERROR_0', ['HIT_ID']);
});

$migration->table('b_perf_test')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('REFERENCE_ID');
	$columns->varchar('NAME', 200);
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_B_PERF_TEST_0', ['REFERENCE_ID']);
});

$migration->table('b_perf_cluster')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('TIMESTAMP_X');
	$columns->int('THREADS');
	$columns->int('HITS');
	$columns->int('ERRORS');
	$columns->float('PAGES_PER_SECOND');
	$columns->float('PAGE_EXEC_TIME');
	$columns->float('PAGE_RESP_TIME');
	$table->addPrimaryKey('ID');
});

$migration->table('b_perf_index_suggest')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->char('SQL_MD5', 32);
	$columns->int('SQL_COUNT');
	$columns->float('SQL_TIME');
	$columns->varchar('TABLE_NAME', 50);
	$columns->varchar('TABLE_ALIAS', 50);
	$columns->varchar('COLUMN_NAMES', 250);
	$columns->text('SQL_TEXT');
	$columns->longText('SQL_EXPLAIN');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_perf_index_suggest_0', ['SQL_MD5']);
});

$migration->table('b_perf_index_suggest_sql')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('SUGGEST_ID');
	$columns->int('SQL_ID');
	$table->addPrimaryKeys(['SUGGEST_ID', 'SQL_ID']);
	$table->addIndex('ix_b_perf_index_suggest_sql_0', ['SQL_ID', 'SUGGEST_ID']);
});

$migration->table('b_perf_index_ban')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->char('BAN_TYPE', 1);
	$columns->varchar('TABLE_NAME', 50);
	$columns->varchar('COLUMN_NAMES', 250);
	$table->addPrimaryKey('ID');
});

$migration->table('b_perf_tab_stat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->varchar('TABLE_NAME', 50);
	$columns->float('TABLE_SIZE');
	$columns->float('TABLE_ROWS');
	$table->addPrimaryKey('TABLE_NAME');
});

$migration->table('b_perf_tab_column_stat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('TABLE_NAME', 50);
	$columns->varchar('COLUMN_NAME', 50);
	$columns->float('TABLE_ROWS');
	$columns->float('COLUMN_ROWS');
	$columns->varchar('VALUE', 100);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_perf_tab_column_stat', ['TABLE_NAME', 'COLUMN_NAME']);
});

$migration->table('b_perf_index_complete')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->char('BANNED', 1);
	$columns->varchar('TABLE_NAME', 50);
	$columns->varchar('COLUMN_NAMES', 250);
	$columns->varchar('INDEX_NAME', 50);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_perf_index_complete_0', ['TABLE_NAME']);
});

$migration->table('b_perf_history')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('TIMESTAMP_X');
	$columns->float('TOTAL_MARK');
	$columns->char('ACCELERATOR_ENABLED', 1);
	$table->addPrimaryKey('ID');
});

$migration->table('b_perf_table')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('TABLE_NAME', 64);
	$columns->varchar('KEY_COLUMN', 50);
	$columns->int('REC_COUNT');
	$columns->varchar('LAST_ID', 250);
	$table->addPrimaryKey('ID');
});

$migration->table('b_perf_cache_hitrate')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table)
{
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('HASH', 255)->notNull();
	$columns->int('CACHE_SIZE')->notNull()->default('0');
	$columns->varchar('MODULE_ID', 255);
	$columns->varchar('BASE_DIR', 255);
	$columns->varchar('INIT_DIR', 255);
	$columns->varchar('FILE_NAME', 255);
	$columns->int('READ_COUNT')->notNull()->default('0');
	$columns->int('WRITE_COUNT')->notNull()->default('0');
	$columns->int('CLEAN_COUNT')->notNull()->default('0');
	$columns->float('RATE')->notNull()->default('0');
	$table->addUniqueIndex('UX_HASH', ['HASH']);
	$table->addIndex('IX_B_PERF_CACHE_RATE', ['RATE']);
});
