<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Model;

use Bitrix\Main\ORM\Data\DataManager;
use Bitrix\Main\ORM\Data\Internal\DeleteByFilterTrait;
use Bitrix\Main\ORM\Fields\BooleanField;
use Bitrix\Main\ORM\Fields\DatetimeField;
use Bitrix\Main\ORM\Fields\IntegerField;
use Bitrix\Main\ORM\Fields\Relations\Reference;
use Bitrix\Main\ORM\Fields\StringField;
use Bitrix\Main\Text\Emoji;
use Bitrix\Main\Type\DateTime;

/**
 * Data of a saved article template that the document row does not carry. The template itself is a
 * b_note_document row of the hidden system base (TemplatesCollection): content, files, rights and trash are
 * the document ones, the owner is its CREATED_BY. This row holds the title of the article it was saved from,
 * the description shown in the window of templates and when the text was first edited (a save can no longer
 * be undone after that).
 *
 * DO NOT WRITE ANYTHING BELOW THIS
 *
 * <<< ORMENTITYANNOTATION
 * @method static EO_Template_Query query()
 * @method static EO_Template_Result getByPrimary($primary, array $parameters = [])
 * @method static EO_Template_Result getById($id)
 * @method static EO_Template_Result getList(array $parameters = [])
 * @method static EO_Template_Entity getEntity()
 * @method static \Bitrix\Note\Internal\Model\EO_Template createObject($setDefaultValues = true)
 * @method static \Bitrix\Note\Internal\Model\EO_Template_Collection createCollection()
 * @method static \Bitrix\Note\Internal\Model\EO_Template wakeUpObject($row)
 * @method static \Bitrix\Note\Internal\Model\EO_Template_Collection wakeUpCollection($rows)
 */
class TemplateTable extends DataManager
{
	use DeleteByFilterTrait;

	public const MAX_SOURCE_TITLE_LENGTH = 255;
	public const MAX_DESCRIPTION_LENGTH = 1000;
	public const MAX_EXCERPT_LENGTH = 1000;

	public static function getTableName(): string
	{
		return 'b_note_template';
	}

	public static function getMap(): array
	{
		return [
			new IntegerField('DOCUMENT_ID', [
				'primary' => true,
				'required' => true,
			]),
			// The rights of a template: its owner edits it, a public one is read by everybody. Nobody holds
			// a row of b_note_document_access on a template.
			new IntegerField('OWNER_ID', [
				'required' => true,
			]),
			new BooleanField('IS_PUBLIC', [
				'values' => ['N', 'Y'],
				'default_value' => 'N',
			]),
			// Emoji-safe like the document title: 4-byte UTF-8 does not survive a utf8mb3 connection.
			// Empty for a template made blank rather than saved from an article.
			(new StringField('SOURCE_TITLE', [
				'default_value' => '',
			]))
				->addSaveDataModifier([Emoji::class, 'encode'])
				->addFetchDataModifier([Emoji::class, 'decode']),
			(new StringField('DESCRIPTION', [
				'default_value' => '',
			]))
				->addSaveDataModifier([Emoji::class, 'encode'])
				->addFetchDataModifier([Emoji::class, 'decode']),
			(new StringField('EXCERPT', [
				'default_value' => '',
			]))
				->addSaveDataModifier([Emoji::class, 'encode'])
				->addFetchDataModifier([Emoji::class, 'decode']),
			(new DatetimeField('EDITED_AT'))->configureNullable(),
			// A copy of the document's UPDATED_AT, kept by DocumentRepository::save(): the lists of the window
			// of templates are ordered by it along their own indexes.
			new DatetimeField('UPDATED_AT', [
				'required' => true,
				'default_value' => static fn() => new DateTime(),
			]),
			new Reference(
				'DOCUMENT',
				DocumentTable::class,
				['=this.DOCUMENT_ID' => 'ref.ID'],
				['join_type' => 'INNER'],
			),
		];
	}
}
