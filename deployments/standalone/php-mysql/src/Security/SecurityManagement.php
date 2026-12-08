<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class SecurityManagement
{
    private static function uuid(): string
    {
        $b=random_bytes(16);$b[6]=chr((ord($b[6])&0x0f)|0x40);$b[8]=chr((ord($b[8])&0x3f)|0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s',str_split(bin2hex($b),4));
    }
    private static function context(Request $request): array
    {
        $user=Auth::user();if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        $tenant=TenantContext::resolve($request,$user);if(!$tenant)Response::json(['error'=>'محدوده سازمانی معتبر پیدا نشد'],403);
        if(($user['role']??'')!=='admin'){
            $q=Database::connection()->prepare("SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key='users:manage' AND granted=1 LIMIT 1");
            $q->execute([(string)$user['role']]);if(!$q->fetchColumn())Response::json(['error'=>'مجوز مدیریت امنیت کاربران وجود ندارد'],403);
        }
        return [$user,$tenant];
    }
    private static function guard(Request $request): array
    {
        [$user,$tenant]=self::context($request);Auth::requireCsrf($request);return [$user,$tenant];
    }
    private static function audit(array $user,string $tenantId,string $action,string $type,string $id,array $metadata=[]): void
    {
        Audit::record(['id'=>$user['id'],'tenantId'=>$tenantId],$action,$type,$id,$metadata);
    }
    private static function belongs(string $userId,string $tenantId): bool
    {
        $q=Database::connection()->prepare('SELECT 1 FROM user_tenants WHERE user_id=? AND tenant_id=? LIMIT 1');
        $q->execute([$userId,$tenantId]);return (bool)$q->fetchColumn();
    }

    public static function dispatch(Request $request,string $path,string $method): bool
    {
        $db=Database::connection();
        if($path==='/api/security/overview'&&$method==='GET'){
            [, $t]=self::context($request);$tenant=(string)$t['id'];
            $queries=[
                'users'=>$db->prepare('SELECT u.id,u.email,u.full_name,u.role,u.status,u.created_at FROM users u JOIN user_tenants ut ON ut.user_id=u.id WHERE ut.tenant_id=? ORDER BY u.created_at DESC'),
                'roles'=>$db->prepare('SELECT u.role,COUNT(*) AS user_count FROM users u JOIN user_tenants ut ON ut.user_id=u.id WHERE ut.tenant_id=? GROUP BY u.role ORDER BY u.role'),
                'sessions'=>$db->prepare('SELECT id,user_id,ip_address,user_agent,started_at,last_seen_at,expires_at,revoked_at FROM security_sessions WHERE tenant_id=? ORDER BY last_seen_at DESC LIMIT 100'),
                'logins'=>$db->prepare('SELECT id,user_id,email,success,failure_reason,ip_address,occurred_at FROM security_login_events WHERE tenant_id=? ORDER BY occurred_at DESC LIMIT 100'),
                'policies'=>$db->prepare('SELECT * FROM security_policies WHERE tenant_id=? ORDER BY policy_key')
            ];
            $out=[];foreach($queries as $key=>$q){$q->execute([$tenant]);$out[$key]=$q->fetchAll();}
            Response::json($out);
        }

        if(preg_match('#^/api/security/users/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$id=$m[1];
            if(!self::belongs($id,(string)$t['id']))Response::json(['error'=>'کاربر در این محدوده سازمانی پیدا نشد'],404);
            $b=$request->json();$name=array_key_exists('fullName',$b)?(is_string($b['fullName'])?trim($b['fullName']):null):null;
            $role=array_key_exists('role',$b)?self::clean($b['role']):null;$status=array_key_exists('status',$b)?self::clean($b['status']):null;
            if(array_key_exists('fullName',$b)&&(!$name||strlen($name)>190))Response::json(['error'=>'نام کاربر معتبر نیست'],400);
            if($role!==null){$q=$db->prepare('SELECT 1 FROM identity_roles WHERE role_key=? AND is_active=1');$q->execute([$role]);if(!$q->fetchColumn())Response::json(['error'=>'نقش انتخاب‌شده معتبر نیست'],400);}
            if($status!==null&&!in_array($status,['active','pending','suspended'],true))Response::json(['error'=>'وضعیت حساب معتبر نیست'],400);
            $q=$db->prepare('SELECT id,email,full_name,role,status FROM users WHERE id=?');$q->execute([$id]);$before=$q->fetch();
            $q=$db->prepare('UPDATE users SET full_name=COALESCE(?,full_name),role=COALESCE(?,role),status=COALESCE(?,status),updated_at=UTC_TIMESTAMP() WHERE id=?');
            $q->execute([$name,$role,$status,$id]);$q=$db->prepare('SELECT id,email,full_name,role,status,created_at FROM users WHERE id=?');$q->execute([$id]);$after=$q->fetch();
            self::audit($user,(string)$t['id'],'security.user.updated','user',$id,['before'=>$before,'after'=>$after]);Response::json($after);
        }

        if(preg_match('#^/api/security/sessions/([a-f0-9-]{36})/revoke$#iD',$path,$m)&&$method==='POST'){
            [$user,$t]=self::guard($request);$id=$m[1];
            $q=$db->prepare('UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=? AND revoked_at IS NULL');
            $q->execute([$id,$t['id']]);if(!$q->rowCount())Response::json(['error'=>'نشست فعال در این محدوده پیدا نشد'],404);
            self::audit($user,(string)$t['id'],'security.session.revoked','security-session',$id);Response::json(['ok'=>true,'id'=>$id]);
        }

        if(preg_match('#^/api/security/policies/([a-zA-Z0-9._:-]{1,120})$#D',$path,$m)&&$method==='PUT'){
            [$user,$t]=self::guard($request);$key=$m[1];$b=$request->json();
            $title=is_string($b['title']??null)?trim($b['title']):$key;if($title==='')$title=$key;
            $enabled=filter_var($b['enabled']??false,FILTER_VALIDATE_BOOLEAN);
            $config=$b['config']??new \stdClass();
            if(!is_array($config)&&!is_object($config))Response::json(['error'=>'پیکربندی سیاست امنیتی باید ساختاریافته باشد'],400);
            $json=json_encode($config,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
            $id=self::uuid();$q=$db->prepare('INSERT INTO security_policies(id,tenant_id,policy_key,title,enabled,config) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title),enabled=VALUES(enabled),config=VALUES(config),updated_at=UTC_TIMESTAMP()');
            $q->execute([$id,$t['id'],$key,$title,$enabled?1:0,$json]);
            $q=$db->prepare('SELECT * FROM security_policies WHERE tenant_id=? AND policy_key=?');$q->execute([$t['id'],$key]);$row=$q->fetch();
            self::audit($user,(string)$t['id'],'security.policy.updated','security-policy',(string)$row['id'],['key'=>$key,'enabled'=>$enabled]);Response::json($row);
        }

        return false;
    }

    private static function clean(mixed $value): ?string
    {
        if(!is_string($value))return null;$value=trim($value);return $value===''?null:$value;
    }
}
