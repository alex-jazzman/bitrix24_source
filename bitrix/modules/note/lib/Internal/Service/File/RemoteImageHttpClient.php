<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Main\Web\Http;
use Bitrix\Main\Web\Http\Curl\Handler as CurlHandler;
use Bitrix\Main\Web\HttpClient;
use Psr\Http\Message\RequestInterface;

final class RemoteImageHttpClient extends HttpClient
{
	/**
	 * The code {@see getError()} carries when no connection to the host was made: its name did not resolve, the
	 * connection was refused or timed out. Any answer of the host, a broken transfer or a refused body is not one.
	 */
	public const CONNECTION_ERROR = 'CONNECTION';

	private const MILLISECONDS_IN_SECOND = 1000;

	private ?float $deadline = null;
	private ?CurlHandler $handler = null;

	public function __construct(private readonly int $totalTimeoutSeconds)
	{
		if ($totalTimeoutSeconds <= 0)
		{
			throw new \InvalidArgumentException('The total timeout must be positive.');
		}

		parent::__construct(['useCurl' => true]);
	}

	public function download(
		$url,
		$filePath,
		string $method = Http\Method::GET,
		$entityBody = null,
	)
	{
		$this->deadline = microtime(true) + $this->totalTimeoutSeconds;
		$this->handler = null;

		try
		{
			$downloaded = parent::download($url, $filePath, $method, $entityBody);
			if (!$downloaded && $this->failedToConnect())
			{
				$this->addError(self::CONNECTION_ERROR, 'No connection to the host');
			}

			return $downloaded;
		}
		finally
		{
			$this->deadline = null;
			$this->handler = null;
		}
	}

	/**
	 * cURL times out the same way whether the connection or the transfer ran out of time, so a timeout counts only
	 * when no connection was made and nothing was received.
	 */
	private function failedToConnect(): bool
	{
		if ($this->handler === null || $this->getStatus() !== 0)
		{
			return false;
		}

		$handle = $this->handler->getHandle();

		return self::isConnectionFailure(
			curl_errno($handle),
			(float)curl_getinfo($handle, CURLINFO_CONNECT_TIME),
			(int)curl_getinfo($handle, CURLINFO_HEADER_SIZE),
		);
	}

	/**
	 * cURL is optional for the product: its constants are read only here, after a cURL handler has run, and never
	 * in constants of the class, which PHP evaluates on the first `new`.
	 */
	private static function isConnectionFailure(int $errno, float $connectSeconds, int $headerBytes): bool
	{
		$connectionErrnos = [CURLE_COULDNT_RESOLVE_HOST, CURLE_COULDNT_CONNECT, CURLE_OPERATION_TIMEDOUT];

		return in_array($errno, $connectionErrnos, true) && $connectSeconds === 0.0 && $headerBytes === 0;
	}

	protected function createHandler(RequestInterface $request, bool $async = false)
	{
		$handler = parent::createHandler($request, $async);
		if (!$handler instanceof CurlHandler || $this->deadline === null)
		{
			throw new \RuntimeException('The remote image download requires cURL.');
		}

		$remainingMilliseconds = (int)floor(
			($this->deadline - microtime(true)) * self::MILLISECONDS_IN_SECOND,
		);
		if ($remainingMilliseconds <= 0)
		{
			throw new \RuntimeException('The remote image download deadline has expired.');
		}

		if (!curl_setopt($handler->getHandle(), CURLOPT_TIMEOUT_MS, $remainingMilliseconds))
		{
			throw new \RuntimeException('The remote image download deadline could not be configured.');
		}
		$this->handler = $handler;

		return $handler;
	}
}
