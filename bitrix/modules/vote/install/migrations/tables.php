<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_vote_im_state')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$table->addColumn()->int('VOTE_ID')->notNull();
		$table->addColumn()->int('CYCLE_VERSION')->notNull()->default(0);
		$table->addColumn()->int('STATE_VERSION')->notNull()->default(0);
		$table->addColumn()->char('PROTOCOL_ENABLED', 1)->notNull()->default('Y');
		$table->addPrimaryKey('VOTE_ID');
		$table->addIndex('IX_VOTE_IM_STATE_PROTOCOL', ['PROTOCOL_ENABLED', 'VOTE_ID']);
	},
);

$migration->table('b_vote_im_operation')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$table->addColumn()->int('VOTE_ID')->notNull();
		$table->addColumn()->varchar('OPERATION_ID', 36)->notNull();
		$table->addColumn()->int('ACTOR_ID')->notNull();
		$table->addColumn()->varchar('ACTION', 16)->notNull();
		$table->addColumn()->int('EXPECTED_CYCLE')->notNull();
		$table->addColumn()->int('RESULT_CYCLE')->notNull();
		$table->addColumn()->int('RESULT_REVISION')->notNull();
		$table->addColumn()->varchar('REQUEST_HASH', 64)->notNull();
		$table->addColumn()->datetime('DEADLINE');
		$table->addColumn()->varchar('DELIVERY_STATUS', 16)->notNull()->default('pending');
		$table->addColumn()->datetime('NEXT_ATTEMPT');
		$table->addColumn()->varchar('CLAIM_TOKEN', 36);
		$table->addColumn()->datetime('CLAIM_UNTIL');
		$table->addColumn()->int('ATTEMPTS')->notNull()->default(0);
		$table->addColumn()->int('IM_MESSAGE_ID');
		$table->addColumn()->datetime('CREATED_AT')->notNull();
		$table->addPrimaryKeys(['VOTE_ID', 'OPERATION_ID']);
		$table->addIndex('IX_VOTE_IM_OPERATION_DELIVERY', ['DELIVERY_STATUS', 'NEXT_ATTEMPT']);
	},
);
$migration->table('b_vote_author_result_view')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table): void {
		$table->addColumn()->int('VOTE_ID')->notNull();
		$table->addColumn()->int('AUTHOR_ID')->notNull();
		$table->addColumn()->varchar('KIND', 20)->notNull();
		$table->addColumn()->datetime('CREATED_AT')->notNull();
		$table->addPrimaryKeys(['VOTE_ID', 'AUTHOR_ID']);
	},
);

if (
	$migration->context()->canUpdateDatabase()
	&& $migration->context()->tableExists('b_vote_attached_object')
	&& $migration->option()->get('vote', 'author_result_view_boundary_attach_id', '') === ''
)
{
	// Migration API has no SELECT, and classes of the module are not loaded here: the installer runs before
	// the module is registered. Hence a plain read through the connection of the migration.
	// SELECT MAX(ID) FROM b_vote_attached_object
	// WHERE MODULE_ID = 'im' AND ENTITY_TYPE = 'Bitrix\Vote\Attachment\ImMessageConnector'
	$last = $migration->context()->getConnection()->queryScalar(
		"SELECT MAX(ID) FROM b_vote_attached_object WHERE MODULE_ID = 'im' AND ENTITY_TYPE = "
		. $migration->context()->getConnection()->getSqlHelper()->convertToDbString(
			\Bitrix\Vote\Attachment\ImMessageConnector::class,
		),
	);
	$migration->option()->set('vote', 'author_result_view_boundary_attach_id', (string)(int)$last);
}

$migration->table('b_vote_lifecycle_agent')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table): void {
		$table->addColumn()->int('ID')->notNull();
		$table->addColumn()->int('GENERATION')->notNull()->default(0);
		$table->addColumn()->int('MODE_CURSOR')->notNull()->default(0);
		$table->addColumn()->varchar('DELIVERY_CURSOR', 128);
		$table->addColumn()->int('AGENT_ID');
		$table->addPrimaryKey('ID');
	},
);
