<?php
declare(strict_types=1);
namespace Sookar\Security;
use Sookar\Database\Database;
use Sookar\Http\Request;

final class TenantContext
{
    private static function host(Request $request): string {
        $raw=trim((string)($request->header('Host')??''));
        if($raw==='')return '';
        $parsed=parse_url('http://'.$raw,PHP_URL_HOST);
        return is_string($parsed)?strtolower(rtrim($parsed,'.')):'';
    }
    public static function resolve(Request $request,array $user): ?array {
        $db=Database::connection();$requested=trim((string)($request->header('X-Tenant-Id')??''));
        $admin=($user['role']??'')==='admin';
        if($requested!==''){
            $sql=$admin
                ?"SELECT id,name,code FROM tenants WHERE id=? AND status='active'"
                :"SELECT t.id,t.name,t.code FROM tenants t JOIN user_tenants ut ON ut.tenant_id=t.id WHERE ut.user_id=? AND t.id=? AND t.status='active'";
            $q=$db->prepare($sql);$q->execute($admin?[$requested]:[(string)$user['id'],$requested]);$row=$q->fetch();
            return $row?:null;
        }
        $host=self::host($request);
        if($host!==''){
            $q=$db->prepare("SELECT t.id,t.name,t.code FROM seller_domains d JOIN tenants t ON t.id=d.tenant_id WHERE d.hostname=? AND d.verification_status='verified' AND t.status='active' LIMIT 1");
            $q->execute([$host]);$tenant=$q->fetch();
            if($tenant){
                if($admin)return $tenant;
                $q=$db->prepare('SELECT 1 FROM user_tenants WHERE user_id=? AND tenant_id=? LIMIT 1');$q->execute([(string)$user['id'],$tenant['id']]);
                if($q->fetchColumn())return $tenant;
            }
        }
        if($admin){
            $q=$db->query("SELECT id,name,code FROM tenants WHERE status='active' ORDER BY created_at LIMIT 1");
        }else{
            $q=$db->prepare("SELECT t.id,t.name,t.code FROM tenants t JOIN user_tenants ut ON ut.tenant_id=t.id WHERE ut.user_id=? AND t.status='active' ORDER BY ut.is_default DESC,t.created_at LIMIT 1");
            $q->execute([(string)$user['id']]);
        }
        $row=$q->fetch();return $row?:null;
    }
    public static function resolvePublic(Request $request,string $requestedCode=''): ?array {
        $db=Database::connection();$host=self::host($request);
        if($host!==''){
            $q=$db->prepare("SELECT t.id,t.name,t.code FROM seller_domains d JOIN tenants t ON t.id=d.tenant_id WHERE d.hostname=? AND d.verification_status='verified' AND t.status='active' LIMIT 1");
            $q->execute([$host]);$row=$q->fetch();if($row)return $row;
        }
        $code=trim($requestedCode);$platformHost=$host==='sookar.ir'||$host==='www.sookar.ir';
        if($host!==''&&$code===''&&!$platformHost)return null;
        if($code!==''){$q=$db->prepare("SELECT id,name,code FROM tenants WHERE code=? AND status='active'");$q->execute([$code]);}
        else{$q=$db->query("SELECT id,name,code FROM tenants WHERE status='active' ORDER BY created_at LIMIT 1");}
        $row=$q->fetch();return $row?:null;
    }
}
