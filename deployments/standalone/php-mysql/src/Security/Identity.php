<?php
declare(strict_types=1);
namespace Sookar\Security;
use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;
final class Identity {
 private static function user(): array { $u=Auth::user(); if(!$u) Response::json(['error'=>'احراز هویت لازم است'],401); return $u; }
 private static function admin(array $u): bool { return ($u['role']??'')==='admin'; }
 private static function guard(Request $r,string $permission,bool $adminOnly=false): array {
  $u=self::user(); Auth::requireCsrf($r);
  if(($adminOnly&&!self::admin($u))||(!self::admin($u)&&!self::allowed($u,$permission))) Response::json(['error'=>'دسترسی کافی نیست'],403);
  return $u;
 }
 private static function allowed(array $u,string $p): bool {
  $q=Database::connection()->prepare('SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key=? AND granted=1 LIMIT 1');$q->execute([$u['role'],$p]);return (bool)$q->fetchColumn();
 }
 public static function dispatch(Request $r,string $path,string $method): bool {
  $db=Database::connection();
  if($path==='/api/identity/overview'&&$method==='GET'){
   $u=self::user();if(!self::admin($u)&&!self::allowed($u,'identity.users.read'))Response::json(['error'=>'مجوز مشاهده هویت و دسترسی وجود ندارد'],403);
   $admin=self::admin($u);
   $q=$db->prepare($admin?'SELECT id,email,full_name,role,status,created_at FROM users ORDER BY created_at DESC LIMIT 500':'SELECT id,email,full_name,role,status,created_at FROM users WHERE id=?');
   $q->execute($admin?[]:[$u['id']]);$users=$q->fetchAll();
   $roles=$db->query('SELECT r.role_key,r.title,r.description,r.is_system,r.is_active,COUNT(u.id) user_count FROM identity_roles r LEFT JOIN users u ON u.role=r.role_key GROUP BY r.role_key ORDER BY r.title')->fetchAll();
   $permissions=$db->query('SELECT permission_key,title,module_key,action,description,is_active FROM identity_permissions ORDER BY module_key,permission_key')->fetchAll();
   $grants=$db->query('SELECT role_key,permission_key FROM identity_role_permissions WHERE granted=1 ORDER BY role_key,permission_key')->fetchAll();
   $q=$db->prepare($admin?'SELECT id,user_id,session_hash,created_at,last_seen_at,expires_at,revoked_at FROM security_sessions ORDER BY created_at DESC LIMIT 200':'SELECT id,user_id,session_hash,created_at,last_seen_at,expires_at,revoked_at FROM security_sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 100');
   $q->execute($admin?[]:[$u['id']]);Response::json(['users'=>$users,'roles'=>$roles,'permissions'=>$permissions,'grants'=>$grants,'sessions'=>$q->fetchAll(),'access'=>['canManageRoles'=>$admin,'canManageUsers'=>$admin,'canViewGlobalAudit'=>$admin]]);
  }
  if($path==='/api/identity/roles'&&$method==='POST'){
   self::guard($r,'identity.roles.manage',true);$b=$r->json();$key=(string)($b['roleKey']??'');$title=trim((string)($b['title']??''));
   if(!preg_match('/^[a-z][a-z0-9_-]{1,40}$/D',$key)||$title==='')Response::json(['error'=>'شناسه نقش یا عنوان نامعتبر است'],400);
   try{$q=$db->prepare('INSERT INTO identity_roles(role_key,title,description) VALUES(?,?,?)');$q->execute([$key,$title,trim((string)($b['description']??''))]);Response::json(['roleKey'=>$key,'title'=>$title],201);}
   catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'این شناسه نقش قبلاً ثبت شده است'],409);throw $e;}
  }
  if(preg_match('#^/api/identity/roles/([a-z][a-z0-9_-]{1,40})/permissions$#D',$path,$m)&&$method==='PUT'){
   self::guard($r,'identity.roles.manage',true);$keys=$r->json()['permissionKeys']??null;
   if(!is_array($keys)||count($keys)>500||array_filter($keys,fn($v)=>!is_string($v)))Response::json(['error'=>'فهرست مجوزها معتبر نیست'],400);
   $keys=array_values(array_unique($keys));
   try{$db->beginTransaction();$q=$db->prepare('SELECT role_key FROM identity_roles WHERE role_key=? AND is_active=1 FOR UPDATE');$q->execute([$m[1]]);
    if(!$q->fetch()){$db->rollBack();Response::json(['error'=>'نقش فعال پیدا نشد'],404);}
    if($keys){$marks=implode(',',array_fill(0,count($keys),'?'));$q=$db->prepare("SELECT permission_key FROM identity_permissions WHERE is_active=1 AND permission_key IN ($marks)");$q->execute($keys);if(count($q->fetchAll())!==count($keys)){$db->rollBack();Response::json(['error'=>'یک یا چند مجوز معتبر نیست یا غیرفعال است'],400);}}
    $q=$db->prepare('DELETE FROM identity_role_permissions WHERE role_key=?');$q->execute([$m[1]]);
    if($keys){$q=$db->prepare('INSERT INTO identity_role_permissions(role_key,permission_key,granted) VALUES '.implode(',',array_fill(0,count($keys),'(?,?,1)')));$args=[];foreach($keys as $k){$args[]=$m[1];$args[]=$k;}$q->execute($args);}
    $db->commit();Response::json(['roleKey'=>$m[1],'permissionKeys'=>$keys]);
   }catch(\Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
  }
  if(preg_match('#^/api/identity/users/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$#iD',$path,$m)&&$method==='PATCH'){
   $actor=self::guard($r,'identity.users.write');$b=$r->json();$sets=[];$args=[];
   if(isset($b['fullName'])){$name=trim((string)$b['fullName']);if($name==='')Response::json(['error'=>'نام کاربر معتبر نیست'],400);$sets[]='full_name=?';$args[]=$name;}
   if(!self::admin($actor)&&(isset($b['role'])||isset($b['status'])))Response::json(['error'=>'تغییر نقش یا وضعیت فقط برای مدیر سامانه مجاز است'],403);
   if(isset($b['role'])){$q=$db->prepare('SELECT 1 FROM identity_roles WHERE role_key=? AND is_active=1');$q->execute([(string)$b['role']]);if(!$q->fetchColumn())Response::json(['error'=>'نقش معتبر نیست'],400);$sets[]='role=?';$args[]=$b['role'];}
   if(isset($b['status'])){if(!in_array($b['status'],['active','pending','suspended'],true))Response::json(['error'=>'وضعیت حساب معتبر نیست'],400);$sets[]='status=?';$args[]=$b['status'];}
   if(!$sets)Response::json(['error'=>'هیچ تغییری ارسال نشده است'],400);$args[]=$m[1];$q=$db->prepare('UPDATE users SET '.implode(',',$sets).' WHERE id=?');$q->execute($args);
   $q=$db->prepare('SELECT id,email,full_name,role,status,created_at FROM users WHERE id=?');$q->execute([$m[1]]);$out=$q->fetch();if(!$out)Response::json(['error'=>'کاربر پیدا نشد'],404);Response::json($out);
  }
  if(preg_match('#^/api/identity/sessions/([0-9]+)/revoke$#D',$path,$m)&&$method==='POST'){
   $u=self::guard($r,'identity.users.write');$sql=self::admin($u)?'UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND revoked_at IS NULL':'UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND user_id=? AND revoked_at IS NULL';
   $q=$db->prepare($sql);$q->execute(self::admin($u)?[(int)$m[1]]:[$m[1],$u['id']]);if(!$q->rowCount())Response::json(['error'=>'نشست فعال پیدا نشد یا اجازه لغو آن را ندارید'],404);Response::json(['ok'=>true]);
  }
  return false;
 }
}
