<?php
declare(strict_types=1);
namespace Sookar\\Security;

use Sookar\\Database\\Database;

final class Audit
{
    private static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }

    public static function record(array $actor, string $action, string $entityType, ?string $entityId = null, array $metadata = []): void
    {
        $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
        if (!filter_var($ip, FILTER_VALIDATE_IP)) $ip = '';
        $agent = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 1000);
        $json = json_encode($metadata, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $db = Database::connection();
        $q = $db->prepare('INSERT INTO audit_events(id,actor_user_id,tenant_id,action,entity_type,entity_id,metadata,ip_address,user_agent,created_at) VALUES(?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())');
        $q->execute([
            self::uuid(),
            (string)($actor['id'] ?? ''),
            isset($actor['tenantId']) ? (string)$actor['tenantId'] : null,
            $action,
            $entityType,
            $entityId,
            $json,
            $ip !== '' ? $ip : null,
            $agent !== '' ? $agent : null,
        ]);
    }
}
