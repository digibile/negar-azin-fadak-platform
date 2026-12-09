begin;

-- The canonical 148 menu definitions are now the sole admin navigation
-- source. Older child records under the same 20 roots are retained for
-- compatibility and module ownership, but are hidden from the admin tree.
insert into menu_item_panels(menu_item_id,panel_code,is_shared,sort_order,is_visible)
select child.id,'admin',true,child.sort_order,false
from menu_items child
join menu_items parent on parent.id=child.parent_id
where parent.menu_key=any(array[
 '01-dashboard','02-organizations','03-users-access','04-customers-360',
 '05-smart-calendar','06-business-rules','07-sla','08-accounting-finance',
 '09-commerce-stores','10-domains','11-merchants','12-sellers',
 '13-payments-settlement','14-form-builder','15-menu-builder','16-page-builder',
 '17-frontend-management','18-notifications','19-documents-governance','20-system-settings'
])
and coalesce(child.menu_key,'') not like 'panel-%'
on conflict(menu_item_id,panel_code) do update
set is_shared=excluded.is_shared,
    sort_order=excluded.sort_order,
    is_visible=false;

commit;
