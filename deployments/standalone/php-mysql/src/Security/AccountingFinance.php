<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class AccountingFinance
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
    private static function date(mixed $v): bool
    {
        if(!is_string($v)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$v))return false;
        $d=\DateTimeImmutable::createFromFormat('!Y-m-d',$v);
        return $d!==false&&$d->format('Y-m-d')===$v;
    }
    private static function context(Request $request): array
    {
        $user=Auth::user();if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        $tenant=TenantContext::resolve($request,$user);if(!$tenant)Response::json(['error'=>'سازمان معتبر پیدا نشد'],403);
        return [$user,$tenant];
    }
    private static function guard(Request $request): array
    {
        $user=Auth::user();if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        Auth::requireCsrf($request);
        $tenant=TenantContext::resolve($request,$user);if(!$tenant)Response::json(['error'=>'سازمان معتبر پیدا نشد'],403);
        if(($user['role']??'')!=='admin'){
            $q=Database::connection()->prepare("SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key='accounting-finance.write' AND granted=1 LIMIT 1");
            $q->execute([(string)$user['role']]);if(!$q->fetchColumn())Response::json(['error'=>'دسترسی مدیریت حسابداری و مالی ندارید'],403);
        }
        return [$user,$tenant];
    }
    private static function audit(array $user,string $tenantId,string $type,string $id,string $action,mixed $before=null,mixed $after=null): void
    {
        $db=Database::connection();
        $q=$db->prepare('INSERT INTO accounting_finance_audit(tenant_id,entity_type,entity_id,action,actor_user_id,before_data,after_data) VALUES(?,?,?,?,?,?,?)');
        $q->execute([$tenantId,$type,$id,$action,$user['id'], $before===null?null:json_encode($before,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$after===null?null:json_encode($after,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
    }
    private static function belongs(string $table,string $id,string $tenantId): bool
    {
        $q=Database::connection()->prepare("SELECT 1 FROM {$table} WHERE id=? AND tenant_id=? LIMIT 1");$q->execute([$id,$tenantId]);return (bool)$q->fetchColumn();
    }
    private static function accountBelongsToBook(string $accountId,string $bookId,string $tenantId): bool
    {
        $q=Database::connection()->prepare("SELECT 1 FROM ledger_accounts WHERE id=? AND tenant_id=? AND status='active' AND is_active=1 AND is_postable=1 AND (book_id IS NULL OR book_id=?) LIMIT 1");
        $q->execute([$accountId,$tenantId,$bookId]);return (bool)$q->fetchColumn();
    }
    private static function activeCostCenter(string $centerId,string $tenantId): bool
    {
        $q=Database::connection()->prepare("SELECT 1 FROM accounting_cost_centers WHERE id=? AND tenant_id=? AND status='active' LIMIT 1");
        $q->execute([$centerId,$tenantId]);return (bool)$q->fetchColumn();
    }
    private static function amount(mixed $value): ?string
    {
        if(!is_string($value)&&!is_int($value)&&!is_float($value))return null;
        if(is_float($value)&&!is_finite($value))return null;
        $raw=is_float($value)?json_encode($value,JSON_PRESERVE_ZERO_FRACTION):(string)$value;
        if(!is_string($raw))return null;
        $raw=trim($raw);
        if(!preg_match('/^(?:0|[1-9][0-9]{0,17})(?:\\.([0-9]{1,2}))?$/D',$raw,$m))return null;
        [$whole,$fraction]=array_pad(explode('.',$raw,2),2,'');
        $whole=ltrim($whole,'0');if($whole==='')$whole='0';
        return $whole.'.'.str_pad($fraction,2,'0');
    }
    private static function minorUnits(string $amount): string
    {
        $digits=str_replace('.','',$amount);$digits=ltrim($digits,'0');return $digits===''?'0':$digits;
    }
    private static function addUnsigned(string $left,string $right): string
    {
        $i=strlen($left)-1;$j=strlen($right)-1;$carry=0;$out='';
        while($i>=0||$j>=0||$carry>0){
            $sum=($i>=0?(int)$left[$i--]:0)+($j>=0?(int)$right[$j--]:0)+$carry;
            $out=(string)($sum%10).$out;$carry=intdiv($sum,10);
        }
        $out=ltrim($out,'0');return $out===''?'0':$out;
    }
    private static function compareUnsigned(string $left,string $right): int
    {
        $left=ltrim($left,'0');$right=ltrim($right,'0');
        if($left==='')$left='0';if($right==='')$right='0';
        if(strlen($left)!==strlen($right))return strlen($left)<=>strlen($right);
        return strcmp($left,$right)<=>0;
    }

    public static function dispatch(Request $request,string $path,string $method): bool
    {
        $db=Database::connection();
        if($path==='/api/accounting-finance/overview'&&$method==='GET'){
            [, $t]=self::context($request);$tenant=(string)$t['id'];
            $queries=[
                'books'=>$db->prepare('SELECT id,code,title,book_mode,currency,fiscal_year,is_default,status FROM accounting_books WHERE tenant_id=? ORDER BY is_default DESC,code'),
                'periods'=>$db->prepare('SELECT p.id,p.code,p.title,p.starts_on,p.ends_on,p.status,p.book_id,b.title AS book_title FROM accounting_fiscal_periods p JOIN accounting_books b ON b.id=p.book_id WHERE p.tenant_id=? ORDER BY p.starts_on DESC'),
                'documents'=>$db->prepare('SELECT d.id,d.document_no,d.document_date,d.document_type,d.description,d.status,d.book_id,d.period_id,b.title AS book_title,p.title AS period_title,COALESCE(SUM(l.debit),0) AS total_debit,COALESCE(SUM(l.credit),0) AS total_credit FROM accounting_documents d JOIN accounting_books b ON b.id=d.book_id LEFT JOIN accounting_fiscal_periods p ON p.id=d.period_id LEFT JOIN accounting_document_lines l ON l.document_id=d.id WHERE d.tenant_id=? GROUP BY d.id,b.title,p.title ORDER BY d.document_date DESC LIMIT 200'),
                'costCenters'=>$db->prepare('SELECT c.id,c.code,c.title,c.center_type,c.status,c.parent_id,u.full_name AS manager_name FROM accounting_cost_centers c LEFT JOIN users u ON u.id=c.manager_user_id WHERE c.tenant_id=? ORDER BY c.code'),
                'accounts'=>$db->prepare('SELECT id,code,name,account_type,account_mode,book_id,parent_id,status FROM ledger_accounts WHERE tenant_id=? ORDER BY code'),
                'summary'=>$db->prepare("SELECT COALESCE(SUM(l.debit),0) AS debit,COALESCE(SUM(l.credit),0) AS credit,COUNT(DISTINCT d.id) AS document_count FROM accounting_documents d JOIN accounting_document_lines l ON l.document_id=d.id WHERE d.tenant_id=? AND d.status='posted'")
            ];
            $out=[];foreach($queries as $key=>$q){$q->execute([$tenant]);$rows=$q->fetchAll();$out[$key]=$key==='summary'?($rows[0]??[]):$rows;}
            Response::json($out);
        }

        if($path==='/api/accounting-finance/accounts'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();$code=self::clean($b['code']??null);$name=self::clean($b['name']??null);
            $type=self::clean($b['accountType']??null)??'general';$mode=self::clean($b['accountMode']??null)??'hybrid';
            if(!$code||!$name||strlen($code)>100||strlen($name)>190||!in_array($mode,['official','internal','hybrid'],true)||!in_array($type,['asset','liability','equity','revenue','income','expense','cost','cash','bank','receivable','payable','debt','capital','general'],true))Response::json(['error'=>'اطلاعات حساب معتبر نیست'],400);
            $book=self::clean($b['bookId']??null);$parent=self::clean($b['parentId']??null);
            if($book&&!self::belongs('accounting_books',$book,(string)$t['id']))Response::json(['error'=>'دفتر حسابداری پیدا نشد'],404);
            if($parent&&!self::belongs('ledger_accounts',$parent,(string)$t['id']))Response::json(['error'=>'حساب والد پیدا نشد'],404);
            $id=self::uuid();$q=$db->prepare('INSERT INTO ledger_accounts(id,tenant_id,code,name,account_type,account_mode,book_id,external_code,parent_id,description) VALUES(?,?,?,?,?,?,?,?,?,?)');
            try{$q->execute([$id,$t['id'],$code,$name,$type,$mode,$book,self::clean($b['externalCode']??null),$parent,self::clean($b['description']??null)??'']);}
            catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کد حساب تکراری است'],409);throw $e;}
            $q=$db->prepare('SELECT * FROM ledger_accounts WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'ledger_account',$id,'create',null,$row);Response::json($row,201);
        }

        if(preg_match('#^/api/accounting-finance/accounts/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$id=$m[1];$q=$db->prepare('SELECT * FROM ledger_accounts WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);$old=$q->fetch();if(!$old)Response::json(['error'=>'حساب پیدا نشد'],404);
            $b=$request->json();$mode=self::clean($b['accountMode']??null);$type=self::clean($b['accountType']??null);
            if($mode&&!in_array($mode,['official','internal','hybrid'],true))Response::json(['error'=>'ماهیت حساب نامعتبر است'],400);
            $q=$db->prepare('UPDATE ledger_accounts SET name=COALESCE(?,name),account_type=COALESCE(?,account_type),account_mode=COALESCE(?,account_mode),external_code=?,status=COALESCE(?,status),description=COALESCE(?,description),updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?');
            $q->execute([self::clean($b['name']??null),$type,$mode,self::clean($b['externalCode']??null),self::clean($b['status']??null),self::clean($b['description']??null),$id,$t['id']]);
            $q=$db->prepare('SELECT * FROM ledger_accounts WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'ledger_account',$id,'update',$old,$row);Response::json($row);
        }

        if($path==='/api/accounting-finance/periods'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();$book=self::clean($b['bookId']??null);$code=self::clean($b['code']??null);$title=self::clean($b['title']??null);$start=$b['startsOn']??null;$end=$b['endsOn']??null;
            if(!$book||!$code||!$title||!self::date($start)||!self::date($end)||$start>$end)Response::json(['error'=>'اطلاعات دوره مالی نامعتبر است'],400);
            if(!self::belongs('accounting_books',$book,(string)$t['id']))Response::json(['error'=>'دفتر حسابداری پیدا نشد'],404);
            $id=self::uuid();$q=$db->prepare("INSERT INTO accounting_fiscal_periods(id,tenant_id,book_id,code,title,starts_on,ends_on,status) VALUES(?,?,?,?,?,?,?,'open')");
            try{$q->execute([$id,$t['id'],$book,$code,$title,$start,$end]);}catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کد دوره مالی تکراری است'],409);throw $e;}
            $q=$db->prepare('SELECT * FROM accounting_fiscal_periods WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'fiscal_period',$id,'create',null,$row);Response::json($row,201);
        }

        if(preg_match('#^/api/accounting-finance/periods/([a-f0-9-]{36})/status$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$id=$m[1];$status=$request->json()['status']??null;
            if(!in_array($status,['open','closed','locked'],true))Response::json(['error'=>'وضعیت دوره نامعتبر است'],400);
            $q=$db->prepare('SELECT * FROM accounting_fiscal_periods WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);$old=$q->fetch();if(!$old)Response::json(['error'=>'دوره پیدا نشد'],404);
            if($old['status']==='locked'&&$status!=='locked')Response::json(['error'=>'دوره قفل‌شده قابل بازگشایی نیست'],409);
            $q=$db->prepare("UPDATE accounting_fiscal_periods SET status=?,closed_at=CASE WHEN ? IN ('closed','locked') THEN COALESCE(closed_at,UTC_TIMESTAMP()) ELSE NULL END,closed_by=CASE WHEN ? IN ('closed','locked') THEN ? ELSE NULL END,updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?");
            $q->execute([$status,$status,$status,$user['id'],$id,$t['id']]);$q=$db->prepare('SELECT * FROM accounting_fiscal_periods WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'fiscal_period',$id,'status',$old,$row);Response::json($row);
        }

        if($path==='/api/accounting-finance/cost-centers'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();$code=self::clean($b['code']??null);$title=self::clean($b['title']??null);$type=self::clean($b['centerType']??null)??'cost';$parent=self::clean($b['parentId']??null);$manager=self::clean($b['managerUserId']??null);
            if(!$code||!$title||strlen($code)>80||strlen($title)>190||!in_array($type,['cost','revenue','profit'],true))Response::json(['error'=>'اطلاعات مرکز مالی نامعتبر است'],400);
            if($parent&&!self::belongs('accounting_cost_centers',$parent,(string)$t['id']))Response::json(['error'=>'مرکز والد پیدا نشد'],404);
            $id=self::uuid();$q=$db->prepare('INSERT INTO accounting_cost_centers(id,tenant_id,code,title,center_type,parent_id,manager_user_id) VALUES(?,?,?,?,?,?,?)');
            try{$q->execute([$id,$t['id'],$code,$title,$type,$parent,$manager]);}catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کد مرکز مالی تکراری است'],409);throw $e;}
            $q=$db->prepare('SELECT * FROM accounting_cost_centers WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'cost_center',$id,'create',null,$row);Response::json($row,201);
        }

        if(preg_match('#^/api/accounting-finance/cost-centers/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$id=$m[1];$q=$db->prepare('SELECT * FROM accounting_cost_centers WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);$old=$q->fetch();if(!$old)Response::json(['error'=>'مرکز مالی پیدا نشد'],404);
            $b=$request->json();$status=self::clean($b['status']??null);$type=self::clean($b['centerType']??null);
            if($status&&!in_array($status,['active','inactive'],true))Response::json(['error'=>'وضعیت مرکز نامعتبر است'],400);
            if($type&&!in_array($type,['cost','revenue','profit'],true))Response::json(['error'=>'نوع مرکز نامعتبر است'],400);
            $q=$db->prepare('UPDATE accounting_cost_centers SET title=COALESCE(?,title),status=COALESCE(?,status),center_type=COALESCE(?,center_type),updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?');
            $q->execute([self::clean($b['title']??null),$status,$type,$id,$t['id']]);$q=$db->prepare('SELECT * FROM accounting_cost_centers WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'cost_center',$id,'update',$old,$row);Response::json($row);
        }

        if($path==='/api/accounting-finance/documents'&&$method==='POST'){
            [$user,$t]=self::guard($request);$b=$request->json();$book=self::clean($b['bookId']??null);$period=self::clean($b['periodId']??null);$number=self::clean($b['documentNo']??null);$date=$b['documentDate']??null;$type=self::clean($b['documentType']??null)??'journal';$description=(string)($b['description']??'');$lines=$b['lines']??null;
            if(!$book||!$number||!self::date($date)||!is_array($lines)||count($lines)<2||strlen($number)>100)Response::json(['error'=>'سند و حداقل دو ردیف معتبر لازم است'],400);
            if(!self::belongs('accounting_books',$book,(string)$t['id']))Response::json(['error'=>'دفتر حسابداری پیدا نشد'],404);
            if($period){$q=$db->prepare('SELECT * FROM accounting_fiscal_periods WHERE id=? AND tenant_id=?');$q->execute([$period,$t['id']]);$periodRow=$q->fetch();if(!$periodRow)Response::json(['error'=>'دوره مالی پیدا نشد'],404);if($periodRow['status']!=='open'||$periodRow['book_id']!==$book||$date<$periodRow['starts_on']||$date>$periodRow['ends_on'])Response::json(['error'=>'دوره مالی برای این تاریخ باز نیست'],409);}
            $debitMinor='0';$creditMinor='0';$normalized=[];
            foreach($lines as $line){
                if(!is_array($line))Response::json(['error'=>'ردیف سند نامعتبر است'],400);
                $account=self::clean($line['accountId']??null);$center=self::clean($line['costCenterId']??null);$d=self::amount($line['debit']??0);$cr=self::amount($line['credit']??0);
                if(!$account||$d===null||$cr===null)Response::json(['error'=>'هر ردیف باید فقط بدهکار یا بستانکار باشد'],400);
                $dMinor=self::minorUnits($d);$crMinor=self::minorUnits($cr);
                $dPositive=self::compareUnsigned($dMinor,'0')>0;$creditPositive=self::compareUnsigned($crMinor,'0')>0;
                if($dPositive===$creditPositive)Response::json(['error'=>'هر ردیف باید فقط بدهکار یا بستانکار باشد'],400);
                if(!self::accountBelongsToBook($account,$book,(string)$t['id']))Response::json(['error'=>'حساب ردیف سند فعال، قابل ثبت یا متعلق به دفتر انتخاب‌شده نیست'],400);
                if($center&&!self::activeCostCenter($center,(string)$t['id']))Response::json(['error'=>'مرکز هزینه ردیف سند فعال یا معتبر نیست'],400);
                $debitMinor=self::addUnsigned($debitMinor,$dMinor);$creditMinor=self::addUnsigned($creditMinor,$crMinor);
                $normalized[]=['account'=>$account,'center'=>$center,'debit'=>$d,'credit'=>$cr,'description'=>self::clean($line['description']??null)??'','dimensions'=>json_encode($line['dimensions']??new \stdClass(),JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)];
            }
            if(self::compareUnsigned($debitMinor,'0')<=0||self::compareUnsigned($debitMinor,$creditMinor)!==0)Response::json(['error'=>'جمع بدهکار و بستانکار سند باید برابر و بیشتر از صفر باشد'],400);
            $id=self::uuid();$db->beginTransaction();
            try{
                $q=$db->prepare('INSERT INTO accounting_documents(id,tenant_id,book_id,period_id,document_no,document_date,document_type,description,created_by) VALUES(?,?,?,?,?,?,?,?,?)');
                $q->execute([$id,$t['id'],$book,$period,$number,$date,$type,$description,$user['id']]);
                $lineQ=$db->prepare('INSERT INTO accounting_document_lines(id,document_id,line_no,account_id,cost_center_id,description,debit,credit,dimensions) VALUES(?,?,?,?,?,?,?,?,?)');
                foreach($normalized as $index=>$line)$lineQ->execute([self::uuid(),$id,$index+1,$line['account'],$line['center'],$line['description'],$line['debit'],$line['credit'],$line['dimensions']]);
                self::audit($user,(string)$t['id'],'accounting_document',$id,'create',null,['documentNo'=>$number,'debitMinor'=>$debitMinor,'creditMinor'=>$creditMinor]);
                $db->commit();
            }catch(\Throwable $e){if($db->inTransaction())$db->rollBack();if($e instanceof \PDOException&&$e->getCode()==='23000')Response::json(['error'=>'شماره سند در این دفتر تکراری است'],409);throw $e;}
            $q=$db->prepare('SELECT * FROM accounting_documents WHERE id=?');$q->execute([$id]);Response::json($q->fetch(),201);
        }

        if(preg_match('#^/api/accounting-finance/documents/([a-f0-9-]{36})$#iD',$path,$m)&&$method==='GET'){
            [, $t]=self::context($request);$id=$m[1];$q=$db->prepare('SELECT d.*,b.title AS book_title,p.title AS period_title FROM accounting_documents d JOIN accounting_books b ON b.id=d.book_id LEFT JOIN accounting_fiscal_periods p ON p.id=d.period_id WHERE d.id=? AND d.tenant_id=?');$q->execute([$id,$t['id']]);$doc=$q->fetch();if(!$doc)Response::json(['error'=>'سند پیدا نشد'],404);
            $q=$db->prepare('SELECT l.*,a.code AS account_code,a.name AS account_name,c.code AS cost_center_code,c.title AS cost_center_title FROM accounting_document_lines l JOIN ledger_accounts a ON a.id=l.account_id LEFT JOIN accounting_cost_centers c ON c.id=l.cost_center_id WHERE l.document_id=? ORDER BY l.line_no');$q->execute([$id]);Response::json(['document'=>$doc,'lines'=>$q->fetchAll()]);
        }

        if(preg_match('#^/api/accounting-finance/documents/([a-f0-9-]{36})/status$#iD',$path,$m)&&$method==='PATCH'){
            [$user,$t]=self::guard($request);$id=$m[1];$status=$request->json()['status']??null;
            if(!in_array($status,['submitted','approved','posted','void'],true))Response::json(['error'=>'وضعیت سند نامعتبر است'],400);
            $q=$db->prepare('SELECT * FROM accounting_documents WHERE id=? AND tenant_id=?');$q->execute([$id,$t['id']]);$old=$q->fetch();if(!$old)Response::json(['error'=>'سند پیدا نشد'],404);
            $flow=['draft'=>['submitted','void'],'submitted'=>['approved','void'],'approved'=>['posted','void'],'posted'=>['void'],'void'=>[]];
            if(!in_array($status,$flow[$old['status']]??[],true))Response::json(['error'=>'تغییر وضعیت سند مجاز نیست'],409);
            if($status==='posted'){
                if($old['period_id']){$q=$db->prepare("SELECT status FROM accounting_fiscal_periods WHERE id=? AND tenant_id=?");$q->execute([$old['period_id'],$t['id']]);if($q->fetchColumn()!=='open')Response::json(['error'=>'دوره مالی بسته یا قفل شده است'],409);}
                $q=$db->prepare('SELECT COALESCE(SUM(debit),0) AS debit,COALESCE(SUM(credit),0) AS credit,COUNT(*) AS line_count,(COALESCE(SUM(debit),0)=COALESCE(SUM(credit),0)) AS is_balanced,(COALESCE(SUM(debit),0)>0) AS has_debit FROM accounting_document_lines WHERE document_id=?');$q->execute([$id]);$totals=$q->fetch();
                if((int)$totals['line_count']<2||(string)$totals['is_balanced']!=='1'||(string)$totals['has_debit']!=='1')Response::json(['error'=>'سند نامتوازن است و قابل قطعی‌کردن نیست'],409);
            }
            $q=$db->prepare("UPDATE accounting_documents SET status=?,approved_by=CASE WHEN ?='approved' THEN ? ELSE approved_by END,posted_by=CASE WHEN ?='posted' THEN ? ELSE posted_by END,posted_at=CASE WHEN ?='posted' THEN UTC_TIMESTAMP() ELSE posted_at END,updated_at=UTC_TIMESTAMP() WHERE id=? AND tenant_id=?");
            $q->execute([$status,$status,$user['id'],$status,$user['id'],$status,$id,$t['id']]);$q=$db->prepare('SELECT * FROM accounting_documents WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,(string)$t['id'],'accounting_document',$id,'status',$old,$row);Response::json($row);
        }

        if($path==='/api/accounting-finance/reports'&&$method==='GET'){
            [, $t]=self::context($request);$from=self::date($_GET['from']??null)?$_GET['from']:'1900-01-01';$to=self::date($_GET['to']??null)?$_GET['to']:'2999-12-31';
            if($from>$to)Response::json(['error'=>'بازه تاریخ نامعتبر است'],400);
            $q=$db->prepare("SELECT a.id,a.code,a.name,COALESCE(SUM(l.debit),0) AS debit,COALESCE(SUM(l.credit),0) AS credit,COALESCE(SUM(l.debit-l.credit),0) AS balance FROM ledger_accounts a JOIN accounting_document_lines l ON l.account_id=a.id JOIN accounting_documents d ON d.id=l.document_id AND d.tenant_id=? AND d.status='posted' AND d.document_date BETWEEN ? AND ? WHERE a.tenant_id=? GROUP BY a.id,a.code,a.name ORDER BY a.code");
            $q->execute([$t['id'],$from,$to,$t['id']]);$trial=$q->fetchAll();
            $q=$db->prepare("SELECT COALESCE(SUM(CASE WHEN a.account_type IN ('revenue','income') THEN l.credit-l.debit ELSE 0 END),0) AS revenue,COALESCE(SUM(CASE WHEN a.account_type IN ('expense','cost') THEN l.debit-l.credit ELSE 0 END),0) AS expense FROM accounting_document_lines l JOIN accounting_documents d ON d.id=l.document_id AND d.tenant_id=? AND d.status='posted' AND d.document_date BETWEEN ? AND ? JOIN ledger_accounts a ON a.id=l.account_id");
            $q->execute([$t['id'],$from,$to]);Response::json(['from'=>$from,'to'=>$to,'trialBalance'=>$trial,'statements'=>$q->fetch()]);
        }

        return false;
    }
}
