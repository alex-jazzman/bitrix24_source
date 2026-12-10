<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_transformer_command')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('GUID', 32)->notNull();
	$columns->int('STATUS')->unsigned()->notNull()->default('10');
	$columns->varchar('COMMAND', 255)->notNull();
	$columns->text('MODULE')->notNull();
	$columns->text('CALLBACK')->notNull();
	$columns->text('PARAMS')->notNull();
	$columns->varchar('FILE', 255);
	$columns->text('ERROR');
	$columns->int('ERROR_CODE');
	$columns->datetime('UPDATE_TIME');
	$columns->datetime('SEND_TIME');
	$columns->varchar('CONTROLLER_URL', 255);
	$columns->datetime('DEADLINE');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('ux_b_transformer_command_guid', ['GUID']);
	$table->addIndex('ix_trans_commands_file', ['FILE']);
	$table->addIndex('ix_trans_time_error', ['UPDATE_TIME', 'ERROR(128)']);
	$table->addIndex('ix_b_transformer_command_status_deadline', ['STATUS', 'DEADLINE']);
});

