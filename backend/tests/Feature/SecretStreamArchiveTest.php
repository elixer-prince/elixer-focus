<?php

namespace Tests\Feature;

use App\Services\DatabaseBackup\SecretStreamArchive;
use RuntimeException;
use Tests\TestCase;

class SecretStreamArchiveTest extends TestCase
{
    private string $key;

    private SecretStreamArchive $archive;

    protected function setUp(): void
    {
        parent::setUp();

        $this->key = random_bytes(SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_KEYBYTES);
        $this->archive = new SecretStreamArchive;
    }

    public function test_round_trips_empty_and_chunk_boundary_plaintext(): void
    {
        foreach ([0, 65536, 65537] as $size) {
            $plaintext = $this->temporaryFile($size === 0 ? '' : random_bytes($size));
            $ciphertext = $this->temporaryFile('');
            $restored = $this->temporaryFile('');

            $this->archive->encryptFile($plaintext, $ciphertext, $this->key);
            $this->archive->decryptFile($ciphertext, $restored, $this->key);

            $this->assertSame(file_get_contents($plaintext), file_get_contents($restored));

            unlink($plaintext);
            unlink($ciphertext);
            unlink($restored);
        }
    }

    public function test_frames_have_four_byte_big_endian_ciphertext_lengths(): void
    {
        $plaintext = $this->temporaryFile('payload');
        $ciphertext = $this->temporaryFile('');
        $this->archive->encryptFile($plaintext, $ciphertext, $this->key);

        $bytes = file_get_contents($ciphertext);
        $headerBytes = SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES;
        $prefix = substr($bytes, $headerBytes, 4);
        $length = unpack('Nlength', $prefix)['length'];
        $payload = substr($bytes, $headerBytes + 4);

        $this->assertSame(strlen($payload), $length);
        $this->assertSame(strlen('payload') + SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_ABYTES, $length);

        unlink($plaintext);
        unlink($ciphertext);
    }

    public function test_rejects_truncated_prefix_payload_missing_final_and_trailing_bytes(): void
    {
        $plaintext = $this->temporaryFile('payload');
        $validArchive = $this->temporaryFile('');
        $this->archive->encryptFile($plaintext, $validArchive, $this->key);
        $bytes = file_get_contents($validArchive);
        $headerBytes = SODIUM_CRYPTO_SECRETSTREAM_XCHACHA20POLY1305_HEADERBYTES;

        $invalidArchives = [
            substr($bytes, 0, $headerBytes + 2),
            substr($bytes, 0, -1),
            substr($bytes, 0, $headerBytes),
            $bytes.'x',
            substr($bytes, 0, $headerBytes).pack('N', 0),
            substr($bytes, 0, $headerBytes).pack('N', 65554),
        ];

        foreach ($invalidArchives as $invalidBytes) {
            $invalidArchive = $this->temporaryFile($invalidBytes);
            $restored = $this->temporaryFile('');

            try {
                $this->archive->decryptFile($invalidArchive, $restored, $this->key);
                $this->fail('Malformed encrypted archive was accepted.');
            } catch (RuntimeException) {
                $this->assertTrue(true);
            } finally {
                unlink($invalidArchive);
                unlink($restored);
            }
        }

        unlink($plaintext);
        unlink($validArchive);
    }

    private function temporaryFile(string $contents): string
    {
        $path = tempnam(sys_get_temp_dir(), 'backup-test-');
        file_put_contents($path, $contents);

        return $path;
    }
}
