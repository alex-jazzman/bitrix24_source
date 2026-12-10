<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ArticleImport\Docx;

use Bitrix\Note\Internal\Service\ArticleImport\ArticleImportException;

/**
 * Reads the parts of an uploaded DOCX without trusting the archive. The central directory is read from the end
 * of the file and every size it declares is checked against the caps before anything is inflated; an entry is
 * inflated no further than one byte past its declared size, so a zip bomb stops after a few kilobytes instead
 * of filling the memory. `CZip` and `ZipArchive` are not used: neither caps what they inflate.
 *
 * A Word file under a password is not a zip at all but an OLE container with an `EncryptedPackage` stream;
 * it is told apart from a damaged file, so the user knows what to do with it.
 */
final class SafeZipReader
{
	public const MAX_ENTRIES = 1000;
	public const MAX_ENTRY_BYTES = 30 * 1024 * 1024;
	public const MAX_TOTAL_BYTES = 100 * 1024 * 1024;

	// A directory of a thousand entries with sane names takes well under this.
	private const MAX_DIRECTORY_BYTES = 4 * 1024 * 1024;
	private const END_RECORD_SIGNATURE = "PK\x05\x06";
	private const END_RECORD_BYTES = 22;
	private const MAX_COMMENT_BYTES = 0xFFFF;
	private const ZIP64_LOCATOR_SIGNATURE = "PK\x06\x07";
	private const ZIP64_LOCATOR_BYTES = 20;
	private const DIRECTORY_SIGNATURE = "PK\x01\x02";
	private const DIRECTORY_ENTRY_BYTES = 46;
	private const LOCAL_SIGNATURE = "PK\x03\x04";
	private const LOCAL_HEADER_BYTES = 30;
	private const ZIP64_MARK_16 = 0xFFFF;
	private const ZIP64_MARK_32 = 0xFFFFFFFF;
	private const FLAG_ENCRYPTED = 0x0001;
	private const METHOD_STORED = 0;
	private const METHOD_DEFLATED = 8;
	private const OLE_SIGNATURE = "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1";
	// "EncryptedPackage" as an OLE directory names it, in UTF-16LE.
	private const OLE_ENCRYPTED_PACKAGE = "E\0n\0c\0r\0y\0p\0t\0e\0d\0P\0a\0c\0k\0a\0g\0e\0";
	private const SCAN_CHUNK_BYTES = 1024 * 1024;

	/**
	 * @param resource $handle
	 * @param array<string, array{method: int, compressedSize: int, size: int, offset: int}> $entries
	 */
	private function __construct(
		private $handle,
		private readonly int $directoryOffset,
		private readonly array $entries,
	)
	{
	}

	public function __destruct()
	{
		if (is_resource($this->handle))
		{
			fclose($this->handle);
		}
	}

	/**
	 * @throws ArticleImportException
	 */
	public static function open(string $path): self
	{
		$handle = is_file($path) ? @fopen($path, 'rb') : false;
		if ($handle === false)
		{
			throw self::damaged('The file cannot be read');
		}

		try
		{
			$size = (int)(fstat($handle)['size'] ?? 0);
			if (self::readAt($handle, 0, strlen(self::OLE_SIGNATURE)) === self::OLE_SIGNATURE)
			{
				throw self::oleRefusal($handle);
			}

			[$directoryOffset, $directorySize, $count] = self::endRecord($handle, $size);
			$entries = self::directory($handle, $directoryOffset, $directorySize, $count);

			return new self($handle, $directoryOffset, $entries);
		}
		catch (\Throwable $exception)
		{
			fclose($handle);
			if ($exception instanceof ArticleImportException)
			{
				throw $exception;
			}

			throw self::damaged($exception->getMessage());
		}
	}

	public function has(string $name): bool
	{
		return isset($this->entries[$name]);
	}

	/**
	 * The unpacked size the directory declares for a part, or null when there is no such part. {@see read()}
	 * gives exactly that many bytes or refuses the part, so the size can be checked before anything is unpacked.
	 */
	public function size(string $name): ?int
	{
		return $this->entries[$name]['size'] ?? null;
	}

