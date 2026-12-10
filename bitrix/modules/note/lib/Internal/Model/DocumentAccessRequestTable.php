<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Model;

use Bitrix\Main\ORM\Data\DataManager;
use Bitrix\Main\ORM\Data\Internal\DeleteByFilterTrait;
use Bitrix\Main\ORM\Fields\DatetimeField;
use Bitrix\Main\ORM\Fields\IntegerField;
use Bitrix\Main\ORM\Fields\Relations\Reference;
use Bitrix\Main\ORM\Fields\StringField;
use Bitrix\Main\ORM\Fields\Validators\LengthValidator;
use Bitrix\Main\Type\DateTime;

/**
 * One row per (document, user) - the request this user has open for access to this document.
 * The composite primary key is the "one open request per pair" rule itself, so the insert
 * refuses a repeated request and no read precedes it.
 *
 * REQUEST_ID tells consecutive requests of one pair apart: it travels to the moderator with the
 * notification and comes back with the answer, which must not act on a request that was closed
 * and opened again in the meantime.
 *
 * DO NOT WRITE ANYTHING BELOW THIS
 *
 * <<< ORMENTITYANNOTATION
 * @method static EO_DocumentAccessRequest_Query query()
 * @method static EO_DocumentAccessRequest_Result getByPrimary($primary, array $parameters = [])
 * @method static EO_DocumentAccessRequest_Result getById($id)
 * @method static EO_DocumentAccessRequest_Result getList(array $parameters = [])
 * @method static EO_DocumentAccessRequest_Entity getEntity()
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequest createObject($setDefaultValues = true)
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequest_Collection createCollection()
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequest wakeUpObject($row)
 * @method static \Bitrix\Note\Internal\Model\EO_DocumentAccessRequest_Collection wakeUpCollection($rows)
 */
class DocumentAccessRequestTable extends DataManager
{
	use DeleteByFilterTrait;

	public static function getTableName(): string
	{
		return 'b_note_document_access_request';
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
			new StringField('REQUEST_ID', [
				'required' => true,
				'validation' => static fn() => [new LengthValidator(null, 32)],
			]),
			new DatetimeField('CREATED_AT', [
				'required' => true,
				'default_value' => static fn() => new DateTime(),
			]),
			// Requests of one knowledge base are read through this reference, requests first: one
			// open request per pair and the cap on open requests keep the table small, while a
			// knowledge base holds thousands of documents.
			new Reference(
				'DOCUMENT',
				DocumentTable::class,
				['=this.DOCUMENT_ID' => 'ref.ID'],
				['join_type' => 'LEFT'],
			),
		];
	}
}
