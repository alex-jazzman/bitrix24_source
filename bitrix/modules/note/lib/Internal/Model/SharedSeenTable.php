<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Model;

use Bitrix\Main\ORM\Data\DataManager;
use Bitrix\Main\ORM\Fields\DatetimeField;
use Bitrix\Main\ORM\Fields\IntegerField;

/**
 * One row per user - when the "shared with me" section was last marked as seen as a whole. A grant up to
 * SEEN_AT is not new to the user, whatever the user has opened.
 *
 * DO NOT WRITE ANYTHING BELOW THIS
 *
 * <<< ORMENTITYANNOTATION
 * @method static EO_SharedSeen_Query query()
 * @method static EO_SharedSeen_Result getByPrimary($primary, array $parameters = [])
 * @method static EO_SharedSeen_Result getById($id)
 * @method static EO_SharedSeen_Result getList(array $parameters = [])
 * @method static EO_SharedSeen_Entity getEntity()
 * @method static \Bitrix\Note\Internal\Model\EO_SharedSeen createObject($setDefaultValues = true)
 * @method static \Bitrix\Note\Internal\Model\EO_SharedSeen_Collection createCollection()
 * @method static \Bitrix\Note\Internal\Model\EO_SharedSeen wakeUpObject($row)
 * @method static \Bitrix\Note\Internal\Model\EO_SharedSeen_Collection wakeUpCollection($rows)
 */
class SharedSeenTable extends DataManager
{
	public static function getTableName(): string
	{
		return 'b_note_shared_seen';
	}

	public static function getMap(): array
	{
		return [
			new IntegerField('USER_ID', [
				'primary' => true,
				'required' => true,
			]),
			new DatetimeField('SEEN_AT', [
				'required' => true,
			]),
		];
	}
}
