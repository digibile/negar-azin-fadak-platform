<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;

final class Auth
{
    public static function login(string $email, string $password): ?array {
        $email = mb_strtolower(trim($email), 'UTF-8');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $password === '') return null;
        $db = Database::connection();
        $stmt = $db->prepare("SELECT id,email,full_name,role,password_hash,status FROM users WHERE email=? LIMIT 1");
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        if (!$user || $user['status'] !== 'active' || !password_verify($password, $user['password_hash'])) return null;
        session_regenerate_id(true);
        $csrf = bin2hex(random_bytes(32));
        $_SESSION['user'] = ['id'=>(int)$user['id'],'email'=>$user['email'],'name'=>$user['full_name'],'role'=>$user['role']];
        $_SESSION['csrf'] = $csrf;
        $db->prepare('INSERT INTO security_sessions (session_hash,user_id,expires_at,created_at) VALUES (?,?,UTC_TIMESTAMP()+INTERVAL 8 HOUR,UTC_TIMESTAMP())')
           ->execute([hash('sha256', session_id()), (int)$user['id']]);
        return $_SESSION['user'];
    }
    public static function user(): ?array {
        if (!isset($_SESSION['user']['id'])) return null;
        $db = Database::connection();
        $stmt = $db->prepare("SELECT u.id,u.email,u.full_name,u.role FROM users u JOIN security_sessions s ON s.user_id=u.id WHERE u.id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>UTC_TIMESTAMP() AND u.status='active' LIMIT 1");
        $stmt->execute([(int)$_SESSION['user']['id'], hash('sha256', session_id())]);
        $user = $stmt->fetch();
        return $user ? ['id'=>(int)$user['id'],'email'=>$user['email'],'name'=>$user['full_name'],'role'=>$user['role']] : null;
    }
    public static function requireCsrf(Request $request): void {
        if (in_array($request->method(), ['GET','HEAD','OPTIONS'], true)) return;
        $cookie = (string)($_SESSION['csrf'] ?? '');
        $header = (string)($request->header('X-CSRF-Token') ?? '');
        if ($cookie === '' || $header === '' || !hash_equals($cookie, $header)) {
            \Sookar\Http\Response::json(['error'=>'درخواست امن نیست'], 403);
        }
    }
    public static function csrfToken(): ?string { return isset($_SESSION['user']) ? (string)($_SESSION['csrf'] ?? '') : null; }
    public static function logout(): void {
        if (isset($_SESSION['user']['id'])) {
            Database::connection()->prepare('UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE session_hash=?')->execute([hash('sha256', session_id())]);
        }
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', ['expires'=>time()-42000,'path'=>$p['path'],'domain'=>$p['domain'],'secure'=>$p['secure'],'httponly'=>$p['httponly'],'samesite'=>'Lax']);
        }
        session_destroy();
    }
}
