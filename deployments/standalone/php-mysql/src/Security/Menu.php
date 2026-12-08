<?php
declare(strict_types=1);
namespace Sookar\Security;

use Sookar\Database\Database;
use Sookar\Http\Request;
use Sookar\Http\Response;

final class Menu
{
    private const ROOT_KEYS = [
        '01-dashboard','02-organizations','03-users-access','04-customers-360','05-smart-calendar',
        '06-business-rules','07-sla','08-accounting-finance','09-commerce-stores','10-domains',
        '11-merchants','12-sellers','13-payments-settlement','14-form-builder','15-menu-builder',
        '16-page-builder','17-frontend-management','18-notifications','19-documents-governance','20-system-settings'
    ];

    private static function user(): array
    {
        $user = Auth::user();
        if (!$user) Response::json(['error'=>'احراز هویت لازم است'], 401);
        return $user;
    }

    private static function allowed(array $user, string $permission): bool
    {
        if (($user['role'] ?? '') === 'admin') return true;
        $q = Database::connection()->prepare('SELECT 1 FROM identity_role_permissions WHERE role_key=? AND permission_key=? AND granted=1 LIMIT 1');
        $q->execute([(string)$user['role'], $permission]);
        return (bool)$q->fetchColumn();
    }

    private static function guard(Request $request, string $permission): array
    {
        $user = self::user();
        Auth::requireCsrf($request);
        if (!self::allowed($user, $permission)) Response::json(['error'=>'دسترسی کافی نیست'], 403);
        return $user;
    }

    private static function uuidActor(array $user): array
    {
        return ['id'=>(string)$user['id'], 'tenantId'=>$user['tenantId'] ?? null];
    }

    private static function parentId(?string $parentKey): ?int
    {
        $parentKey = trim((string)$parentKey);
        if ($parentKey === '') return null;
        $q = Database::connection()->prepare('SELECT id FROM menu_items WHERE menu_key=? LIMIT 1');
        $q->execute([$parentKey]);
        $id = $q->fetchColumn();
        if ($id === false) Response::json(['error'=>'منوی والد پیدا نشد'], 400);
        return (int)$id;
    }

    private static function ensureNoCycle(int $itemId, ?int $parentId): void
    {
        if ($parentId === null) return;
        if ($itemId === $parentId) Response::json(['error'=>'آیتم منو نمی‌تواند والد خودش باشد'], 400);
        $db = Database::connection();
        $q = $db->prepare('WITH RECURSIVE descendants(id) AS (SELECT id FROM menu_items WHERE parent_id=? UNION ALL SELECT m.id FROM menu_items m JOIN descendants d ON m.parent_id=d.id) SELECT 1 FROM descendants WHERE id=? LIMIT 1');
        $q->execute([$itemId, $parentId]);
        if ($q->fetchColumn()) Response::json(['error'=>'انتخاب این والد باعث ایجاد چرخه در منو می‌شود'], 400);
    }

    private static function decodeChildren(mixed $value): array
    {
        if (is_array($value)) return $value;
        if (!is_string($value) || $value === '') return [];
        $decoded = json_decode($value, true);
        return is_array($decoded) ? $decoded : [];
    }

    private static function item(array $row): array
    {
        return [
            'id'=>(int)$row['id'],
            'menu_key'=>$row['menu_key'],
            'parent_id'=>$row['parent_id'] === null ? null : (int)$row['parent_id'],
            'title'=>$row['title'],
            'path'=>$row['path'],
            'icon'=>$row['icon'],
            'sort_order'=>(int)$row['sort_order'],
            'permission'=>$row['permission'],
            'children'=>self::decodeChildren($row['children'] ?? null),
            'is_shared'=>(bool)($row['is_shared'] ?? true),
            'child_items'=>$row['child_items'] ?? []
        ];
    }

