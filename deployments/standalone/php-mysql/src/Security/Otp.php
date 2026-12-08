<?php
declare(strict_types=1);
namespace Sookar\Security;
use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class Otp
{
    private static function uuid(): string { $b=random_bytes(16);$b[6]=chr((ord($b[6])&0x0f)|0x40);$b[8]=chr((ord($b[8])&0x3f)|0x80);return vsprintf('%s%s-%s-%s-%s-%s%s%s',str_split(bin2hex($b),4)); }
    private static function digits(string $value): string {
        return strtr($value, ['۰'=>'0','۱'=>'1','۲'=>'2','۳'=>'3','۴'=>'4','۵'=>'5','۶'=>'6','۷'=>'7','۸'=>'8','۹'=>'9','٠'=>'0','١'=>'1','٢'=>'2','٣'=>'3','٤'=>'4','٥'=>'5','٦'=>'6','٧'=>'7','٨'=>'8','٩'=>'9']);
    }
    public static function normalizePhone(string $value): string {
        $digits=preg_replace('/\D+/', '', self::digits($value)) ?? '';
        if(str_starts_with($digits,'0098'))$digits=substr($digits,2);
        if(str_starts_with($digits,'98'))$digits='0'.substr($digits,2);
        return preg_match('/^09[0-9]{9}$/D',$digits)?$digits:'';
    }
    private static function pepper(): string {
        $value=(string)($GLOBALS['sookar_config']['app']['otp_pepper']??'');
        if(strlen($value)<24)throw new \RuntimeException('OTP pepper is not configured');
        return $value;
    }
    private static function digest(string $phone,string $code): string {
        return hash_hmac('sha256',$phone.':'.$code,self::pepper());
    }
    private static function ip(Request $request): string {
        $ip=(string)($_SERVER['REMOTE_ADDR']??'127.0.0.1');
        return filter_var($ip,FILTER_VALIDATE_IP)?$ip:'127.0.0.1';
    }
    private static function phoneVariants(string $phone): array {
        $base=[$phone,'98'.substr($phone,1),'0098'.substr($phone,1)];
        $out=[];
        foreach($base as $v){
            $out[]=$v;
            $out[]=strtr($v,['0'=>'۰','1'=>'۱','2'=>'۲','3'=>'۳','4'=>'۴','5'=>'۵','6'=>'۶','7'=>'۷','8'=>'۸','9'=>'۹']);
            $out[]=strtr($v,['0'=>'٠','1'=>'١','2'=>'٢','3'=>'٣','4'=>'٤','5'=>'٥','6'=>'٦','7'=>'٧','8'=>'٨','9'=>'٩']);
        }
        return array_values(array_unique($out));
    }
    private static function send(string $phone,string $code): array {
        $cfg=$GLOBALS['sookar_config']['sms']??[];
        $key=trim((string)($cfg['kavenegar_api_key']??''));
        if($key===''||$key==='YOUR_API_KEY')return ['ok'=>false,'info'=>'sms_provider_not_configured'];
        $fields=['receptor'=>$phone,'message'=>"کد ورود سوکار: {$code}\nاین کد را به کسی ندهید."];
        $sender=trim((string)($cfg['kavenegar_sender']??''));if($sender!=='')$fields['sender']=$sender;
        $url='https://api.kavenegar.com/v1/'.rawurlencode($key).'/sms/send.json';
        $context=stream_context_create(['http'=>['method'=>'POST','header'=>"Content-Type: application/x-www-form-urlencoded\r\n",'content'=>http_build_query($fields),'timeout'=>10,'ignore_errors'=>true]]);
        $raw=@file_get_contents($url,false,$context);
        if($raw===false)return ['ok'=>false,'info'=>'sms_transport_failed'];
        $body=json_decode($raw,true);$status=(int)($body['return']['status']??0);
        $ok=$status>=200&&$status<300;
        return ['ok'=>$ok,'info'=>$ok?'provider_accepted':'provider_status_'.$status];
    }
    public static function dispatch(Request $request,string $path,string $method): bool {
        if($method==='POST'&&$path==='/api/auth/otp/request'){
            $body=$request->json();$phone=self::normalizePhone((string)($body['phone']??''));
            if($phone==='')Response::json(['error'=>'شماره موبایل معتبر نیست'],400);
            if(!Captcha::verify((string)($body['humanCheck']??''),(string)($body['humanAnswer']??'')))Response::json(['error'=>'کد امنیتی نادرست یا منقضی شده است'],400);
            $cfg=$GLOBALS['sookar_config'];
            if(strlen((string)($cfg['app']['otp_pepper']??''))<24||trim((string)($cfg['sms']['kavenegar_api_key']??''))==='')Response::json(['error'=>'سرویس ورود پیامکی هنوز پیکربندی نشده است'],503);
            $db=Database::connection();$ip=self::ip($request);
            $q=$db->prepare("SELECT SUM(phone=?) phone_count,SUM(requested_ip=?) ip_count FROM otp_challenges WHERE created_at>UTC_TIMESTAMP()-INTERVAL 1 HOUR");
            $q->execute([$phone,$ip]);$rate=$q->fetch()?:[];
            if((int)($rate['phone_count']??0)>=5)Response::json(['error'=>'برای این شماره در یک ساعت بیش از حد درخواست ثبت شده است'],429);
            if((int)($rate['ip_count']??0)>=20)Response::json(['error'=>'تعداد درخواست از این شبکه زیاد است؛ بعداً تلاش کنید'],429);
            $q=$db->prepare("SELECT expires_at,resend_at FROM otp_challenges WHERE phone=? AND purpose='login' ORDER BY created_at DESC LIMIT 1");$q->execute([$phone]);$latest=$q->fetch();
            if($latest&&strtotime((string)$latest['resend_at'])>time())Response::json(['error'=>'ارسال مجدد هنوز ممکن نیست','expiresIn'=>max(0,strtotime((string)$latest['expires_at'])-time()),'resendIn'=>max(0,strtotime((string)$latest['resend_at'])-time())],429);
            $variants=self::phoneVariants($phone);$marks=implode(',',array_fill(0,count($variants),'?'));
            $q=$db->prepare("SELECT u.id,u.email,u.full_name,u.role FROM users u JOIN user_contact_methods c ON c.user_id=u.id WHERE u.status='active' AND c.channel='sms' AND c.status='active' AND c.verified_at IS NOT NULL AND c.value IN ($marks) ORDER BY c.is_primary DESC LIMIT 2");
            $q->execute($variants);$users=$q->fetchAll();
            if(count($users)!==1){
                $dummy=self::digest($phone,str_pad((string)random_int(0,999999),6,'0',STR_PAD_LEFT));
                $db->prepare("INSERT INTO otp_challenges(id,phone,purpose,code_hash,requested_ip,send_status,send_info,expires_at,resend_at,consumed_at) VALUES(?,?,'login',?,?,'failed','account_not_eligible',UTC_TIMESTAMP()+INTERVAL 120 SECOND,UTC_TIMESTAMP()+INTERVAL 120 SECOND,UTC_TIMESTAMP())")->execute([self::uuid(),$phone,$dummy,$ip]);
                Response::json(['message'=>'اگر شماره متعلق به حساب فعال و تأییدشده باشد، کد ورود ارسال می‌شود'],202);
            }
            $code=str_pad((string)random_int(0,999999),6,'0',STR_PAD_LEFT);$digest=self::digest($phone,$code);
            $db->beginTransaction();
            try{
                $db->prepare("UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP() WHERE phone=? AND purpose='login' AND consumed_at IS NULL")->execute([$phone]);
                $challengeId=self::uuid();
                $db->prepare("INSERT INTO otp_challenges(id,phone,purpose,code_hash,requested_ip,expires_at,resend_at) VALUES(?,?,'login',?,?,UTC_TIMESTAMP()+INTERVAL 120 SECOND,UTC_TIMESTAMP()+INTERVAL 120 SECOND)")->execute([$challengeId,$phone,$digest,$ip]);
                $db->commit();
            }catch(\Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
            $sent=self::send($phone,$code);
            $db->prepare("UPDATE otp_challenges SET send_status=?,send_info=?,consumed_at=CASE WHEN ?='failed' THEN UTC_TIMESTAMP() ELSE consumed_at END WHERE id=?")->execute([$sent['ok']?'sent':'failed',$sent['info'],$sent['ok']?'sent':'failed',$challengeId]);
            if(!$sent['ok'])Response::json(['error'=>'ارسال پیامک انجام نشد؛ تنظیمات درگاه پیامک را بررسی کنید'],502);
            Response::json(['message'=>'کد ورود ارسال شد','expiresIn'=>120,'resendIn'=>120],202);
        }
        if($method==='POST'&&$path==='/api/auth/otp/verify'){
            $body=$request->json();$phone=self::normalizePhone((string)($body['phone']??''));$code=preg_replace('/\D+/','',self::digits((string)($body['code']??'')))??'';
            if($phone===''||!preg_match('/^[0-9]{6}$/D',$code))Response::json(['error'=>'شماره موبایل یا کد شش‌رقمی معتبر نیست'],400);
            $db=Database::connection();$ip=self::ip($request);
            $db->prepare('INSERT INTO otp_verification_attempts(id,requested_ip,phone) VALUES(?,?,?)')->execute([self::uuid(),$ip,$phone]);
            $q=$db->prepare("SELECT COUNT(*) FROM otp_verification_attempts WHERE requested_ip=? AND attempted_at>UTC_TIMESTAMP()-INTERVAL 15 MINUTE");$q->execute([$ip]);
            if((int)$q->fetchColumn()>40)Response::json(['error'=>'تلاش‌های زیاد از این شبکه؛ کمی بعد دوباره امتحان کنید'],429);
            $user=null;$db->beginTransaction();
            try{
                $q=$db->prepare("SELECT id,code_hash,attempts,expires_at FROM otp_challenges WHERE phone=? AND purpose='login' AND consumed_at IS NULL AND send_status='sent' ORDER BY created_at DESC LIMIT 1 FOR UPDATE");$q->execute([$phone]);$challenge=$q->fetch();
                if(!$challenge||strtotime((string)$challenge['expires_at'])<time()){$db->rollBack();Response::json(['error'=>'کد منقضی شده یا پیدا نشد؛ کد جدید بگیرید'],400);}
                if((int)$challenge['attempts']>=5){$db->prepare('UPDATE otp_challenges SET consumed_at=UTC_TIMESTAMP() WHERE id=?')->execute([$challenge['id']]);$db->commit();Response::json(['error'=>'تعداد تلاش بیش از حد است؛ کد جدید بگیرید'],429);}
                $valid=hash_equals((string)$challenge['code_hash'],self::digest($phone,$code));
                $db->prepare('UPDATE otp_challenges SET attempts=attempts+1,consumed_at=CASE WHEN ?=1 OR attempts+1>=5 THEN UTC_TIMESTAMP() ELSE consumed_at END WHERE id=?')->execute([$valid?1:0,$challenge['id']]);
                if(!$valid){$db->commit();Response::json(['error'=>'کد ورود نادرست است'],400);}
                $variants=self::phoneVariants($phone);$marks=implode(',',array_fill(0,count($variants),'?'));
                $q=$db->prepare("SELECT u.id,u.email,u.full_name,u.role FROM users u JOIN user_contact_methods c ON c.user_id=u.id WHERE u.status='active' AND c.channel='sms' AND c.status='active' AND c.verified_at IS NOT NULL AND c.value IN ($marks) ORDER BY c.is_primary DESC LIMIT 2 FOR UPDATE");
                $q->execute($variants);$found=$q->fetchAll();if(count($found)===1)$user=$found[0];
                $db->commit();
            }catch(\Throwable $e){if($db->inTransaction())$db->rollBack();throw $e;}
            if(!$user)Response::json(['error'=>'حساب فعال و تأییدشده‌ای برای این شماره پیدا نشد'],401);
            Auth::loginUser($user);
            Auth::setTenantContext(TenantContext::resolve($request, $user));
            $authenticated = Auth::user() ?? $user;
            $db->prepare('INSERT INTO security_login_events(user_id,tenant_id,email,ip_address,user_agent,success) VALUES(?,?,?,?,?,1)')->execute([$user['id'],$authenticated['tenantId']??null,$user['email'],$ip,substr((string)($request->header('User-Agent')??''),0,1000)]);
            Response::json(['user'=>['id'=>$user['id'],'email'=>$user['email'],'fullName'=>$user['full_name'],'role'=>$user['role'],'tenantId'=>$authenticated['tenantId']??null],'csrfToken'=>Auth::csrfToken()]);
        }
        return false;
    }
}
