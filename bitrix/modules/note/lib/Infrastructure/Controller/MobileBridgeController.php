<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Engine\ActionFilter\CloseSession;
use Bitrix\Main\Engine\ActionFilter\HttpMethod;
use Bitrix\Main\Engine\Controller;

class MobileBridgeController extends Controller
{
	protected function getDefaultPreFilters(): array
	{
		return array_merge(parent::getDefaultPreFilters(), [new ActionFilter\NoteAccess()]);
	}

	public function configureActions(): array
	{
		return [
			'issueSecret' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
					new CloseSession(),
				],
			],
		];
	}

	public function issueSecretAction(): ?array
	{
		return ['secret' => bin2hex(random_bytes(32))];
	}
}
