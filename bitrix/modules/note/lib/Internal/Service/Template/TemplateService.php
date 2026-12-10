<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Template;

use Bitrix\Main\Application;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\SystemException;
use Bitrix\Main\Text\Emoji;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\TemplateRepository;

/**
 * What a new template is called: the title it is born with and a name free among the owner's templates.
 */
class TemplateService
{
	private const TITLE_LOCK_PREFIX = 'note_template_title_';
	private const TITLE_LOCK_TIMEOUT_SECONDS = 10;

	public function __construct(
		private readonly TemplateRepository $repository = new TemplateRepository(),
	)
	{
	}

	/**
	 * The name a template saved from an article is born with: the article's own title, or the untitled
	 * name in the language of the request when the article has none of its own.
	 */
	public function titleFromSource(string $sourceTitle, bool $sourceTitleDefault): string
	{
		$title = trim($sourceTitle);
		if ($sourceTitleDefault || $title === '')
		{
			return $this->untitledTitle();
		}

		return $title;
	}

	public function untitledTitle(): string
	{
		$title = trim((string)Loc::getMessage('NOTE_TEMPLATE_UNTITLED'));

		return $title !== '' ? $title : 'Untitled';
	}

	/**
	 * $title, or « (2)», « (3)»... added to it when a live template of the owner already has that name: names
	 * of other people's templates do not count. Runs $create with the free name under the lock of the owner's
	 * template names, so two saves never pick the same one.
	 *
	 * Nothing inside $create may take a named lock of its own: on MySQL 5.6 a session holds one at a time.
	 *
	 * @template T
	 * @param callable(string): T $create
	 * @return T
	 */
	public function createWithUniqueTitle(int $ownerId, string $title, callable $create): mixed
	{
		$connection = Application::getConnection();
		$lockName = self::TITLE_LOCK_PREFIX . 'u' . $ownerId;
		if (!$connection->lock($lockName, self::TITLE_LOCK_TIMEOUT_SECONDS))
		{
			throw new SystemException('Could not acquire the template title lock');
		}

		try
		{
			return $create($this->uniqueTitle($ownerId, $title));
		}
		finally
		{
			$connection->unlock($lockName);
		}
	}

	/**
	 * Free only at the moment of the read: see {@see createWithUniqueTitle()} for a name that stays free.
	 */
	public function uniqueTitle(int $ownerId, string $title): string
	{
		$title = trim($title);
		$taken = array_flip($this->repository->listLiveTitlesOf($ownerId));
		if (!isset($taken[$title]))
		{
			return $title;
		}

		for ($number = 2; ; $number++)
		{
			$candidate = $this->fitTitle($title, ' (' . $number . ')');
			if (!isset($taken[$candidate]))
			{
				return $candidate;
			}
		}
	}

	/**
	 * $title cut short enough for $suffix to follow it. The column holds the title with every emoji turned
	 * into a shortcode, so that is the length that has to fit.
	 */
	private function fitTitle(string $title, string $suffix): string
	{
		$length = DocumentTable::MAX_TITLE_LENGTH - mb_strlen($suffix);
		do
		{
			$candidate = rtrim(mb_substr($title, 0, max($length, 0))) . $suffix;
			$length--;
		}
		while ($length >= 0 && mb_strlen(Emoji::encode($candidate)) > DocumentTable::MAX_TITLE_LENGTH);

		return $candidate;
	}
}
