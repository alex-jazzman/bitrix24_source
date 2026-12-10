<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

use Bitrix\Main\Application;
use Bitrix\Main\UserTable;
use Bitrix\Note\Internal\Service\User\AvatarUrl;
use Bitrix\Note\Internal\Service\User\IdentityColor;

/**
 * The author of a patch as the readers of the document draw it: the same name, avatar and color the presence of
 * the co-authors gives that user.
 */
class PatchAuthorResolver
{
	/**
	 * @param bool $withAvatar false gives no avatar and resizes no photo: for a reader that draws another picture
	 * @return array{id: int, name: string, avatar: ?string, color: string}
	 */
	public function resolve(int $userId, bool $withAvatar = true): array
	{
		$row = UserTable::query()
			->setSelect(['ID', 'NAME', 'LAST_NAME', 'SECOND_NAME', 'LOGIN', 'TITLE', 'EMAIL', 'PERSONAL_PHOTO'])
			->where('ID', $userId)
			->setCacheTtl(3600)
			->fetch()
		;

		// a nameless account falls back to its login, as in the presence of the co-authors
		$name = $row ? (string)\CUser::FormatName(\CSite::GetNameFormat(), $row, true, false) : '';

		return [
			'id' => $userId,
			'name' => $name !== '' ? $name : 'User #' . $userId,
			'avatar' => $withAvatar ? self::avatar((int)($row['PERSONAL_PHOTO'] ?? 0)) : null,
			'color' => IdentityColor::forUser($userId),
		];
	}

	/**
	 * A photo that cannot be resized (no GD, a broken file) leaves the card without a picture, not without itself.
	 */
	private static function avatar(int $fileId): ?string
	{
		try
		{
			return AvatarUrl::forFile($fileId);
		}
		catch (\Throwable $error)
		{
			Application::getInstance()->getExceptionHandler()->writeToLog($error);

			return null;
		}
	}
}
