<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Template;

use Bitrix\Main\Application;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * One-time agent: creates the hidden system base of templates ahead of the first template, so that
 * nobody pays for it on save. Removes itself once the base exists; retries while it cannot be created.
 */
final class TemplatesCollectionAgent
{
	private const RESCHEDULE_EXPRESSION = self::class . '::run();';

	public static function run(): string
	{
		try
		{
			(new TemplatesCollection())->ensure();
		}
		catch (\Throwable $exception)
		{
			Application::getInstance()->getExceptionHandler()->writeToLog($exception);

			return self::RESCHEDULE_EXPRESSION;
		}

		return '';
	}
}
