<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Access;

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Config\Feature\RestContentEdit;
use Bitrix\Rest\V3\Access\FieldAccessContext;
use Bitrix\Rest\V3\Access\FieldAccessProvider;

/**
 * Closes the generated field methods of the content resource while the flag is off.
 *
 * They are served by the system controller of REST, so processBeforeAction of the module controller never runs for
 * them; the flag is asked here on every call, not taken from the cached schema.
 */
final class ContentFieldAccessProvider implements FieldAccessProvider
{
	public const ERROR_NOT_PUBLISHED = 'NOTE_CONTENT_FIELDS_NOT_PUBLISHED';

	public function decide(FieldAccessContext $context): Result
	{
		if (Feature::isEnabled(RestContentEdit::class))
		{
			return new Result();
		}

		return (new Result())->addError(new Error(
			"The field methods of '{$context->actionUri}' are not published.",
			self::ERROR_NOT_PUBLISHED,
		));
	}
}
