<?php
declare(strict_types=1);

require __DIR__ . '/../src/bootstrap.php';

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Security\TenantContext;

$db = Database::connection();
$uuid = static function (): string {
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
};

$adminId = $db->query("SELECT id FROM users WHERE email='ci-admin@example.invalid'")->fetchColumn();
if (!is_string($adminId) || $adminId === '') {
    throw new RuntimeException('CI admin user was not created');
}

$tenantA = $uuid();
$tenantB = $uuid();
$insertTenant = $db->prepare("INSERT INTO tenants(id,code,name,status) VALUES(?,?,?,'active')");
$insertTenant->execute([$tenantA, 'ci-tenant-a', 'CI Tenant A']);
$insertTenant->execute([$tenantB, 'ci-tenant-b', 'CI Tenant B']);
$db->prepare('INSERT INTO user_tenants(user_id,tenant_id,is_default) VALUES(?,?,1)')
    ->execute([$adminId, $tenantA]);

$_SERVER['HTTP_X_TENANT_ID'] = $tenantA;
$request = Request::fromGlobals();
$resolved = TenantContext::resolve($request, ['id' => $adminId, 'role' => 'viewer']);
if (($resolved['id'] ?? null) !== $tenantA) {
    throw new RuntimeException('member tenant resolution failed');
}

$_SERVER['HTTP_X_TENANT_ID'] = $tenantB;
if (TenantContext::resolve($request, ['id' => $adminId, 'role' => 'viewer']) !== null) {
    throw new RuntimeException('cross-tenant access was not blocked');
}

$adminResolved = TenantContext::resolve($request, ['id' => $adminId, 'role' => 'admin']);
if (($adminResolved['id'] ?? null) !== $tenantB) {
    throw new RuntimeException('admin tenant selection failed');
}

echo "Tenant context integration checks passed\n";
