<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Main\ORM\Fields\DatetimeField;
use Bitrix\Main\ORM\Fields\ExpressionField;
use Bitrix\Main\Type\DateTime;

/**
 * The date a document was changed for the search window: the last edit of its text. A rename, a move or a change
 * of rights moves UPDATED_AT only and leaves it put. Legacy rows carry NULL in CONTENT_UPDATED_AT (no backfill) and
 * fall back to UPDATED_AT, as the date lists show does (see DocumentProvider::observedUpdatedAt()).
 */
final class DocumentModifiedAt
{
	public static function expression(string $prefix = ''): ExpressionField
	{
		return (new ExpressionField(
			'MODIFIED_AT',
			'COALESCE(%s, %s)',
			[$prefix . 'CONTENT_UPDATED_AT', $prefix . 'UPDATED_AT'],
		))->configureValueType(DatetimeField::class);
	}

	public static function of(?DateTime $updatedAt, ?DateTime $contentUpdatedAt): ?DateTime
	{
		return $contentUpdatedAt ?? $updatedAt;
	}
}