    public static function dispatch(Request $request, string $path, string $method): bool
    {
        $db = Database::connection();

        if ($path === '/api/dashboard/menu-tree' && $method === 'GET') {
            $user = self::user();
            $panel = isset($_GET['panel']) && is_string($_GET['panel']) && trim($_GET['panel']) !== '' ? trim($_GET['panel']) : 'admin';
            $rootMarks = implode(',', array_fill(0, count(self::ROOT_KEYS), '?'));
            $sql = "SELECT mi.id,mi.menu_key,mi.parent_id,mi.title,mi.path,mi.icon,mi.sort_order,mi.permission,mi.children,
                           COALESCE(mip.is_shared,1) AS is_shared,COALESCE(mip.sort_order,mi.sort_order) AS panel_sort_order
                    FROM menu_items mi
                    LEFT JOIN menu_item_panels mip ON mip.menu_item_id=mi.id AND mip.panel_code=?
                    WHERE mi.is_active=1
                      AND (mip.menu_item_id IS NULL OR mip.is_visible=1)
                      AND (mi.menu_key IN ($rootMarks) OR mi.parent_id IS NOT NULL)";
            $args = array_merge([$panel], self::ROOT_KEYS);
            if (($user['role'] ?? '') !== 'admin') {
                $sql .= " AND (mi.permission IS NULL OR EXISTS (
                    SELECT 1 FROM identity_role_permissions rp
                    WHERE rp.role_key=? AND rp.permission_key=mi.permission AND rp.granted=1
                ))";
                $args[] = (string)$user['role'];
            }
            $sql .= ' ORDER BY COALESCE(mip.sort_order,mi.sort_order),mi.sort_order,mi.id';
            $q = $db->prepare($sql);
            $q->execute($args);
            $rows = $q->fetchAll();

