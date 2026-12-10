<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Exceptions;

final class InvalidEmojiException extends \DomainException
{
	public function __construct()
	{
		parent::__construct('The value is not a single emoji');
	}
}
