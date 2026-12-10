<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Market;

use Bitrix\Main\Application;
use Bitrix\Main\Loader;

class MarketGateway implements MarketGatewayInterface
{
	public const MIGRATOR_APP_CODE = 'bitrix.note';
	public const SOURCE = 'note_import';

	/** @var callable(string): bool */
	private $includeModule;
	/** @var callable(string, string): string */
	private $marketLink;
	/** @var callable(string, string): string */
	private $restLink;
	/** @var callable(): bool */
	private $canInstall;
	/** @var callable(\Throwable): void */
	private $logger;

	private ?string $migratorUrl = null;
	private ?bool $canInstallApplications = null;

	public function __construct(
		?callable $includeModule = null,
		?callable $marketLink = null,
		?callable $restLink = null,
		?callable $canInstall = null,
		?callable $logger = null,
	)
	{
		$this->includeModule = $includeModule
			?? static fn(string $module): bool => Loader::includeModule($module);
		$this->marketLink = $marketLink
			?? static fn(string $code, string $from): string => \Bitrix\Market\Link::getDetailPage($code, $from);
		$this->restLink = $restLink
			?? static fn(string $code, string $from): string => \Bitrix\Rest\Marketplace\Url::getApplicationDetailUrl(
				$code,
				$from,
			);
		$this->canInstall = $canInstall
			?? static fn(): bool => \CRestUtil::canInstallApplication(null);
		$this->logger = $logger
			?? static function (\Throwable $error): void
			{
				Application::getInstance()->getExceptionHandler()->writeToLog($error);
			};
	}

	public function isMarketplaceAvailable(): bool
	{
		return $this->getMigratorUrl() !== '';
	}

	public function canInstallApplications(): bool
	{
		if ($this->canInstallApplications !== null)
		{
			return $this->canInstallApplications;
		}

		$this->canInstallApplications = false;
		try
		{
			if (($this->includeModule)('rest'))
			{
				$this->canInstallApplications = (bool)($this->canInstall)();
			}
		}
		catch (\Throwable $error)
		{
			$this->log($error);
		}

		return $this->canInstallApplications;
	}

	public function getMigratorUrl(): string
	{
		if ($this->migratorUrl !== null)
		{
			return $this->migratorUrl;
		}

		$this->migratorUrl = '';
		try
		{
			$url = '';
			if (($this->includeModule)('market'))
			{
				$url = ($this->marketLink)(self::MIGRATOR_APP_CODE, self::SOURCE);
			}
			elseif (($this->includeModule)('rest'))
			{
				$url = ($this->restLink)(self::MIGRATOR_APP_CODE, self::SOURCE);
			}

			if (is_string($url) && self::isPortalPath($url))
			{
				$this->migratorUrl = $url;
			}
		}
		catch (\Throwable $error)
		{
			$this->log($error);
		}

		return $this->migratorUrl;
	}

	// Browsers read a backslash as a slash and drop tabs and line breaks, so "/\host" or "/\t/host" would
	// leave the portal just like "//host".
	private static function isPortalPath(string $url): bool
	{
		return str_starts_with($url, '/')
			&& !str_starts_with($url, '//')
			&& !preg_match('/[\\\\\x00-\x1F\x7F]/', $url);
	}

	private function log(\Throwable $error): void
	{
		try
		{
			($this->logger)($error);
		}
		catch (\Throwable)
		{
		}
	}
}
