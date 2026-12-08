<?php
declare(strict_types=1);

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Security\Auth;

require __DIR__ . '/../src/bootstrap.php';

$db = Database::connection();
$uuid = static function (): string {
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
};

$userId = $uuid();
$otherUserId = $uuid();
$tenantA = $uuid();
$tenantB = $uuid();
$email = 'tenant-login-' . bin2hex(random_bytes(5)) . '@example.invalid';
$password = 'Tenant-login-test-123';

try {
    $db->prepare("INSERT INTO users(id,email,password_hash,full_name,role,status) VALUES(?,?,?,?,?,?)")
        ->execute([$userId, $email, password_hash($password, PASSWORD_DEFAULT), 'Tenant Login Test', 'viewer', 'active']);
    $db->prepare("INSERT INTO tenants(id,code,name,status) VALUES(?,?,?,'active')")
        ->execute([$tenantA, 'login-a-' . bin2hex(random_bytes(4)), 'Login Tenant A']);
    $db->prepare("INSERT INTO tenants(id,code,name,status) VALUES(?,?,?,'active')")
        ->execute([$tenantB, 'login-b-' . bin2hex(random_bytes(4)), 'Login Tenant B']);
    $db->prepare('INSERT INTO user_tenants(user_id,tenant_id,is_default) VALUES(?,?,1)')
        ->execute([$userId, $tenantA]);
    $db->prepare("INSERT INTO users(id,email,password_hash,full_name,role,status) VALUES(?,?,?,?,?,?)")
        ->execute([$otherUserId, 'tenant-other-' . bin2hex(random_bytes(5)) . '@example.invalid', password_hash('Other-user-test-123', PASSWORD_DEFAULT), 'Other Tenant User', 'viewer', 'active']);
    $db->prepare('INSERT INTO user_tenants(user_id,tenant_id,is_default) VALUES(?,?,1)')->execute([$otherUserId, $tenantB]);

    $_SERVER['HTTP_X_TENANT_ID'] = $tenantA;
    $request = Request::fromGlobals();
    $loggedIn = Auth::login($email, $password, $request);
    if (!$loggedIn || ($loggedIn['tenantId'] ?? null) !== $tenantA) {
        throw new RuntimeException('Password login did not bind the selected tenant to the session.');
    }

    $authenticated = Auth::user();
    if (($authenticated['tenantId'] ?? null) !== $tenantA) {
        throw new RuntimeException('Authenticated identity did not return its session tenant.');
    }

    $q = $db->prepare('SELECT tenant_id FROM security_sessions WHERE id=? AND user_id=?');
    $q->execute([$authenticated['sessionId'], $userId]);
    if ($q->fetchColumn() !== $tenantA) {
        throw new RuntimeException('Database session tenant attribution is missing.');
    }

    $method = new ReflectionMethod(Sookar\\Security\\Identity::class, 'sameTenantUser');
    if ($method->invoke(null, $authenticated, $otherUserId) !== false) throw new RuntimeException('Cross-tenant user mutation guard accepted another tenant user.');
    if ($method->invoke(null, $authenticated, $userId) !== true) throw new RuntimeException('Same-tenant user mutation guard rejected a tenant member.');

    $_SERVER['HTTP_X_TENANT_ID'] = $tenantB;
    if (Sookar\Security\TenantContext::resolve(Request::fromGlobals(), ['id' => $userId, 'role' => 'viewer']) !== null) {
        throw new RuntimeException('Cross-tenant selection was not rejected.');
    }

    $q = $db->prepare('SELECT tenant_id FROM security_login_events WHERE user_id=? AND success=1 ORDER BY occurred_at DESC LIMIT 1');
    $q->execute([$userId]);
    if ($q->fetchColumn() !== $tenantA) {
        throw new RuntimeException('Successful login event tenant attribution is missing.');
    }

    Auth::logout();
    echo "PHP_AUTH_TENANT_CONTEXT_OK\n";
} finally {
    $db->prepare('DELETE FROM users WHERE id IN (?,?)')->execute([$userId, $otherUserId]);
    $db->prepare('DELETE FROM tenants WHERE id IN (?,?)')->execute([$tenantA, $tenantB]);
}
