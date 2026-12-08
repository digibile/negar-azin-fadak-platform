<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;

final class Captcha
{
    private static function secret(): string {
        $secret = (string)($GLOBALS['sookar_config']['app']['secret'] ?? '');
        if (strlen($secret) < 48) throw new \RuntimeException('Application secret is not configured');
        return $secret;
    }
    public static function issue(): array {
        $a = random_int(1, 9); $b = random_int(1, 9);
        $nonce = bin2hex(random_bytes(24));
        $expires = time() + 300;
        $payload = rtrim(strtr(base64_encode(json_encode(['a'=>$a,'b'=>$b,'n'=>$nonce,'e'=>$expires], JSON_THROW_ON_ERROR)), '+/', '-_'), '=');
        $mac = hash_hmac('sha256', $payload, self::secret());
        $db = Database::connection();
        $db->prepare('DELETE FROM human_check_challenges WHERE expires_at < UTC_TIMESTAMP() - INTERVAL 1 DAY')->execute();
        $stmt = $db->prepare('INSERT INTO human_check_challenges (nonce_hash, expires_at) VALUES (?, FROM_UNIXTIME(?))');
        $stmt->execute([hash('sha256', $nonce), $expires]);
        return ['challenge'=>$payload.'.'.$mac, 'question'=>"حاصل جمع {$a} + {$b} چند است؟"];
    }
    public static function verify(string $token, string $answer): bool {
        try {
            $parts = explode('.', $token);
            if (count($parts) !== 2 || !hash_equals(hash_hmac('sha256', $parts[0], self::secret()), $parts[1])) return false;
            $raw = strtr($parts[0], '-_', '+/');
            $raw .= str_repeat('=', (4 - strlen($raw) % 4) % 4);
            $data = json_decode((string)base64_decode($raw, true), true, 16, JSON_THROW_ON_ERROR);
            if (!is_array($data) || !preg_match('/^[a-f0-9]{48}$/i', (string)($data['n'] ?? '')) || (int)($data['e'] ?? 0) <= time()) return false;
            $correct = filter_var($answer, FILTER_VALIDATE_INT) !== false && (int)$answer === (int)$data['a'] + (int)$data['b'];
            $db = Database::connection();
            $stmt = $db->prepare('UPDATE human_check_challenges SET attempts=attempts+1, consumed_at=IF(? OR attempts+1>=5, UTC_TIMESTAMP(), consumed_at) WHERE nonce_hash=? AND consumed_at IS NULL AND expires_at>UTC_TIMESTAMP() AND attempts<5');
            $stmt->execute([$correct ? 1 : 0, hash('sha256', $data['n'])]);
            return $correct && $stmt->rowCount() === 1;
        } catch (\Throwable) { return false; }
    }
}
