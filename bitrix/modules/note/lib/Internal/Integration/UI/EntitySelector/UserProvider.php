<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\UI\EntitySelector;

use Bitrix\Main\EO_User;
use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Service\User\IdentityColor;
use Bitrix\Socialnetwork\Integration\UI\EntitySelector;
use Bitrix\UI\EntitySelector\Item;

if (!Loader::includeModule('socialnetwork'))
{
	return;
}

final class UserProvider extends EntitySelector\UserProvider
{
	public const ENTITY_ID = 'note-user';

	public static function makeItem(EO_User $user, array $options = []): Item
	{
		$item = parent::makeItem($user, $options);
		$item->getCustomData()->set('color', IdentityColor::forAuthor((int)$user->getId()));

		return $item;
	}
}
