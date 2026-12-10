<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Model;

use Bitrix\Main\ORM\Data\DataManager;
use Bitrix\Main\ORM\Data\Internal\DeleteByFilterTrait;
use Bitrix\Main\ORM\Fields\DatetimeField;
use Bitrix\Main\ORM\Fields\IntegerField;

/**
 * One row per (document, user) - how long this user has to wait before asking for access to this
 * document again. The state is written only by an accepted new request and outlives the request
 * itself: a refusal by the moderator, an expired request or a withdrawn notification leave it
 * standing, otherwise the wait could be skipped by having the request closed.
 *
 * STAGE is the step of the delay ladder, LAST_ACCEPTED_AT the server time the last new request was
 * accepted; the two together say when the next attempt becomes allowed. The pair is the primary
 * key, so the state cannot exist twice.
 *
 * DO NOT WRITE ANYTHING BELOW THIS
 *
 * <<< ORMENTITYANNOTATION
 * @method static EO_DocumentAccessRequestLimit_Query query()
 * @method static EO_DocumentAccessRequestLimit_Result getByPrimary($primary, array $parameters = [])
 * @method static EO_DocumentAccessRequestLimit_Result getById($id)
 * @method static EO_DocumentAccessRequestLimit_Result getList(array $parameters = [])
 * @method static EO_DocumentAccessRequestLimit_Entity getEntity()
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequestLimit createObject($setDefaultValues = true)
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequestLimit_Collection createCollection()
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequestLimit wakeUpObject($row)
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequestLimit_Collection wakeUpCollection($rows)
 */
class DocumentAccessRequestLimitTable extends DataManager
{
	use DeleteByFilterTrait;

	public static function getTableName(): string
	{
		return 'b_note_document_access_request_limit';
	}

	public static function getMap(): array
	{
		return [
			new IntegerField('DOCUMENT_ID', [
				'primary' => true,
				'required' => true,
			]),
			new IntegerField('USER_ID', [
				'primary' => true,
				'required' => true,
			]),
			new IntegerField('STAGE', [
				'required' => true,
			]),
			// No default: the accepting side passes the server time it checked the attempt against,
			// so the row never takes a moment nobody has compared anything to.
			new DatetimeField('LAST_ACCEPTED_AT', [
				'required' => true,
			]),
		];
	}
}
