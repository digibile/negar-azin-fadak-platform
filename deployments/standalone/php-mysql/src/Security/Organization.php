<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class Organization
{
    private static function uuid(): string
    {
        $b=random_bytes(16);$b[6]=chr((ord($b[6])&0x0f)|0x40);$b[8]=chr((ord($b[8])&0x3f)|0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s',str_split(bin2hex($b),4));
    }
    private static function clean(mixed $value): ?string
    {
        if(!is_string($value))return null;
        $value=trim($value);
        return $value===''?null:$value;
    }
    private static function json(mixed $value): string
    {
        return json_encode($value??new \stdClass(),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    }
    private static function context(Request $request): array
    {
        $user=Auth::user();
        if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        $tenant=TenantContext::resolve($request,$user);
        if(!$tenant)Response::json(['error'=>'محدوده سازمانی معتبر پیدا نشد'],403);
        return [$user,$tenant];
    }
    private static function guard(Request $request): array
    {
        $user=Auth::user();
        if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        Auth::requireCsrf($request);
        $tenant=TenantContext::resolve($request,$user);
        if(!$tenant)Response::json(['error'=>'محدوده سازمانی معتبر پیدا نشد'],403);
        return [$user,$tenant];
    }
    private static function audit(array $user,string $tenantId,string $action,string $type,string $id,array $metadata=[]): void
    {
        Audit::record(['id'=>$user['id'],'tenantId'=>$tenantId],$action,$type,$id,$metadata);
    }
    private static function belongs(string $table,string $id,string $tenantId): bool
    {
        $q=Database::connection()->prepare("SELECT 1 FROM {$table} WHERE id=? AND tenant_id=? LIMIT 1");
        $q->execute([$id,$tenantId]);return (bool)$q->fetchColumn();
    }
    private static function noEntityCycle(string $id,?string $parentId,string $tenantId): void
    {
        if($parentId===null)return;
        if($id===$parentId)Response::json(['error'=>'موجودیت نمی‌تواند والد خودش باشد'],400);
        $q=Database::connection()->prepare('WITH RECURSIVE descendants(id) AS (SELECT id FROM organization_entities WHERE parent_id=? AND tenant_id=? UNION ALL SELECT e.id FROM organization_entities e JOIN descendants d ON e.parent_id=d.id WHERE e.tenant_id=?) SELECT 1 FROM descendants WHERE id=? LIMIT 1');
        $q->execute([$id,$tenantId,$tenantId,$parentId]);
        if($q->fetchColumn())Response::json(['error'=>'انتخاب این والد باعث ایجاد چرخه در ساختار سازمان می‌شود'],400);
    }
    private static function noCenterCycle(string $id,?string $parentId,string $tenantId): void
    {
        if($parentId===null)return;
        if($id===$parentId)Response::json(['error'=>'مرکز نمی‌تواند والد خودش باشد'],400);
        $q=Database::connection()->prepare('WITH RECURSIVE descendants(id) AS (SELECT id FROM organization_centers WHERE parent_id=? AND tenant_id=? UNION ALL SELECT c.id FROM organization_centers c JOIN descendants d ON c.parent_id=d.id WHERE c.tenant_id=?) SELECT 1 FROM descendants WHERE id=? LIMIT 1');
        $q->execute([$id,$tenantId,$tenantId,$parentId]);
        if($q->fetchColumn())Response::json(['error'=>'انتخاب این والد باعث ایجاد چرخه در مراکز می‌شود'],400);
    }

    public static function dispatch(Request $request,string $path,string $method): bool
    {
        $db=Database::connection();

        if($path==='/api/organization/overview'&&$method==='GET'){
            [, $t]=self::context($request);$tenantId=(string)$t['id'];
            $queries=[
                'organizations'=>$db->prepare('SELECT * FROM organizations WHERE tenant_id=? ORDER BY created_at'),
                'entities'=>$db->prepare('SELECT e.*,o.name AS organization_name FROM organization_entities e LEFT JOIN organizations o ON o.id=e.organization_id WHERE e.tenant_id=? ORDER BY e.entity_type,e.name'),
                'centers'=>$db->prepare('SELECT * FROM organization_centers WHERE tenant_id=? ORDER BY center_type,name'),
                'ownership'=>$db->prepare('SELECT oo.*,a.name AS owner_name,b.name AS owned_name FROM organization_ownership oo JOIN organization_entities a ON a.id=oo.owner_entity_id JOIN organization_entities b ON b.id=oo.owned_entity_id WHERE oo.tenant_id=? ORDER BY a.name,b.name'),
                'settings'=>$db->prepare('SELECT * FROM organization_settings WHERE tenant_id=? ORDER BY setting_key')
            ];
            $result=[];foreach($queries as $key=>$q){$q->execute([$tenantId]);$result[$key]=$q->fetchAll();}
            Response::json($result);
        }

        if($path==='/api/organization/organizations'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();
            $code=self::clean($b['code']??null);$name=self::clean($b['name']??null);
            if(!$code||!$name)Response::json(['error'=>'کد و نام سازمان الزامی است'],400);
            if(strlen($code)>100||strlen($name)>190)Response::json(['error'=>'کد یا نام سازمان بیش از حد طولانی است'],400);
            $id=self::uuid();
            $q=$db->prepare('INSERT INTO organizations(id,tenant_id,code,name,organization_type,national_id,registration_no,economic_code) VALUES(?,?,?,?,?,?,?,?)');
            try{$q->execute([$id,$t['id'],$code,$name,self::clean($b['organizationType']??null)??'company',self::clean($b['nationalId']??null),self::clean($b['registrationNo']??null),self::clean($b['economicCode']??null)]);}
            catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کد سازمان تکراری است'],409);throw $e;}
            self::audit($user,(string)$t['id'],'organization.created','organization',$id,['code'=>$code,'name'=>$name]);
            $q=$db->prepare('SELECT * FROM organizations WHERE id=?');$q->execute([$id]);Response::json($q->fetch(),201);
        }

        if(preg_match('#^/api/organization/organizations/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$b=$request->json();$id=$m[1];
            if(!self::belongs('organizations',$id,(string)$t['id']))Response::json(['error'=>'سازمان پیدا نشد'],404);
            $q=$db->prepare('UPDATE organizations SET name=COALESCE(?,name),organization_type=COALESCE(?,organization_type),national_id=?,registration_no=?,economic_code=?,status=COALESCE(?,status),updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?');
            $q->execute([self::clean($b['name']??null),self::clean($b['organizationType']??null),self::clean($b['nationalId']??null),self::clean($b['registrationNo']??null),self::clean($b['economicCode']??null),self::clean($b['status']??null),$id,$t['id']]);
            self::audit($user,(string)$t['id'],'organization.updated','organization',$id);
            $q=$db->prepare('SELECT * FROM organizations WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);Response::json($q->fetch());
        }

        if(preg_match('#^/api/organization/organizations/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='DELETE'){
            [$user,$t]=self::guard($request);$id=$m[1];
            if(!self::belongs('organizations',$id,(string)$t['id']))Response::json(['error'=>'سازمان پیدا نشد'],404);
            foreach(['organization_entities','organization_centers'] as $table){$q=$db->prepare("SELECT 1 FROM {$table} WHERE organization_id=? AND tenant_id=? LIMIT 1");$q->execute([$id,$t['id']]);if($q->fetchColumn())Response::json(['error'=>'این سازمان هنوز موجودیت یا مرکز مدیریتی وابسته دارد؛ ابتدا وابستگی‌ها را منتقل یا حذف کنید.'],409);}
            $db->prepare('DELETE FROM organizations WHERE id=? AND tenant_id=?')->execute([$id,$t['id']]);
            self::audit($user,(string)$t['id'],'organization.deleted','organization',$id);Response::json(['ok'=>true,'id'=>$id]);
        }

        if($path==='/api/organization/entities'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();
            $type=self::clean($b['entityType']??null);$code=self::clean($b['code']??null);$name=self::clean($b['name']??null);
            if(!$type||!$code||!$name)Response::json(['error'=>'نوع، کد و نام موجودیت الزامی است'],400);
            if(!in_array($type,['holding','company','branch','unit','department'],true))Response::json(['error'=>'نوع موجودیت معتبر نیست'],400);
            if(strlen($code)>80||strlen($name)>200)Response::json(['error'=>'کد یا نام از حد مجاز طولانی‌تر است'],400);
            $org=self::clean($b['organizationId']??null);$parent=self::clean($b['parentId']??null);
            if($org&&!self::belongs('organizations',$org,(string)$t['id']))Response::json(['error'=>'سازمان انتخاب‌شده متعلق به این محدوده نیست'],400);
            if($parent&&!self::belongs('organization_entities',$parent,(string)$t['id']))Response::json(['error'=>'موجودیت والد متعلق به این محدوده نیست'],400);
            $id=self::uuid();$q=$db->prepare('INSERT INTO organization_entities(id,tenant_id,organization_id,parent_id,entity_type,code,name,address,phone,manager_name,metadata) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
            $q->execute([$id,$t['id'],$org,$parent,$type,$code,$name,self::clean($b['address']??null),self::clean($b['phone']??null),self::clean($b['managerName']??null),self::json($b['metadata']??new \stdClass())]);
            self::audit($user,(string)$t['id'],'organization.entity.created','organization-entity',$id,['code'=>$code,'type'=>$type]);
            $q=$db->prepare('SELECT * FROM organization_entities WHERE id=?');$q->execute([$id]);Response::json($q->fetch(),201);
        }

        if(preg_match('#^/api/organization/entities/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$b=$request->json();$id=$m[1];
            if(!self::belongs('organization_entities',$id,(string)$t['id']))Response::json(['error'=>'موجودیت پیدا نشد'],404);
            $type=self::clean($b['entityType']??null);$code=self::clean($b['code']??null);$name=self::clean($b['name']??null);
            if($type&&!in_array($type,['holding','company','branch','unit','department'],true))Response::json(['error'=>'نوع موجودیت معتبر نیست'],400);
            if($code!==null&&strlen($code)>80)Response::json(['error'=>'کد موجودیت نامعتبر است'],400);
            if($name!==null&&strlen($name)>200)Response::json(['error'=>'نام موجودیت نامعتبر است'],400);
            $org=self::clean($b['organizationId']??null);$parent=self::clean($b['parentId']??null);
            if($org&&!self::belongs('organizations',$org,(string)$t['id']))Response::json(['error'=>'سازمان انتخاب‌شده متعلق به این محدوده نیست'],400);
            if($parent&&!self::belongs('organization_entities',$parent,(string)$t['id']))Response::json(['error'=>'موجودیت والد متعلق به این محدوده نیست'],400);
            self::noEntityCycle($id,$parent,(string)$t['id']);
            $q=$db->prepare('UPDATE organization_entities SET organization_id=COALESCE(?,organization_id),parent_id=?,entity_type=COALESCE(?,entity_type),code=COALESCE(?,code),name=COALESCE(?,name),address=?,phone=?,manager_name=?,status=COALESCE(?,status),metadata=COALESCE(?,metadata),updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?');
            $q->execute([$org,$parent,$type,$code,$name,self::clean($b['address']??null),self::clean($b['phone']??null),self::clean($b['managerName']??null),self::clean($b['status']??null),isset($b['metadata'])?self::json($b['metadata']):null,$id,$t['id']]);
            self::audit($user,(string)$t['id'],'organization.entity.updated','organization-entity',$id);
            $q=$db->prepare('SELECT * FROM organization_entities WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);Response::json($q->fetch());
        }

        if(preg_match('#^/api/organization/entities/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='DELETE'){
            [$user,$t]=self::guard($request);$id=$m[1];
            if(!self::belongs('organization_entities',$id,(string)$t['id']))Response::json(['error'=>'موجودیت پیدا نشد'],404);
            $q=$db->prepare('SELECT 1 FROM organization_entities WHERE parent_id=? AND tenant_id=? LIMIT 1');$q->execute([$id,$t['id']]);
            $children=$q->fetchColumn();
            $q=$db->prepare('SELECT 1 FROM organization_ownership WHERE tenant_id=? AND (owner_entity_id=? OR owned_entity_id=?) LIMIT 1');$q->execute([$t['id'],$id,$id]);
            if($children||$q->fetchColumn())Response::json(['error'=>'این موجودیت زیرمجموعه یا رابطه مالکیت دارد؛ ابتدا وابستگی‌ها را مدیریت کنید.'],409);
            $db->prepare('DELETE FROM organization_entities WHERE id=? AND tenant_id=?')->execute([$id,$t['id']]);
            self::audit($user,(string)$t['id'],'organization.entity.deleted','organization-entity',$id);Response::json(['ok'=>true,'id'=>$id]);
        }

        if($path==='/api/organization/centers'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();$type=self::clean($b['centerType']??null);$code=self::clean($b['code']??null);$name=self::clean($b['name']??null);
            if(!in_array($type,['cost','revenue','profit'],true)||!$code||!$name)Response::json(['error'=>'نوع معتبر، کد و نام مرکز الزامی است'],400);
            if(strlen($code)>80||strlen($name)>200)Response::json(['error'=>'کد یا نام مرکز از حد مجاز طولانی‌تر است'],400);
            $org=self::clean($b['organizationId']??null);$parent=self::clean($b['parentId']??null);
            if($org&&!self::belongs('organizations',$org,(string)$t['id']))Response::json(['error'=>'سازمان انتخاب‌شده متعلق به این محدوده نیست'],400);
            if($parent){$q=$db->prepare('SELECT 1 FROM organization_centers WHERE id=? AND tenant_id=? AND center_type=?');$q->execute([$parent,$t['id'],$type]);if(!$q->fetchColumn())Response::json(['error'=>'مرکز والد نامعتبر است'],400);}
            $id=self::uuid();$q=$db->prepare('INSERT INTO organization_centers(id,tenant_id,organization_id,center_type,code,name,parent_id,metadata) VALUES(?,?,?,?,?,?,?,?)');
            try{$q->execute([$id,$t['id'],$org,$type,$code,$name,$parent,self::json($b['metadata']??new \stdClass())]);}catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کد مرکز در این نوع تکراری است'],409);throw $e;}
            self::audit($user,(string)$t['id'],'organization.center.created','organization-center',$id,['code'=>$code,'type'=>$type]);$q=$db->prepare('SELECT * FROM organization_centers WHERE id=?');$q->execute([$id]);Response::json($q->fetch(),201);
        }

        if(preg_match('#^/api/organization/centers/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$b=$request->json();$id=$m[1];$q=$db->prepare('SELECT center_type FROM organization_centers WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);$current=$q->fetch();
            if(!$current)Response::json(['error'=>'مرکز پیدا نشد'],404);
            $type=self::clean($b['centerType']??null)??$current['center_type'];$code=self::clean($b['code']??null);$name=self::clean($b['name']??null);
            if(!in_array($type,['cost','revenue','profit'],true))Response::json(['error'=>'نوع مرکز معتبر نیست'],400);
            if($code!==null&&strlen($code)>80)Response::json(['error'=>'کد مرکز نامعتبر است'],400);
            if($name!==null&&strlen($name)>200)Response::json(['error'=>'نام مرکز نامعتبر است'],400);
            $org=self::clean($b['organizationId']??null);$parent=self::clean($b['parentId']??null);
            if($org&&!self::belongs('organizations',$org,(string)$t['id']))Response::json(['error'=>'سازمان انتخاب‌شده متعلق به این محدوده نیست'],400);
            if($parent){$q=$db->prepare('SELECT 1 FROM organization_centers WHERE id=? AND tenant_id=? AND center_type=?');$q->execute([$parent,$t['id'],$type]);if(!$q->fetchColumn())Response::json(['error'=>'مرکز والد نامعتبر است'],400);}
            self::noCenterCycle($id,$parent,(string)$t['id']);
            $q=$db->prepare('UPDATE organization_centers SET organization_id=COALESCE(?,organization_id),center_type=?,code=COALESCE(?,code),name=COALESCE(?,name),parent_id=?,status=COALESCE(?,status),metadata=COALESCE(?,metadata),updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?');
            $q->execute([$org,$type,$code,$name,$parent,self::clean($b['status']??null),isset($b['metadata'])?self::json($b['metadata']):null,$id,$t['id']]);
            self::audit($user,(string)$t['id'],'organization.center.updated','organization-center',$id);$q=$db->prepare('SELECT * FROM organization_centers WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);Response::json($q->fetch());
        }

        if(preg_match('#^/api/organization/centers/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='DELETE'){
            [$user,$t]=self::guard($request);$id=$m[1];if(!self::belongs('organization_centers',$id,(string)$t['id']))Response::json(['error'=>'مرکز پیدا نشد'],404);
            $q=$db->prepare('SELECT 1 FROM organization_centers WHERE parent_id=? AND tenant_id=? LIMIT 1');$q->execute([$id,$t['id']]);if($q->fetchColumn())Response::json(['error'=>'این مرکز دارای زیرمجموعه است؛ ابتدا مراکز وابسته را منتقل کنید.'],409);
            $db->prepare('DELETE FROM organization_centers WHERE id=? AND tenant_id=?')->execute([$id,$t['id']]);self::audit($user,(string)$t['id'],'organization.center.deleted','organization-center',$id);Response::json(['ok'=>true,'id'=>$id]);
        }

        if($path==='/api/organization/ownership'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();$owner=self::clean($b['ownerEntityId']??null);$owned=self::clean($b['ownedEntityId']??null);$percent=filter_var($b['ownershipPercent']??null,FILTER_VALIDATE_FLOAT);
            if(!$owner||!$owned||$owner===$owned||$percent===false||$percent<0||$percent>100)Response::json(['error'=>'مالک و زیرمجموعه متفاوت و درصد مالکیت بین صفر تا صد الزامی است'],400);
            if(!self::belongs('organization_entities',$owner,(string)$t['id'])||!self::belongs('organization_entities',$owned,(string)$t['id']))Response::json(['error'=>'هر دو موجودیت باید متعلق به همین محدوده سازمانی باشند'],400);
            $type=self::clean($b['ownershipType']??null)??'direct';if(!in_array($type,['direct','indirect','joint'],true))Response::json(['error'=>'نوع مالکیت معتبر نیست'],400);
            $id=self::uuid();$q=$db->prepare('INSERT INTO organization_ownership(id,tenant_id,owner_entity_id,owned_entity_id,ownership_percent,ownership_type) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE ownership_percent=VALUES(ownership_percent),ownership_type=VALUES(ownership_type),status="active"');
            $q->execute([$id,$t['id'],$owner,$owned,$percent,$type]);$q=$db->prepare('SELECT * FROM organization_ownership WHERE tenant_id=? AND owner_entity_id=? AND owned_entity_id=?');$q->execute([$t['id'],$owner,$owned]);$row=$q->fetch();
            self::audit($user,(string)$t['id'],'organization.ownership.upserted','organization-ownership',(string)$row['id'],['owner'=>$owner,'owned'=>$owned,'percent'=>$percent]);Response::json($row,201);
        }

        if(preg_match('#^/api/organization/ownership/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='DELETE'){
            [$user,$t]=self::guard($request);$id=$m[1];$q=$db->prepare('DELETE FROM organization_ownership WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);
            if(!$q->rowCount())Response::json(['error'=>'رابطه مالکیت پیدا نشد'],404);self::audit($user,(string)$t['id'],'organization.ownership.deleted','organization-ownership',$id);Response::json(['ok'=>true,'id'=>$id]);
        }

        if(preg_match('#^/api/organization/settings/([a-f0-9-]{36})/([a-zA-Z0-9._:-]+)$#iD',$path,$m)&&$method==='PUT'){
            [$user,$t]=self::guard($request);$orgId=$m[1];$key=$m[2];
            if(strlen($key)>120)Response::json(['error'=>'کلید تنظیمات نامعتبر است'],400);
            if(!self::belongs('organizations',$orgId,(string)$t['id']))Response::json(['error'=>'سازمان تنظیمات پیدا نشد'],404);
            $id=self::uuid();$value=self::json($request->json()['value']??new \stdClass());
            $q=$db->prepare('INSERT INTO organization_settings(id,tenant_id,organization_id,setting_key,setting_value) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_at=UTC_TIMESTAMP()');
            $q->execute([$id,$t['id'],$orgId,$key,$value]);$q=$db->prepare('SELECT * FROM organization_settings WHERE tenant_id=? AND organization_id=? AND setting_key=?');$q->execute([$t['id'],$orgId,$key]);$row=$q->fetch();
            self::audit($user,(string)$t['id'],'organization.setting.updated','organization-setting',(string)$row['id'],['key'=>$key]);Response::json($row);
        }

        return false;
    }
}