	/**
	 * @throws ArticleImportException
	 */
	public function read(string $name): string
	{
		$entry = $this->entries[$name] ?? null;
		if ($entry === null)
		{
			throw self::damaged('No such part: ' . $name);
		}

		$header = self::readAt($this->handle, $entry['offset'], self::LOCAL_HEADER_BYTES);
		if (strlen($header) !== self::LOCAL_HEADER_BYTES || !str_starts_with($header, self::LOCAL_SIGNATURE))
		{
			throw self::damaged('Broken local header: ' . $name);
		}

		$lengths = unpack('vname/vextra', substr($header, 26, 4));
		$dataOffset = $entry['offset'] + self::LOCAL_HEADER_BYTES + $lengths['name'] + $lengths['extra'];
		if ($dataOffset + $entry['compressedSize'] > $this->directoryOffset)
		{
			throw self::damaged('The data runs into the directory: ' . $name);
		}

		$data = self::readAt($this->handle, $dataOffset, $entry['compressedSize']);
		if (strlen($data) !== $entry['compressedSize'])
		{
			throw self::damaged('Truncated part: ' . $name);
		}

		if ($entry['method'] === self::METHOD_DEFLATED)
		{
			// One byte past the declared size is enough to know the size was a lie; nothing more is inflated.
			$data = @gzinflate($data, $entry['size'] + 1);
			if ($data === false)
			{
				throw self::damaged('Cannot inflate or larger than declared: ' . $name);
			}
		}

		if (strlen($data) !== $entry['size'])
		{
			throw self::damaged('Size differs from the declared one: ' . $name);
		}

		return $data;
	}

	/**
	 * @param resource $handle
	 * @return array{int, int, int} offset and size of the central directory, number of entries
	 */
	private static function endRecord($handle, int $fileSize): array
	{
		$tailSize = min($fileSize, self::END_RECORD_BYTES + self::MAX_COMMENT_BYTES);
		if ($tailSize < self::END_RECORD_BYTES)
		{
			throw self::damaged('Not a zip archive');
		}

		$tailOffset = $fileSize - $tailSize;
		$tail = self::readAt($handle, $tailOffset, $tailSize);
		$position = strlen($tail) - self::END_RECORD_BYTES;
		$record = null;
		while ($position >= 0)
		{
			$found = strrpos(substr($tail, 0, $position + 4), self::END_RECORD_SIGNATURE);
			if ($found === false)
			{
				break;
			}

			$candidate = unpack(
				'vdisk/vdirectoryDisk/vdiskEntries/ventries/VdirectorySize/VdirectoryOffset/vcommentSize',
				substr($tail, $found + 4, self::END_RECORD_BYTES - 4),
			);
			// The comment closes the file: a signature followed by anything else is a part of some data.
			if ($found + self::END_RECORD_BYTES + $candidate['commentSize'] === strlen($tail))
			{
				$record = $candidate;
				$position = $found;
				break;
			}
			$position = $found - 1;
		}

		if ($record === null)
		{
			throw self::damaged('No end of central directory record');
		}

		$recordOffset = $tailOffset + $position;
		if (
			$record['diskEntries'] === self::ZIP64_MARK_16
			|| $record['entries'] === self::ZIP64_MARK_16
			|| $record['directorySize'] === self::ZIP64_MARK_32
			|| $record['directoryOffset'] === self::ZIP64_MARK_32
			|| (
				$recordOffset >= self::ZIP64_LOCATOR_BYTES
				&& self::readAt($handle, $recordOffset - self::ZIP64_LOCATOR_BYTES, 4) === self::ZIP64_LOCATOR_SIGNATURE
			)
		)
		{
			throw self::tooLarge('Zip64 archive');
		}

		if ($record['disk'] !== 0 || $record['directoryDisk'] !== 0 || $record['diskEntries'] !== $record['entries'])
		{
			throw self::damaged('Multi-volume archive');
		}
		if ($record['entries'] > self::MAX_ENTRIES)
		{
			throw self::tooLarge('Too many entries: ' . $record['entries']);
		}
		if ($record['directorySize'] > self::MAX_DIRECTORY_BYTES)
		{
			throw self::tooLarge('Central directory too large');
		}
		if ($record['directoryOffset'] + $record['directorySize'] > $recordOffset)
		{
			throw self::damaged('The central directory is outside the file');
		}

		return [$record['directoryOffset'], $record['directorySize'], $record['entries']];
	}

