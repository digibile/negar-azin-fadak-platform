<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class MasterData
{
    private static function clean(mixed $v): ?string
    {
        if(!is_string($v))return null;$v=trim($v);return $v===''?null:$v;
    }
    private static function json(mixed $v): string
    {
        return json_encode($v??new \stdClass(),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    }
    private static function user(Request $request,bool $write=false): array
    {
        $user=Auth::user();if(!$user)Response::json(['error'=>'احراز هویت لازم است'],401);
        if($write)Auth::requireCsrf($request);
        if(($user['role']??'')!=='admin'){
            $permission=$write?'master-data.write':'master-data.read';
            $q=Database::connection()->prepare('SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key=? AND granted=1 LIMIT 1');
            $q->execute([(string)$user['role'],$permission]);if(!$q->fetchColumn())Response::json(['error'=>'دسترسی داده‌های پایه کافی نیست'],403);
        }
        return $user;
    }
    private static function audit(array $user,string $type,int $id,string $action,mixed $before=null,mixed $after=null): void
    {
        $q=Database::connection()->prepare('INSERT INTO master_data_audit(entity_type,entity_id,action,actor_user_id,before_data,after_data) VALUES(?,?,?,?,?,?)');
        $q->execute([$type,$id,$action,$user['id'],$before===null?null:self::json($before),$after===null?null:self::json($after)]);
    }
    private static function factor(mixed $v): ?string
    {
        if(is_int($v))$v=(string)$v;
        if(!is_string($v)&&!is_float($v))return null;
        $s=trim((string)$v);
        if(!preg_match('/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,8})?$/D',$s))return null;
        if((float)$s<=0)return null;
        return $s;
    }
    private static function itemSet(int $id): ?array
    {
        $q=Database::connection()->prepare('SELECT * FROM master_data_sets WHERE id=?');$q->execute([$id]);$r=$q->fetch();return $r?:null;
    }

    public static function dispatch(Request $request,string $path,string $method): bool
    {
        $db=Database::connection();
        if($path==='/api/master-data/overview'&&$method==='GET'){
            self::user($request);
            $out=[];
            foreach([
                'sets'=>'SELECT * FROM master_data_sets ORDER BY title,id',
                'codes'=>'SELECT * FROM master_data_codes ORDER BY namespace,code',
                'units'=>'SELECT * FROM master_units ORDER BY unit_type,title',
                'audit'=>'SELECT id,entity_type,entity_id,action,actor_user_id,created_at FROM master_data_audit ORDER BY created_at DESC LIMIT 100'
            ] as $key=>$sql)$out[$key]=$db->query($sql)->fetchAll();
            Response::json($out);
        }

        if($path==='/api/master-data/sets'&&$method==='POST'){
            $user=self::user($request,true);$b=$request->json();$key=self::clean($b['dataKey']??null);$title=self::clean($b['title']??null);
            if(!$key||!$title||!preg_match('/^[a-z0-9][a-z0-9._-]{1,79}$/D',$key)||strlen($title)>190)Response::json(['error'=>'کلید یا عنوان مجموعه داده معتبر نیست'],400);
            $q=$db->prepare('INSERT INTO master_data_sets(data_key,title,description) VALUES(?,?,?)');
            try{$q->execute([$key,$title,self::clean($b['description']??null)??'']);}catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کلید مجموعه داده تکراری است'],409);throw $e;}
            $id=(int)$db->lastInsertId();$q=$db->prepare('SELECT * FROM master_data_sets WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,'set',$id,'create',null,$row);Response::json($row,201);
        }

        if(preg_match('#^/api/master-data/sets/([0-9]+)$#D',$path,$m)&&$method==='PATCH'){
            $user=self::user($request,true);$id=(int)$m[1];$q=$db->prepare('SELECT * FROM master_data_sets WHERE id=?');$q->execute([$id]);$old=$q->fetch();if(!$old)Response::json(['error'=>'مجموعه داده پیدا نشد'],404);
            $b=$request->json();if((int)$old['is_system']===1&&array_key_exists('dataKey',$b))Response::json(['error'=>'کلید مجموعه سیستمی قابل تغییر نیست'],409);
            $title=self::clean($b['title']??null);$description=array_key_exists('description',$b)?(self::clean($b['description'])??''):null;$active=array_key_exists('isActive',$b)?(bool)$b['isActive']:null;
            $q=$db->prepare('UPDATE master_data_sets SET title=COALESCE(?,title),description=COALESCE(?,description),is_active=COALESCE(?,is_active),updated_at=UTC_TIMESTAMP() WHERE id=?');
            $q->execute([$title,$description,$active===null?null:($active?1:0),$id]);$q=$db->prepare('SELECT * FROM master_data_sets WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,'set',$id,'update',$old,$row);Response::json($row);
        }

        if(preg_match('#^/api/master-data/sets/([0-9]+)/items$#D',$path,$m)&&$method==='GET'){
            self::user($request);$setId=(int)$m[1];if(!self::itemSet($setId))Response::json(['error'=>'مجموعه داده پیدا نشد'],404);
            $q=$db->prepare('SELECT * FROM master_data_items WHERE data_set_id=? ORDER BY sort_order,title,id');$q->execute([$setId]);Response::json(['items'=>$q->fetchAll()]);
        }

        if(preg_match('#^/api/master-data/sets/([0-9]+)/items$#D',$path,$m)&&$method==='POST'){
            $user=self::user($request,true);$setId=(int)$m[1];if(!self::itemSet($setId))Response::json(['error'=>'مجموعه داده پیدا نشد'],404);
            $b=$request->json();$key=self::clean($b['itemKey']??null);$title=self::clean($b['title']??null);$parent=isset($b['parentId'])?(int)$b['parentId']:null;
            if(!$key||!$title||!preg_match('/^[a-z0-9][a-z0-9._-]{1,79}$/D',$key)||strlen($title)>190)Response::json(['error'=>'کلید یا عنوان آیتم معتبر نیست'],400);
            if($parent){$q=$db->prepare('SELECT 1 FROM master_data_items WHERE id=? AND data_set_id=?');$q->execute([$parent,$setId]);if(!$q->fetchColumn())Response::json(['error'=>'والد باید در همان مجموعه داده باشد'],400);}
            $q=$db->prepare('INSERT INTO master_data_items(data_set_id,item_key,title,code,parent_id,sort_order,metadata) VALUES(?,?,?,?,?,?,?)');
            try{$q->execute([$setId,$key,$title,self::clean($b['code']??null),$parent,(int)($b['sortOrder']??0),self::json($b['metadata']??new \stdClass())]);}
            catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کلید آیتم تکراری است'],409);throw $e;}
            $id=(int)$db->lastInsertId();$q=$db->prepare('SELECT * FROM master_data_items WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,'item',$id,'create',null,$row);Response::json($row,201);
        }

        if(preg_match('#^/api/master-data/items/([0-9]+)$#D',$path,$m)&&$method==='PATCH'){
            $user=self::user($request,true);$id=(int)$m[1];$q=$db->prepare('SELECT * FROM master_data_items WHERE id=?');$q->execute([$id]);$old=$q->fetch();if(!$old)Response::json(['error'=>'آیتم داده پایه پیدا نشد'],404);
            $b=$request->json();$title=self::clean($b['title']??null);$code=array_key_exists('code',$b)?self::clean($b['code']):null;$sort=array_key_exists('sortOrder',$b)?(int)$b['sortOrder']:null;$active=array_key_exists('isActive',$b)?(bool)$b['isActive']:null;$metadata=array_key_exists('metadata',$b)?self::json($b['metadata']):null;
            $q=$db->prepare('UPDATE master_data_items SET title=COALESCE(?,title),code=COALESCE(?,code),sort_order=COALESCE(?,sort_order),is_active=COALESCE(?,is_active),metadata=COALESCE(?,metadata),updated_at=UTC_TIMESTAMP() WHERE id=?');
            $q->execute([$title,$code,$sort,$active===null?null:($active?1:0),$metadata,$id]);$q=$db->prepare('SELECT * FROM master_data_items WHERE id=?');$q->execute([$id]);$row=$q->fetch();self::audit($user,'item',$id,'update',$old,$row);Response::json($row);
        }

        if($path==='/api/master-data/codes'&&$method==='POST'){
            self::user($request,true);$b=$request->json();$namespace=self::clean($b['namespace']??null);$code=self::clean($b['code']??null);$title=self::clean($b['title']??null);
            if(!$namespace||!$code||!$title||strlen($namespace)>100||strlen($code)>100||strlen($title)>190)Response::json(['error'=>'کد مرجع معتبر نیست'],400);
            $q=$db->prepare('INSERT INTO master_data_codes(namespace,code,title,value) VALUES(?,?,?,?)');
            try{$q->execute([$namespace,$code,$title,array_key_exists('value',$b)?self::json($b['value']):null]);}catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کد در این فضای نام تکراری است'],409);throw $e;}
            Response::json(['id'=>(int)$db->lastInsertId()],201);
        }

        if($path==='/api/master-data/units'&&$method==='POST'){
            self::user($request,true);$b=$request->json();$key=self::clean($b['unitKey']??null);$title=self::clean($b['title']??null);$type=self::clean($b['unitType']??null);$base=self::clean($b['baseUnitKey']??null);$factor=self::factor($b['factor']??'1');
            if(!$key||!$title||!$type||!$base||$factor===null||strlen($key)>80||strlen($title)>190||strlen($type)>80)Response::json(['error'=>'تعریف واحد اندازه‌گیری معتبر نیست'],400);
            $q=$db->prepare('INSERT INTO master_units(unit_key,title,symbol,unit_type,factor,base_unit_key) VALUES(?,?,?,?,?,?)');
            try{$q->execute([$key,$title,self::clean($b['symbol']??null),$type,$factor,$base]);}catch(\PDOException $e){if($e->getCode()==='23000')Response::json(['error'=>'کلید واحد تکراری است'],409);throw $e;}
            Response::json(['id'=>(int)$db->lastInsertId()],201);
        }

        return false;
    }
}
