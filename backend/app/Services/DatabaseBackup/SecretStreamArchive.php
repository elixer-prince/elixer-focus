<?php

namespace App\Services\DatabaseBackup;

use RuntimeException;

class SecretStreamArchive
{
    private const CHUNK_BYTES = 65536;

    public function encryptFile(string $plaintextPath, string $ciphertextPath, string $key): void
    {
        $this->assertKey($key);

        $plaintext = fopen($plaintextPath, 'rb');
        $ciphertext = fopen($ciphertextPath, 'wb');

        if ($plaintext === false || $ciphertext === false) {
            if (is_resource($plaintext)) {
                fclose($plaintext);
            }

            if (is_resource($ciphertext)) {
                fclose($ciphertext);
            }

            throw new RuntimeException('Unable to open archive files.');
        }

        if (! chmod($ciphertextPath, 0600)) {
            fclose($plaintext);
            fclose($ciphertext);

            throw new RuntimeException('Unable to secure archive output.');
        }

        try {
            [$state, $header] = sodium_crypto_secretstream_xchacha20poly1305_init_push($key);
            $this->writeAll($ciphertext, $header);
            $chunk = $this->readChunk($plaintext);

            while (true) {
                $nextChunk = $this->readChunk($plaintext);
                $isFinal = $nextChunk === '' && feof($plaintext);
                $tag = $isFinal
                    ? SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL
                    : SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE;
                $payload = sodium_crypto_secretstream_xchacha20poly1305_push($state, $chunk, '', $tag);

                $this->writeAll($ciphertext, pack('N', strlen($payload)).$payload);

                if ($isFinal) {
                    break;
                }

                $chunk = $nextChunk;
            }
        } finally {
            fclose($plaintext);
            fclose($ciphertext);
        }
    }

    public function decryptFile(string $ciphertextPath, string $plaintextPath, string $key): void
    {
        $this->assertKey($key);

        $ciphertext = fopen($ciphertextPath, 'rb');
        $plaintext = fopen($plaintextPath, 'wb');

        if ($ciphertext === false || $plaintext === false) {
            if (is_resource($ciphertext)) {
                fclose($ciphertext);
            }

            if (is_resource($plaintext)) {
                fclose($plaintext);
            }

            throw new RuntimeException('Unable to open archive files.');
        }

        if (! chmod($plaintextPath, 0600)) {
            fclose($ciphertext);
            fclose($plaintext);

            throw new RuntimeException('Unable to secure archive output.');
        }

        try {
            $header = $this->readExact(
                $ciphertext,
                SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES,
            );

            if ($header === null) {
                throw new RuntimeException('Invalid encrypted archive.');
            }

            try {
                $state = sodium_crypto_secretstream_xchacha20poly1305_init_pull($header, $key);
            } catch (\SodiumException) {
                throw new RuntimeException('Invalid encrypted archive.');
            }

            $sawFinal = false;

            while (! $sawFinal) {
                $prefix = $this->readExact($ciphertext, 4);

                if ($prefix === null) {
                    throw new RuntimeException('Invalid encrypted archive.');
                }

                $length = unpack('Nlength', $prefix)['length'];
                $minimumLength = SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_ABYTES;
                $maximumLength = self::CHUNK_BYTES + $minimumLength;

                if ($length < $minimumLength || $length > $maximumLength) {
                    throw new RuntimeException('Invalid encrypted archive.');
                }

                $payload = $this->readExact($ciphertext, $length);

                if ($payload === null) {
                    throw new RuntimeException('Invalid encrypted archive.');
                }

                try {
                    [$message, $tag] = sodium_crypto_secretstream_xchacha20poly1305_pull($state, $payload);
                } catch (\SodiumException) {
                    throw new RuntimeException('Invalid encrypted archive.');
                }

                if ($message === false || strlen($message) > self::CHUNK_BYTES) {
                    throw new RuntimeException('Invalid encrypted archive.');
                }

                if ($tag === SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_FINAL) {
                    $sawFinal = true;
                } elseif ($tag !== SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_TAG_MESSAGE) {
                    throw new RuntimeException('Invalid encrypted archive.');
                }

                $this->writeAll($plaintext, $message);
            }

            $trailingByte = fread($ciphertext, 1);

            if ($trailingByte === false || $trailingByte !== '' || ! feof($ciphertext)) {
                throw new RuntimeException('Invalid encrypted archive.');
            }
        } finally {
            fclose($ciphertext);
            fclose($plaintext);
        }
    }

    private function assertKey(string $key): void
    {
        if (strlen($key) !== SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_KEYBYTES) {
            throw new RuntimeException('Invalid archive encryption key.');
        }
    }

    /** @param resource $stream */
    private function readChunk($stream): string
    {
        $chunk = '';

        while (strlen($chunk) < self::CHUNK_BYTES && ! feof($stream)) {
            $part = fread($stream, self::CHUNK_BYTES - strlen($chunk));

            if ($part === false) {
                throw new RuntimeException('Unable to read archive input.');
            }

            if ($part === '' && ! feof($stream)) {
                throw new RuntimeException('Unable to read archive input.');
            }

            $chunk .= $part;
        }

        return $chunk;
    }

    /** @param resource $stream */
    private function readExact($stream, int $length): ?string
    {
        $bytes = '';

        while (strlen($bytes) < $length) {
            $part = fread($stream, $length - strlen($bytes));

            if ($part === false) {
                throw new RuntimeException('Unable to read encrypted archive.');
            }

            if ($part === '') {
                if (! feof($stream)) {
                    throw new RuntimeException('Unable to read encrypted archive.');
                }

                if ($bytes === '') {
                    return null;
                }

                throw new RuntimeException('Invalid encrypted archive.');
            }

            $bytes .= $part;
        }

        return $bytes;
    }

    /** @param resource $stream */
    private function writeAll($stream, string $bytes): void
    {
        $offset = 0;
        $length = strlen($bytes);

        while ($offset < $length) {
            $written = fwrite($stream, substr($bytes, $offset));

            if ($written === false || $written === 0) {
                throw new RuntimeException('Unable to write archive output.');
            }

            $offset += $written;
        }
    }
}
