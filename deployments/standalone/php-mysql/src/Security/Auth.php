<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;

final class Auth
{
    public static function login(string $email, string $password, ?Request $request = null): ?array {
        $email = strtolower(trim($email));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') return null;
        $db = Database::connection();
        $stmt = $db->prepare("SELECT id,email,full_name,role,password_hash,status FROM users WHERE email=? LIMIT 1");
        $stmt->execute([$email]); $user=$stmt->fetch();
        $ip=(string)($_SERVER['REMOTE_ADDR']??'127.0.0.1');
        if(!filter_var($ip,FILTER_VALIDATE_IP))$ip='127.0.0.1';
        $agent=substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,1000);
        if (!$user || $user['status'] !== 'active' || !password_verify($password, $user['password_hash'])) {
            $db->prepare("INSERT INTO security_login_events(user_id,email,ip_address,user_agent,success,failure_reason,occurred_at) VALUES(?,?,?,?,0,'invalid_credentials_or_inactive_account',UTC_TIMESTAMP())")
               ->execute([$user['id']??null,$email,$ip,$agent]);
            return null;
        }
        $sessionUser=self::loginUser($user);
        if ($request !== null) {
            self::setTenantContext(TenantContext::resolve($request, $sessionUser));
            $sessionUser = self::user() ?? $sessionUser;
        }
        $db->prepare("INSERT INTO security_login_events(user_id,tenant_id,email,ip_address,user_agent,success,occurred_at) VALUES(?,?,?,?,?,1,UTC_TIMESTAMP())")
           ->execute([(string)$user['id'],$sessionUser['tenantId']??null,$email,$ip,$agent]);
        return $sessionUser;
    }
    public static function loginUser(array $user): array {
        $db=Database::connection(); session_regenerate_id(true);
        $csrf=bin2hex(random_bytes(32));
        $sessionId=self::uuid();
        $ip=(string)($_SERVER['REMOTE_ADDR']??'127.0.0.1');
        if(!filter_var($ip,FILTER_VALIDATE_IP))$ip='127.0.0.1';
        $agent=substr((string)($_SERVER['HTTP_USER_AGENT']??''),0,1000);
        $db->prepare("INSERT INTO security_sessions(id,user_id,ip_address,user_agent,started_at,last_seen_at,expires_at) VALUES(?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 8 HOUR)")
           ->execute([$sessionId,(string)$user['id'],$ip,$agent]);
        $_SESSION['user']=['id'=>(string)$user['id'],'email'=>$user['email'],'name'=>$user['full_name'],'role'=>$user['role'],'sessionId'=>$sessionId];
        $_SESSION['csrf']=$csrf;
        return $_SESSION['user'];
    }
    private static function uuid(): string {
        $b=random_bytes(16);$b[6]=chr((ord($b[6])&0x0f)|0x40);$b[8]=chr((ord($b[8])&0x3f)|0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s',str_split(bin2hex($b),4));
    }
    public static function user(): ?array {
        if (!isset($_SESSION['user']['id'])) return null;
        $db = Database::connection();
        $stmt = $db->prepare("SELECT u.id,u.email,u.full_name,u.role,s.tenant_id FROM users u JOIN security_sessions s ON s.user_id=u.id WHERE u.id=? AND s.id=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP() AND u.status='active' LIMIT 1");
        $stmt->execute([(string)$_SESSION['user']['id'], (string)($_SESSION['user']['sessionId']??'')]);
        $user = $stmt->fetch();
        if(!$user)return null; $db->prepare('UPDATE security_sessions SET last_seen_at=UTC_TIMESTAMP() WHERE id=?')->execute([(string)$_SESSION['user']['sessionId']]); return ['id'=>(string)$user['id'],'email'=>$user['email'],'name'=>$user['full_name'],'role'=>$user['role'],'tenantId'=>isset($user['tenant_id'])?(string)$user['tenant_id']:null,'sessionId'=>(string)$_SESSION['user']['sessionId']];
    }
    public static function requireCsrf(Request $request): void {
        if (in_array($request->method(), ['GET','HEAD','OPTIONS'], true)) return;
        $cookie = (string)($_SESSION['csrf'] ?? '');
        $header = (string)($request->header('X-CSRF-Token') ?? '');
        if ($cookie === '' || $header === '' || !hash_equals($cookie, $header)) {
            \Sookar\Http\Response::json(['error'=>'درخواست امن نیست'], 403);
        }
    }
    public static function setTenantContext(?array $tenant): void {
        if (!isset($_SESSION['user']['id'], $_SESSION['user']['sessionId'])) return;
        $tenantId = isset($tenant['id']) ? (string)$tenant['id'] : null;
        $_SESSION['user']['tenantId'] = $tenantId;
        Database::connection()->prepare('UPDATE security_sessions SET tenant_id=? WHERE id=? AND user_id=? AND revoked_at IS NULL')
            ->execute([$tenantId, (string)$_SESSION['user']['sessionId'], (string)$_SESSION['user']['id']]);
    }
    public static function csrfToken(): ?string { return isset($_SESSION['user']) ? (string)($_SESSION['csrf'] ?? '') : null; }
    public static function logout(): void {
        if (isset($_SESSION['user']['id'])) {
            Database::connection()->prepare('UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=?')->execute([(string)($_SESSION['user']['sessionId']??'')]);
        }
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', ['expires'=>time()-42000,'path'=>$p['path'],'domain'=>$p['domain'],'secure'=>$p['secure'],'httponly'=>$p['httponly'],'samesite'=>'Lax']);
        }
        session_destroy();
    }
}