	/**
	 * @param resource $handle
	 * @return array<string, array{method: int, compressedSize: int, size: int, offset: int}>
	 */
	private static function directory($handle, int $offset, int $size, int $count): array
	{
		$directory = $size === 0 ? '' : self::readAt($handle, $offset, $size);
		if (strlen($directory) !== $size)
		{
			throw self::damaged('Truncated central directory');
		}

		$entries = [];
		$totalSize = 0;
		$cursor = 0;
		for ($i = 0; $i < $count; $i++)
		{
			if (
				$cursor + self::DIRECTORY_ENTRY_BYTES > $size
				|| substr($directory, $cursor, 4) !== self::DIRECTORY_SIGNATURE
			)
			{
				throw self::damaged('Broken central directory entry');
			}

			$fields = unpack(
				'vflags/vmethod/vtime/vdate/Vcrc/VcompressedSize/Vsize/vnameSize/vextraSize/vcommentSize/vdisk'
				. '/vinternal/Vexternal/Voffset',
				substr($directory, $cursor + 8, self::DIRECTORY_ENTRY_BYTES - 8),
			);
			$name = substr($directory, $cursor + self::DIRECTORY_ENTRY_BYTES, $fields['nameSize']);
			$cursor += self::DIRECTORY_ENTRY_BYTES
				+ $fields['nameSize'] + $fields['extraSize'] + $fields['commentSize'];
			if ($cursor > $size || strlen($name) !== $fields['nameSize'])
			{
				throw self::damaged('Broken central directory entry');
			}

			self::checkEntry($fields, $offset);
			$totalSize += $fields['size'];
			if ($totalSize > self::MAX_TOTAL_BYTES)
			{
				throw self::tooLarge('The parts are too large together');
			}
			if (isset($entries[$name]))
			{
				throw self::damaged('Two parts of one name: ' . $name);
			}

			$entries[$name] = [
				'method' => $fields['method'],
				'compressedSize' => $fields['compressedSize'],
				'size' => $fields['size'],
				'offset' => $fields['offset'],
			];
		}

		return $entries;
	}

	/**
	 * @param array<string, int> $fields
	 */
	private static function checkEntry(array $fields, int $directoryOffset): void
	{
		if (($fields['flags'] & self::FLAG_ENCRYPTED) !== 0)
		{
			throw new ArticleImportException(ArticleImportException::PASSWORD, 'Encrypted zip entry');
		}
		if (
			$fields['compressedSize'] === self::ZIP64_MARK_32
			|| $fields['size'] === self::ZIP64_MARK_32
			|| $fields['offset'] === self::ZIP64_MARK_32
		)
		{
			throw self::tooLarge('Zip64 entry');
		}
		if ($fields['method'] !== self::METHOD_STORED && $fields['method'] !== self::METHOD_DEFLATED)
		{
			throw self::damaged('Unsupported compression method: ' . $fields['method']);
		}
		if ($fields['size'] > self::MAX_ENTRY_BYTES)
		{
			throw self::tooLarge('Part too large: ' . $fields['size']);
		}
		if ($fields['method'] === self::METHOD_STORED && $fields['compressedSize'] !== $fields['size'])
		{
			throw self::damaged('A stored part of two sizes');
		}
		if ($fields['offset'] + self::LOCAL_HEADER_BYTES + $fields['compressedSize'] > $directoryOffset)
		{
			throw self::damaged('A part runs into the directory');
		}
	}

	/**
	 * @param resource $handle
	 */
	private static function oleRefusal($handle): ArticleImportException
	{
		$overlap = strlen(self::OLE_ENCRYPTED_PACKAGE) - 1;
		$offset = 0;
		$previous = '';
		while (true)
		{
			$chunk = self::readAt($handle, $offset, self::SCAN_CHUNK_BYTES);
			if ($chunk === '')
			{
				break;
			}
			if (str_contains($previous . $chunk, self::OLE_ENCRYPTED_PACKAGE))
			{
				return new ArticleImportException(ArticleImportException::PASSWORD, 'Encrypted Office document');
			}

			$previous = substr($chunk, -$overlap);
			$offset += strlen($chunk);
		}

		return self::damaged('An OLE file, not a DOCX');
	}

	/**
	 * @param resource $handle
	 */
	private static function readAt($handle, int $offset, int $length): string
	{
		if ($length <= 0 || fseek($handle, $offset) !== 0)
		{
			return '';
		}

		$data = stream_get_contents($handle, $length);

		return $data === false ? '' : $data;
	}

	private static function damaged(string $message): ArticleImportException
	{
		return new ArticleImportException(ArticleImportException::DAMAGED, $message);
	}

	private static function tooLarge(string $message): ArticleImportException
	{
		return new ArticleImportException(ArticleImportException::TOO_LARGE, $message);
	}
}
