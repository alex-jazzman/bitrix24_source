<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\InteractiveBlock;

use Bitrix\Main\Security\Sign\Signer;

/**
 * Proof that this user started this copilot chat for this article. Signed, never stored and without a lifetime:
 * the token lives in the memory of the tab that sent the request and is gone with a reload, as intended.
 */
final class LaunchToken
{
	private const SALT = 'note.interactive_block.launch';

	public function issue(int $documentId, int $chatId, int $userId): string
	{
		return (new Signer())->sign($this->payload($documentId, $chatId, $userId), self::SALT);
	}

	public function verify(string $token, int $documentId, int $chatId, int $userId): bool
	{
		if ($token === '')
		{
			return false;
		}

		try
		{
			$value = (new Signer())->unsign($token, self::SALT);
		}
		catch (\Throwable)
		{
			return false;
		}

		return $value === $this->payload($documentId, $chatId, $userId);
	}

	private function payload(int $documentId, int $chatId, int $userId): string
	{
		return $documentId . ':' . $chatId . ':' . $userId;
	}
}
