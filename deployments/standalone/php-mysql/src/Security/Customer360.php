<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class Customer360
{
    private static function uuid(): string
    {
        $b=random_bytes(16);$b[6]=chr((ord($b[6])&0x0f)|0x40);$b[8]=chr((ord($b[8])&0x3f)|0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s',str_split(bin2hex($b),4));
    }
    private static function clean(mixed $v): ?string
    {
        if(!is_string($v))return null;$v=trim($v);return $v===''?null:$v;
    }
    private static function json(mixed $v): string
    {
        return json_encode($v??new \stdClass(),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    }
    private static function decimal(mixed $v): ?string
    {
        if(is_int($v))$v=(string)$v;
        if(!is_string($v)&&!is_float($v))return null;
        $s=trim((string)$v);
        if(!preg_match('/^(?:0|[1-9][0-9]{0,17})(?:\.[0-9]{1,2})?$/D',$s))return null;
        return $s;
    }
    private static function date(mixed $v): bool
    {
        if(!is_string($v)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$v))return false;
        $d=\DateTimeImmutable::createFromFormat('!Y-m-d',$v);return $d!==false&&$d->format('Y-m-d')===$v;
    }
    private static function context(Request $request,bool $write=false): array
    {
        $user=Auth::user();if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        if($write)Auth::requireCsrf($request);
        $tenant=TenantContext::resolve($request,$user);if(!$tenant)Response::json(['error'=>'محدوده سازمانی معتبر پیدا نشد'],403);
        if(($user['role']??'')!=='admin'){
            $permission=$write?'customer-360.write':'customer-360.read';
            $q=Database::connection()->prepare('SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key=? AND granted=1 LIMIT 1');
            $q->execute([(string)$user['role'],$permission]);if(!$q->fetchColumn())Response::json(['error'=>'دسترسی پرونده مشتری کافی نیست'],403);
        }
        return [$user,$tenant];
    }
    private static function customer(string $id,string $tenantId): bool
    {
        $q=Database::connection()->prepare('SELECT 1 FROM crm_customers WHERE id=? AND tenant_id=? LIMIT 1');$q->execute([$id,$tenantId]);return (bool)$q->fetchColumn();
    }
    private static function audit(array $user,string $tenantId,?string $customerId,string $action,mixed $before=null,mixed $after=null): void
    {
        $q=Database::connection()->prepare('INSERT INTO crm_customer_audit(tenant_id,customer_id,action,actor_user_id,before_data,after_data) VALUES(?,?,?,?,?,?)');
        $q->execute([$tenantId,$customerId,$action,$user['id'],$before===null?null:self::json($before),$after===null?null:self::json($after)]);
    }

    public static function dispatch(Request $request,string $path,string $method): bool
    {
        $db=Database::connection();
        if($path==='/api/customer-360/overview'&&$method==='GET'){
            [, $t]=self::context($request);$tenant=(string)$t['id'];
            $queries=[
                'customers'=>$db->prepare('SELECT id,customer_no,customer_type,full_name,national_id,mobile,email,birth_date,status,notes,created_at FROM crm_customers WHERE tenant_id=? ORDER BY created_at DESC LIMIT 500'),
                'interactions'=>$db->prepare('SELECT i.id,i.customer_id,i.channel,i.subject,i.body,i.occurred_at,c.full_name FROM crm_customer_interactions i JOIN crm_customers c ON c.id=i.customer_id WHERE i.tenant_id=? ORDER BY i.occurred_at DESC LIMIT 200'),
                'purchases'=>$db->prepare('SELECT p.id,p.customer_id,p.external_ref,p.description,p.amount,p.status,p.purchased_at,c.full_name FROM crm_customer_purchases p JOIN crm_customers c ON c.id=p.customer_id WHERE p.tenant_id=? ORDER BY p.purchased_at DESC LIMIT 200'),
                'financial'=>$db->prepare('SELECT f.id,f.customer_id,f.receivable,f.payable,f.credit_limit,f.credit_used,f.snapshot_at,c.full_name FROM crm_customer_financial_snapshots f JOIN crm_customers c ON c.id=f.customer_id WHERE f.tenant_id=? ORDER BY f.snapshot_at DESC LIMIT 200')
            ];
            $out=[];foreach($queries as $key=>$q){$q->execute([$tenant]);$out[$key]=$q->fetchAll();}$out['tenant']=$t;Response::json($out);
        }

        if($path==='/api/customer-360/customers'&&$method==='POST'){
            [$user,$t]=self::context($request,true);$b=$request->json();$number=self::clean($b['customerNo']??null);$name=self::clean($b['fullName']??null);
            $type=self::clean($b['customerType']??null)??'individual';$status=self::clean($b['status']??null)??'active';
            if(!$number||!$name||strlen($number)>100||strlen($name)>190||!in_array($type,['individual','company'],true)||!in_array($status,['active','inactive','blocked','prospect'],true))Response::json(['error'=>'شماره، نام یا نوع مشتری معتبر نیست'],400);
            $birth=$b['birthDate']??null;if($birth!==null&&$birth!==''&&!self::date($birth))Response::json(['error'=>'تاریخ تولد معتبر نیست'],400);
            $id=self::uuid();$q=$db->prepare('INSERT INTO crm_customers(id,tenant_id,customer_no,customer_type,full_name,national_id,mobile,email,birth_date,status,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
            try{$q->execute([$id,$t['id'],$number,$type,$name,self::clean($b['nationalId']??null),self::clean($b['mobile']??null),self::clean($b['email']??null),$birth?:null,$status,self::clean($b['notes']??null)??'',$user['id']]);}
            catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'شماره مشتری یا شناسه ملی تکراری است'],409);throw $e;}
            $q=$db->prepare('SELECT * FROM crm_customers WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],$id,'create',null,$row);Response::json($row,201);
        }

        if(preg_match('#^/api/customer-360/customers/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::context($request,true);$id=$m[1];$q=$db->prepare('SELECT * FROM crm_customers WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);$old=$q->fetch();if(!$old)Response::json(['error'=>'مشتری پیدا نشد'],404);
            $b=$request->json();$name=self::clean($b['fullName']??null);$mobile=self::clean($b['mobile']??null);$email=self::clean($b['email']??null);$status=self::clean($b['status']??null);$notes=array_key_exists('notes',$b)?(self::clean($b['notes'])??''):null;
            if($status!==null&&!in_array($status,['active','inactive','blocked','prospect'],true))Response::json(['error'=>'وضعیت مشتری معتبر نیست'],400);
            $q=$db->prepare('UPDATE crm_customers SET full_name=COALESCE(?,full_name),mobile=COALESCE(?,mobile),email=COALESCE(?,email),status=COALESCE(?,status),notes=COALESCE(?,notes),updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?');
            $q->execute([$name,$mobile,$email,$status,$notes,$id,$t['id']]);$q=$db->prepare('SELECT * FROM crm_customers WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],$id,'update',$old,$row);Response::json($row);
        }

        if(preg_match('#^/api/customer-360/customers/([a-f0-9-]{36})/identities$#iD',$path,$m)&&$method==='POST'){
            [$user,$t]=self::context($request,true);$id=$m[1];if(!self::customer($id,(string)$t['id']))Response::json(['error'=>'مشتری پیدا نشد'],404);
            $b=$request->json();$type=self::clean($b['documentType']??null)??'national-id';
            $q=$db->prepare('INSERT INTO crm_customer_identities(customer_id,document_type,document_number,first_name,last_name,father_name,gender,birth_place,address,postal_code,metadata) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
            $q->execute([$id,$type,self::clean($b['documentNumber']??null),self::clean($b['firstName']??null),self::clean($b['lastName']??null),self::clean($b['fatherName']??null),self::clean($b['gender']??null),self::clean($b['birthPlace']??null),self::clean($b['address']??null),self::clean($b['postalCode']??null),self::json($b['metadata']??new \stdClass())]);
            $identityId=(int)$db->lastInsertId();self::audit($user,(string)$t['id'],$id,'identity.create',null,['identityId'=>$identityId,'documentType'=>$type]);Response::json(['id'=>$identityId],201);
        }

        if(preg_match('#^/api/customer-360/customers/([a-f0-9-]{36})/interactions$#iD',$path,$m)&&$method==='POST'){
            [$user,$t]=self::context($request,true);$id=$m[1];if(!self::customer($id,(string)$t['id']))Response::json(['error'=>'مشتری پیدا نشد'],404);
            $b=$request->json();$channel=self::clean($b['channel']??null)??'internal';$subject=self::clean($b['subject']??null)??'تعامل جدید';
            $q=$db->prepare('INSERT INTO crm_customer_interactions(tenant_id,customer_id,channel,subject,body,actor_user_id,metadata) VALUES(?,?,?,?,?,?,?)');
            $q->execute([$t['id'],$id,$channel,$subject,(string)($b['body']??''),$user['id'],self::json($b['metadata']??new \stdClass())]);
            $interactionId=(int)$db->lastInsertId();self::audit($user,(string)$t['id'],$id,'interaction.create',null,['interactionId'=>$interactionId,'channel'=>$channel]);Response::json(['id'=>$interactionId],201);
        }

        if(preg_match('#^/api/customer-360/customers/([a-f0-9-]{36})/purchases$#iD',$path,$m)&&$method==='POST'){
            [$user,$t]=self::context($request,true);$id=$m[1];if(!self::customer($id,(string)$t['id']))Response::json(['error'=>'مشتری پیدا نشد'],404);
            $b=$request->json();$amount=self::decimal($b['amount']??'0');if($amount===null)Response::json(['error'=>'مبلغ خرید معتبر نیست'],400);
            $q=$db->prepare('INSERT INTO crm_customer_purchases(tenant_id,customer_id,external_ref,description,amount,status,metadata) VALUES(?,?,?,?,?,?,?)');
            $q->execute([$t['id'],$id,self::clean($b['externalRef']??null),self::clean($b['description']??null)??'خرید',$amount,self::clean($b['status']??null)??'completed',self::json($b['metadata']??new \stdClass())]);
            $purchaseId=(int)$db->lastInsertId();self::audit($user,(string)$t['id'],$id,'purchase.create',null,['purchaseId'=>$purchaseId,'amount'=>$amount]);Response::json(['id'=>$purchaseId],201);
        }

        if(preg_match('#^/api/customer-360/customers/([a-f0-9-]{36})/financial$#iD',$path,$m)&&$method==='POST'){
            [$user,$t]=self::context($request,true);$id=$m[1];if(!self::customer($id,(string)$t['id']))Response::json(['error'=>'مشتری پیدا نشد'],404);
            $b=$request->json();$values=[];foreach(['receivable','payable','creditLimit','creditUsed'] as $key){$v=self::decimal($b[$key]??'0');if($v===null)Response::json(['error'=>'مقادیر مالی باید عدد اعشاری معتبر باشند'],400);$values[]=$v;}
            $q=$db->prepare('INSERT INTO crm_customer_financial_snapshots(tenant_id,customer_id,receivable,payable,credit_limit,credit_used) VALUES(?,?,?,?,?,?)');
            $q->execute([$t['id'],$id,...$values]);$snapshotId=(int)$db->lastInsertId();self::audit($user,(string)$t['id'],$id,'financial.snapshot',null,['snapshotId'=>$snapshotId,'values'=>$values]);Response::json(['id'=>$snapshotId],201);
        }

        return false;
    }
}
