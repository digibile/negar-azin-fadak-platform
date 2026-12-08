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
 private static function sameTenantUser(array $actor,string $targetUserId): bool {
  $tenantId=(string)($actor['tenantId']??'');
  if($tenantId==='')return false;
  $q=Database::connection()->prepare('SELECT 1 FROM user_tenants WHERE user_id=? AND tenant_id=? LIMIT 1');
  $q->execute([$targetUserId,$tenantId]);return (bool)$q->fetchColumn();
 }
 private static function allowed(array $u,string $p): bool {
  $q=Database::connection()->prepare('SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key=? AND granted=1 LIMIT 1');$q->execute([$u['role'],$p]);return (bool)$q->fetchColumn();
 }
 public static function dispatch(Request $r,string $path,string $method): bool {
  $db=Database::connection();
  if($path==='/api/identity/overview'&&$method==='GET'){
   $u=self::user();if(!self::admin($u)&&!self::allowed($u,'identity.users.read'))Response::json(['error'=>'مجوز مشاهده هویت و دسترسی وجود ندارد'],403);
   $admin=self::admin($u);
   $q=$db->prepare($admin?'SELECT id,email,national_id,full_name,role,status,created_at FROM users ORDER BY created_at DESC LIMIT 500':'SELECT id,email,full_name,role,status,created_at FROM users WHERE id=?');
   $q->execute($admin?[]:[$u['id']]);$users=$q->fetchAll();
   if($admin){
    $roles=$db->query('SELECT r.role_key,r.title,r.description,r.is_system,r.is_active,COUNT(u.id) user_count FROM identity_roles r LEFT JOIN users u ON u.role=r.role_key GROUP BY r.role_key ORDER BY r.title')->fetchAll();
    $permissions=$db->query('SELECT permission_key,title,module_key,action,description,is_active FROM identity_permissions ORDER BY module_key,permission_key')->fetchAll();
    $grants=$db->query('SELECT role_key,permission_key FROM identity_role_permissions WHERE granted=1 ORDER BY role_key,permission_key')->fetchAll();
   }else{
    $q=$db->prepare('SELECT role_key,title,description,is_system,is_active,1 user_count FROM identity_roles WHERE role_key=? LIMIT 1');$q->execute([$u['role']]);$roles=$q->fetchAll();
    $q=$db->prepare('SELECT p.permission_key,p.title,p.module_key,p.action,p.description,p.is_active FROM identity_permissions p JOIN identity_role_permissions rp ON rp.permission_key=p.permission_key AND rp.role_key=? AND rp.granted=1 WHERE p.is_active=1 ORDER BY p.module_key,p.permission_key');$q->execute([$u['role']]);$permissions=$q->fetchAll();
    $q=$db->prepare('SELECT role_key,permission_key FROM identity_role_permissions WHERE role_key=? AND granted=1 ORDER BY permission_key');$q->execute([$u['role']]);$grants=$q->fetchAll();
   }
   $q=$db->prepare($admin?'SELECT id,user_id,tenant_id,ip_address,user_agent,started_at,last_seen_at,expires_at,revoked_at FROM security_sessions ORDER BY last_seen_at DESC LIMIT 200':'SELECT id,user_id,tenant_id,ip_address,user_agent,started_at,last_seen_at,expires_at,revoked_at FROM security_sessions WHERE user_id=? ORDER BY last_seen_at DESC LIMIT 100');
   $q->execute($admin?[]:[$u['id']]);$sessions=$q->fetchAll();
   if($admin){
    $groups=$db->query('SELECT g.id,g.group_key,g.title,g.description,g.is_active,COUNT(gm.user_id) member_count FROM identity_groups g LEFT JOIN identity_group_members gm ON gm.group_id=g.id GROUP BY g.id ORDER BY g.title')->fetchAll();
    $members=$db->query('SELECT gm.group_id,gm.user_id,u.full_name,u.email FROM identity_group_members gm JOIN users u ON u.id=gm.user_id ORDER BY gm.group_id,u.full_name')->fetchAll();
   }else{
    $q=$db->prepare('SELECT g.id,g.group_key,g.title,g.description,g.is_active,1 member_count FROM identity_groups g JOIN identity_group_members gm ON gm.group_id=g.id WHERE gm.user_id=? AND (g.tenant_id=? OR g.tenant_id IS NULL) ORDER BY g.title');$q->execute([$u['id'],$u['tenantId']??'']);$groups=$q->fetchAll();
    $q=$db->prepare('SELECT gm.group_id,gm.user_id,u.full_name,u.email FROM identity_group_members gm JOIN users u ON u.id=gm.user_id JOIN identity_groups g ON g.id=gm.group_id WHERE gm.user_id=? AND (g.tenant_id=? OR g.tenant_id IS NULL) ORDER BY gm.group_id');$q->execute([$u['id'],$u['tenantId']??'']);$members=$q->fetchAll();
   }
   $loginSql=$admin?'SELECT id,user_id,email,success,failure_reason,ip_address,occurred_at FROM security_login_events ORDER BY occurred_at DESC LIMIT 100':'SELECT id,user_id,email,success,failure_reason,ip_address,occurred_at FROM security_login_events WHERE user_id=? ORDER BY occurred_at DESC LIMIT 100';
   $loginQ=$db->prepare($loginSql);$loginQ->execute($admin?[]:[$u['id']]);$logins=$loginQ->fetchAll();
   $auditSql=$admin?'SELECT id,actor_user_id,tenant_id,action,entity_type,entity_id,metadata,ip_address,created_at FROM audit_events ORDER BY created_at DESC LIMIT 200':'SELECT id,actor_user_id,tenant_id,action,entity_type,entity_id,metadata,ip_address,created_at FROM audit_events WHERE actor_user_id=? ORDER BY created_at DESC LIMIT 100';
   $auditQ=$db->prepare($auditSql);$auditQ->execute($admin?[]:[$u['id']]);$auditEvents=$auditQ->fetchAll();
   foreach($auditEvents as &$event){$event['metadata']=json_decode((string)$event['metadata'],true)??[];}unset($event);
   Response::json(['users'=>$users,'roles'=>$roles,'groups'=>$groups,'members'=>$members,'permissions'=>$permissions,'grants'=>$grants,'sessions'=>$sessions,'logins'=>$logins,'auditEvents'=>$auditEvents,'access'=>['canManageRoles'=>$admin,'canManageUsers'=>$admin,'canViewGlobalAudit'=>$admin]]);
  }
  if($path==='/api/identity/roles'&&$method==='POST'){
   self::guard($r,'identity.roles.manage',true);$b=$r->json();$key=(string)($b['roleKey']??'');$title=trim((string)($b['title']??''));
   if(!preg_match('/^[a-z][a-z0-9_-]{1,40}$/D',$key)||$title==='')Response::json(['error'=>'شناسه نقش یا عنوان نامعتبر است'],400);
   try{$q=$db->prepare('INSERT INTO identity_roles(role_key,title,description) VALUES(?,?,?)');$q->execute([$key,$title,trim((string)($b['description']??''))]);Audit::record(self::user(),'identity.role.created','role',$key,['title'=>$title]);Response::json(['roleKey'=>$key,'title'=>$title],201);}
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
    $db->commit();Audit::record(self::user(),'identity.role.permissions_replaced','role',$m[1],['permissionKeys'=>$keys]);Response::json(['roleKey'=>$m[1],'permissionKeys'=>$keys]);
   }catch(\Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
  }
  if(preg_match('#^/api/identity/users/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$#iD',$path,$m)&&$method==='PATCH'){
   $actor=self::guard($r,'identity.users.write');$b=$r->json();$sets=[];$args=[];
   if(!self::admin($actor)&&!self::sameTenantUser($actor,$m[1]))Response::json(['error'=>'کاربر در سازمان فعال شما نیست'],404);
   if(isset($b['fullName'])){$name=trim((string)$b['fullName']);if($name==='')Response::json(['error'=>'نام کاربر معتبر نیست'],400);$sets[]='full_name=?';$args[]=$name;}
   if(!self::admin($actor)&&(isset($b['role'])||isset($b['status'])))Response::json(['error'=>'تغییر نقش یا وضعیت فقط برای مدیر سامانه مجاز است'],403);
   if(isset($b['role'])){$q=$db->prepare('SELECT 1 FROM identity_roles WHERE role_key=? AND is_active=1');$q->execute([(string)$b['role']]);if(!$q->fetchColumn())Response::json(['error'=>'نقش معتبر نیست'],400);$sets[]='role=?';$args[]=$b['role'];}
   if(isset($b['status'])){if(!in_array($b['status'],['active','pending','suspended'],true))Response::json(['error'=>'وضعیت حساب معتبر نیست'],400);$sets[]='status=?';$args[]=$b['status'];}
   if(!$sets)Response::json(['error'=>'هیچ تغییری ارسال نشده است'],400);$args[]=$m[1];$q=$db->prepare('UPDATE users SET '.implode(',',$sets).' WHERE id=?');$q->execute($args);if($q->rowCount()>0)Audit::record($actor,'identity.user.updated','user',$m[1],['fields'=>array_values(array_map(static fn($v)=>str_replace('=?','',$v),$sets))]);
   $q=$db->prepare('SELECT id,email,full_name,role,status,created_at FROM users WHERE id=?');$q->execute([$m[1]]);$out=$q->fetch();if(!$out)Response::json(['error'=>'کاربر پیدا نشد'],404);Response::json($out);
  }
  if(preg_match('#^/api/identity/sessions/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/revoke$#iD',$path,$m)&&$method==='POST'){
   $u=self::guard($r,'identity.users.write');$sql=self::admin($u)?'UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND revoked_at IS NULL':'UPDATE security_sessions SET revoked_at=UTC_TIMESTAMP() WHERE id=? AND user_id=? AND revoked_at IS NULL';
   $q=$db->prepare($sql);$q->execute(self::admin($u)?[$m[1]]:[$m[1],$u['id']]);if(!$q->rowCount())Response::json(['error'=>'نشست فعال پیدا نشد یا اجازه لغو آن را ندارید'],404);Audit::record($u,'identity.session.revoked','session',$m[1]);Response::json(['ok'=>true]);
  }
  if($path==='/api/identity/groups'&&$method==='POST'){
   $actor=self::guard($r,'identity.users.write');$b=$r->json();$key=(string)($b['groupKey']??'');$title=trim((string)($b['title']??''));
   $tenantId=self::admin($actor)?(isset($b['tenantId'])?(string)$b['tenantId']:null):(string)($actor['tenantId']??'');
   if(!self::admin($actor)&&$tenantId==='')Response::json(['error'=>'سازمان فعال برای ایجاد گروه مشخص نیست'],409);
   if($tenantId!==null){$t=$db->prepare("SELECT 1 FROM tenants WHERE id=? AND status='active'");$t->execute([$tenantId]);if(!$t->fetchColumn())Response::json(['error'=>'سازمان فعال معتبر نیست'],400);}
   if(!preg_match('/^[a-z][a-z0-9_-]{1,40}$/D',$key)||$title==='')Response::json(['error'=>'شناسه گروه یا عنوان نامعتبر است'],400);
   try{$q=$db->prepare('INSERT INTO identity_groups(tenant_id,group_key,title,description) VALUES(?,?,?,?)');$q->execute([$tenantId,$key,$title,trim((string)($b['description']??''))]);$groupId=(int)$db->lastInsertId();Audit::record(self::user(),'identity.group.created','group',(string)$groupId,['groupKey'=>$key]);Response::json(['id'=>$groupId,'group_key'=>$key,'title'=>$title],201);}
   catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'این شناسه گروه قبلاً ثبت شده است'],409);throw $e;}
  }
  if(preg_match('#^/api/identity/groups/([0-9]+)/members$#D',$path,$m)&&$method==='POST'){
   self::guard($r,'identity.users.write');$userId=(string)($r->json()['userId']??'');
   if(!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iD',$userId))Response::json(['error'=>'شناسه کاربر معتبر نیست'],400);
   $actor=Auth::user()??[];$groupSql=self::admin($actor)?'SELECT id FROM identity_groups WHERE id=? AND is_active=1':'SELECT id FROM identity_groups WHERE id=? AND tenant_id=? AND is_active=1';$q=$db->prepare($groupSql);$q->execute(self::admin($actor)?[(int)$m[1]]:[(int)$m[1],(string)($actor['tenantId']??'')]);if(!$q->fetch())Response::json(['error'=>'گروه فعال در سازمان شما پیدا نشد'],404);
   $actor=Auth::user()??[];
   if(!self::admin($actor)&&!self::sameTenantUser($actor,$userId))Response::json(['error'=>'کاربر در سازمان فعال شما نیست'],404);
   $q=$db->prepare('SELECT id FROM users WHERE id=?');$q->execute([$userId]);if(!$q->fetch())Response::json(['error'=>'کاربر پیدا نشد'],404);
   $q=$db->prepare('INSERT IGNORE INTO identity_group_members(group_id,user_id) VALUES(?,?)');$q->execute([(int)$m[1],$userId]);
   if($q->rowCount()>0)Audit::record(self::user(),'identity.group.member_added','group',(string)$m[1],['userId'=>$userId]);
   Response::json(['group_id'=>(int)$m[1],'user_id'=>$userId,'alreadyMember'=>$q->rowCount()===0],201);
  }
  if(preg_match('#^/api/identity/groups/([0-9]+)/members/([0-9a-f-]{36})$#iD',$path,$m)&&$method==='DELETE'){
   $actor=self::guard($r,'identity.users.write');
   if(!self::admin($actor)&&!self::sameTenantUser($actor,$m[2]))Response::json(['error'=>'کاربر در سازمان فعال شما نیست'],404);
   $deleteSql=self::admin($actor)?'DELETE FROM identity_group_members WHERE group_id=? AND user_id=?':'DELETE gm FROM identity_group_members gm JOIN identity_groups g ON g.id=gm.group_id WHERE gm.group_id=? AND gm.user_id=? AND g.tenant_id=?';
   $q=$db->prepare($deleteSql);$q->execute(self::admin($actor)?[(int)$m[1],$m[2]]:[(int)$m[1],$m[2],(string)($actor['tenantId']??'')]);
   if(!$q->rowCount())Response::json(['error'=>'عضویت گروه پیدا نشد'],404);Audit::record(self::user(),'identity.group.member_removed','group',(string)$m[1],['userId'=>$m[2]]);Response::json(['ok'=>true]);
  }
  return false;
 }
}