            $roots = [];
            $childrenByParent = [];
            foreach ($rows as $row) {
                if ($row['parent_id'] === null) {
                    if (in_array((string)$row['menu_key'], self::ROOT_KEYS, true)) $roots[] = $row;
                    continue;
                }
                $parent = (string)$row['parent_id'];
                $childrenByParent[$parent] ??= [];
                $childrenByParent[$parent][] = $row;
            }
            $build = function(array $row) use (&$build, $childrenByParent): array {
                $children = $childrenByParent[(string)$row['id']] ?? [];
                usort($children, static fn(array $a, array $b): int =>
                    ((int)($a['panel_sort_order'] ?? $a['sort_order'])) <=> ((int)($b['panel_sort_order'] ?? $b['sort_order']))
                    ?: ((int)$a['id'] <=> (int)$b['id'])
                );
                $item = self::item($row);
                $item['child_items'] = array_map($build, $children);
                return $item;
            };
            usort($roots, static fn(array $a, array $b): int =>
                ((int)($a['panel_sort_order'] ?? $a['sort_order'])) <=> ((int)($b['panel_sort_order'] ?? $b['sort_order']))
                ?: ((int)$a['id'] <=> (int)$b['id'])
            );
            $items = array_map($build, $roots);
            Response::json(['panel'=>$panel,'items'=>$items,'total'=>count($items),'canonicalTotal'=>count(self::ROOT_KEYS)]);
        }

        if ($path === '/api/platform/modules/15-menu-builder/records' && $method === 'GET') {
            self::guard($request, 'menus:manage');
            $search = isset($_GET['q']) && is_string($_GET['q']) ? strtolower(trim($_GET['q'])) : '';
            $q = $db->prepare("SELECT mi.id,mi.menu_key,mi.parent_id,p.menu_key AS parent_menu_key,mi.title,mi.path,mi.icon,mi.sort_order,mi.permission,mi.is_active,mi.children
                               FROM menu_items mi LEFT JOIN menu_items p ON p.id=mi.parent_id
                               WHERE (?='' OR LOWER(COALESCE(mi.menu_key,'')) LIKE CONCAT('%',?,'%') OR LOWER(mi.title) LIKE CONCAT('%',?,'%') OR LOWER(mi.path) LIKE CONCAT('%',?,'%'))
                               ORDER BY mi.sort_order,mi.id");
            $q->execute([$search,$search,$search,$search]);
            $items = [];
            foreach ($q->fetchAll() as $row) {
                $active = (bool)$row['is_active'];
                $items[] = [
                    'id'=>(int)$row['id'],'record_type'=>'menu-definition','title'=>$row['title'],'status'=>$active?'فعال':'غیرفعال',
                    'data'=>[
                        'menu-code'=>$row['menu_key'] ?? '', 'menu-title'=>$row['title'], 'menu-key'=>$row['menu_key'] ?? '',
                        'parent-code'=>$row['parent_menu_key'] ?? '', 'menu-type'=>$row['parent_id'] === null ? 'گروه اصلی' : 'زیرمنو',
                        'route'=>$row['path'], 'icon'=>$row['icon'] ?? '', 'order-index'=>(int)$row['sort_order'],
                        'access-level'=>$row['permission'] ? 'نقش‌محور' : 'کاربران واردشده',
                        'visibility'=>$active ? 'نمایش داده شود' : 'مخفی', 'status'=>$active?'فعال':'غیرفعال',
                        'target'=>'همین صفحه','permission'=>$row['permission'] ?? '', 'description'=>'','notes'=>'',
                        'parent-id'=>$row['parent_id'] === null ? null : (int)$row['parent_id']
                    ]
                ];
            }
            Response::json(['items'=>$items,'total'=>count($items)]);
        }

        if ($path === '/api/platform/modules/15-menu-builder/records' && $method === 'POST') {
            $actor = self::guard($request, 'menus:manage');
            $body = $request->json();
            $data = is_array($body['data'] ?? null) ? $body['data'] : [];
            $title = trim((string)($body['title'] ?? ''));
            $key = trim((string)($data['menu-key'] ?? ''));
            if ($title === '' || !preg_match('/^[a-zA-Z0-9][a-zA-Z0-9:_-]{1,119}$/D', $key)) Response::json(['error'=>'عنوان و کلید معتبر منو الزامی است'], 400);
            $parentId = self::parentId(isset($data['parent-code']) ? (string)$data['parent-code'] : null);
            if ($parentId === null) Response::json(['error'=>'آیتم جدید باید زیر یکی از ۲۰ ریشه استاندارد منو قرار بگیرد'],400);
            $pathValue = trim((string)($data['route'] ?? '#')) ?: '#';
            if (strlen($pathValue) > 500) Response::json(['error'=>'مسیر منو بیش از حد طولانی است'], 400);
            $icon = trim((string)($data['icon'] ?? ''));
            $permission = trim((string)($data['permission'] ?? ''));
            $sort = filter_var($data['order-index'] ?? 0, FILTER_VALIDATE_INT);
            $active = (string)($data['status'] ?? 'پیش‌نویس') === 'فعال';
            try {
                $q = $db->prepare('INSERT INTO menu_items(menu_key,parent_id,title,path,icon,sort_order,permission,is_active,children) VALUES(?,?,?,?,?,?,?,?,?)');
                $q->execute([$key,$parentId,$title,$pathValue,$icon !== '' ? $icon : null,$sort === false ? 0 : $sort,$permission !== '' ? $permission : null,$active ? 1 : 0,'[]']);
            } catch (\PDOException $e) {
                if ($e->getCode() === '23000') Response::json(['error'=>'این کلید منو قبلاً ثبت شده است'], 409);
                throw $e;
            }
            $id = (int)$db->lastInsertId();
            Audit::record(self::uuidActor($actor),'menu.item.created','menu-item',(string)$id,['menuKey'=>$key,'title'=>$title]);
            Response::json(['id'=>$id,'record_type'=>'menu-definition','title'=>$title,'status'=>$active?'فعال':'غیرفعال','data'=>$data],201);
        }

        if (preg_match('#^/api/platform/modules/15-menu-builder/records/([0-9]+)$#D', $path, $match) && $method === 'PATCH') {
            $actor = self::guard($request, 'menus:manage');
            $body = $request->json();
            $data = is_array($body['data'] ?? null) ? $body['data'] : [];
            $id = (int)$match[1];
            $current = $db->prepare('SELECT menu_key FROM menu_items WHERE id=?');
            $current->execute([$id]);
            $row = $current->fetch();
            if (!$row) Response::json(['error'=>'آیتم منو پیدا نشد'],404);
            $key = trim((string)($data['menu-key'] ?? $row['menu_key']));
            if (in_array((string)$row['menu_key'], self::ROOT_KEYS, true) && $key !== (string)$row['menu_key']) Response::json(['error'=>'کلید ریشه استاندارد قابل تغییر نیست'],409);
            if (!preg_match('/^[a-zA-Z0-9][a-zA-Z0-9:_-]{1,119}$/D',$key)) Response::json(['error'=>'کلید منو معتبر نیست'],400);
            $parentId = self::parentId(isset($data['parent-code']) ? (string)$data['parent-code'] : null);
            if ($parentId === null && !in_array((string)$row['menu_key'], self::ROOT_KEYS, true)) Response::json(['error'=>'زیرمنو باید به یکی از ریشه‌های استاندارد متصل باشد'],400);
            self::ensureNoCycle($id,$parentId);
            $title = trim((string)($body['title'] ?? ''));
            $pathValue = trim((string)($data['route'] ?? '#')) ?: '#';
            $icon = trim((string)($data['icon'] ?? ''));
            $permission = trim((string)($data['permission'] ?? ''));
            $sort = filter_var($data['order-index'] ?? 0,FILTER_VALIDATE_INT);
            $active = (string)($data['status'] ?? 'غیرفعال') === 'فعال';
            try {
                $q = $db->prepare('UPDATE menu_items SET title=COALESCE(?,title),menu_key=?,parent_id=?,path=?,icon=?,sort_order=?,permission=?,is_active=?,updated_at=UTC_TIMESTAMP() WHERE id=?');
                $q->execute([$title !== '' ? $title : (trim((string)($data['menu-title'] ?? '')) !== '' ? trim((string)$data['menu-title']) : null),$key,$parentId,$pathValue,$icon !== '' ? $icon : null,$sort === false ? 0 : $sort,$permission !== '' ? $permission : null,$active ? 1 : 0,$id]);
            } catch (\PDOException $e) {
                if ($e->getCode() === '23000') Response::json(['error'=>'این کلید منو قبلاً ثبت شده است'],409);
                throw $e;
            }
            Audit::record(self::uuidActor($actor),'menu.item.updated','menu-item',(string)$id,['menuKey'=>$key]);
            Response::json(['id'=>$id,'record_type'=>'menu-definition','title'=>$title,'status'=>$active?'فعال':'غیرفعال','data'=>$data]);
        }

        if (preg_match('#^/api/platform/modules/15-menu-builder/records/([0-9]+)$#D', $path, $match) && $method === 'DELETE') {
            $actor = self::guard($request, 'menus:manage');
            $id = (int)$match[1];
            $q = $db->prepare('SELECT menu_key FROM menu_items WHERE id=?');
            $q->execute([$id]);
            $row = $q->fetch();
            if (!$row) Response::json(['error'=>'آیتم منو پیدا نشد'],404);
            if (in_array((string)$row['menu_key'], self::ROOT_KEYS, true)) Response::json(['error'=>'ریشه‌های استاندارد منوی سازمان قابل حذف نیستند'],409);
            $q = $db->prepare('SELECT 1 FROM menu_items WHERE parent_id=? LIMIT 1');
            $q->execute([$id]);
            if ($q->fetchColumn()) Response::json(['error'=>'این آیتم دارای زیرمنو است و ابتدا باید زیرمنوها تعیین تکلیف شوند'],409);
            $q = $db->prepare('DELETE FROM menu_items WHERE id=?');
            $q->execute([$id]);
            Audit::record(self::uuidActor($actor),'menu.item.deleted','menu-item',(string)$id);
            Response::json(['ok'=>true,'id'=>$id]);
        }

        if (preg_match('#^/api/dashboard/menu-items/([0-9]+)$#D',$path,$match) && $method==='PATCH') {
            $actor = self::guard($request,'menus:manage');
            $body = $request->json();
            $id = (int)$match[1];
            $q = $db->prepare('SELECT menu_key FROM menu_items WHERE id=?');
            $q->execute([$id]);
            $current = $q->fetch();
            if (!$current) Response::json(['error'=>'آیتم منو پیدا نشد'],404);
            $title = array_key_exists('title',$body) ? trim((string)$body['title']) : null;
            $route = array_key_exists('path',$body) ? trim((string)$body['path']) : null;
            $permission = array_key_exists('permission',$body) ? (trim((string)$body['permission']) ?: null) : null;
            $parent = array_key_exists('parentId',$body) ? ($body['parentId'] === null ? null : (int)$body['parentId']) : null;
            if (in_array((string)$current['menu_key'],self::ROOT_KEYS,true) && $parent !== null) Response::json(['error'=>'ریشه استاندارد نمی‌تواند زیرمنو شود'],409);
            if ($parent === null && !in_array((string)$current['menu_key'],self::ROOT_KEYS,true)) Response::json(['error'=>'زیرمنو باید به یکی از ریشه‌های استاندارد متصل باشد'],400);
            if ($parent !== null) {
                $check = $db->prepare('SELECT 1 FROM menu_items WHERE id=?');
                $check->execute([$parent]);
                if (!$check->fetchColumn()) Response::json(['error'=>'والد منو پیدا نشد'],400);
                self::ensureNoCycle($id,$parent);
            }
            $children = array_key_exists('children',$body) ? json_encode(is_array($body['children']) ? $body['children'] : [],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR) : null;
            $q = $db->prepare('UPDATE menu_items SET title=COALESCE(?,title),path=COALESCE(?,path),permission=?,parent_id=?,children=COALESCE(?,children),updated_at=UTC_TIMESTAMP() WHERE id=?');
            $q->execute([$title !== '' ? $title : null,$route !== '' ? $route : null,$permission,$parent,$children,$id]);
            Audit::record(self::uuidActor($actor),'menu.item.updated','menu-item',(string)$id,['route'=>$route]);
            Response::json(['ok'=>true,'id'=>$id]);
        }

        if (preg_match('#^/api/dashboard/menu-items/([0-9]+)/move$#D',$path,$match) && $method==='PATCH') {
            $actor = self::guard($request,'menus:manage');
            $body = $request->json();
            $panel = trim((string)($body['panel'] ?? 'admin')) ?: 'admin';
            $sort = filter_var($body['sortOrder'] ?? null,FILTER_VALIDATE_INT);
            if ($sort === false || $sort === null) Response::json(['error'=>'ترتیب منو نامعتبر است'],400);
            $id=(int)$match[1];
            $parent = array_key_exists('parentId',$body) ? ($body['parentId']===null?null:(int)$body['parentId']) : null;
            $current=$db->prepare('SELECT menu_key FROM menu_items WHERE id=?');$current->execute([$id]);$currentRow=$current->fetch();
            if(!$currentRow)Response::json(['error'=>'آیتم منو پیدا نشد'],404);
            if($parent===null&&!in_array((string)$currentRow['menu_key'],self::ROOT_KEYS,true))Response::json(['error'=>'زیرمنو باید به یکی از ریشه‌های استاندارد متصل باشد'],400);
            $shared = array_key_exists('shared',$body) ? (bool)$body['shared'] : true;
            $visible = array_key_exists('visible',$body) ? (bool)$body['visible'] : true;
            self::ensureNoCycle($id,$parent);
            $db->beginTransaction();
            try {
                $q=$db->prepare('SELECT id FROM menu_items WHERE id=? FOR UPDATE');
                $q->execute([$id]);
                if(!$q->fetchColumn()){$db->rollBack();Response::json(['error'=>'آیتم منو پیدا نشد'],404);}
                $db->prepare('UPDATE menu_items SET parent_id=?,updated_at=UTC_TIMESTAMP() WHERE id=?')->execute([$parent,$id]);
                $q=$db->prepare('INSERT INTO menu_item_panels(menu_item_id,panel_code,is_shared,sort_order,is_visible) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE is_shared=VALUES(is_shared),sort_order=VALUES(sort_order),is_visible=VALUES(is_visible)');
                $q->execute([$id,$panel,$shared?1:0,$sort,$visible?1:0]);
                $db->commit();
            } catch (\Throwable $e) {
                if($db->inTransaction())$db->rollBack();
                throw $e;
            }
            Audit::record(self::uuidActor($actor),'menu.item.moved','menu-item',(string)$id,['panel'=>$panel,'sortOrder'=>$sort,'parentId'=>$parent]);
            Response::json(['ok'=>true,'id'=>$id,'panel'=>$panel,'sortOrder'=>$sort,'parentId'=>$parent,'shared'=>$shared,'visible'=>$visible]);
        }

        if (preg_match('#^/api/dashboard/menu-items/([0-9]+)/panels/([a-zA-Z0-9_-]+)$#D',$path,$match) && $method==='PATCH') {
            $actor=self::guard($request,'menus:manage');
            $body=$request->json();
            $sort=filter_var($body['sortOrder']??0,FILTER_VALIDATE_INT);
            $shared=array_key_exists('shared',$body)?(bool)$body['shared']:true;
            $visible=array_key_exists('visible',$body)?(bool)$body['visible']:true;
            $q=$db->prepare('INSERT INTO menu_item_panels(menu_item_id,panel_code,is_shared,sort_order,is_visible) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE is_shared=VALUES(is_shared),sort_order=VALUES(sort_order),is_visible=VALUES(is_visible)');
            $q->execute([(int)$match[1],$match[2],$shared?1:0,$sort===false?0:$sort,$visible?1:0]);
            Audit::record(self::uuidActor($actor),'menu.item.panel_updated','menu-item',(string)$match[1],['panel'=>$match[2]]);
            Response::json(['ok'=>true]);
        }

        return false;
    }
}
