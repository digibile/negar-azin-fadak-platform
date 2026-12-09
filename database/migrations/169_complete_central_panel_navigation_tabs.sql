begin;

-- Give each implemented calendar, business-rule and SLA workspace tab a
-- distinct canonical menu destination. This keeps one owner per workspace
-- while preventing several menu labels from opening the same default tab.
update menu_items
set title=case menu_key
  when 'panel-05-child-02' then 'رویدادها'
  when 'panel-05-child-03' then 'روزهای کاری و تعطیلات'
  when 'panel-05-child-04' then 'سررسیدها'
  when 'panel-06-child-02' then 'شرایط و محرک‌ها'
  when 'panel-06-child-03' then 'اقدامات و اتوماسیون'
  when 'panel-07-child-01' then 'تعهدات خدمت'
  when 'panel-07-child-03' then 'سیاست زمان پاسخ'
  when 'panel-07-child-04' then 'نقض تعهدات'
  else title
end,
path=case menu_key
  when 'panel-05-child-01' then '/modules/?code=05-smart-calendar&tab=smart-calendar-1'
  when 'panel-05-child-02' then '/modules/?code=05-smart-calendar&tab=smart-calendar-3'
  when 'panel-05-child-03' then '/modules/?code=05-smart-calendar&tab=smart-calendar-2'
  when 'panel-05-child-04' then '/modules/?code=05-smart-calendar&tab=smart-calendar-4'
  when 'panel-06-child-01' then '/modules/?code=06-business-rules&tab=business-rules-1'
  when 'panel-06-child-02' then '/modules/?code=06-business-rules&tab=business-rules-2'
  when 'panel-06-child-03' then '/modules/?code=06-business-rules&tab=business-rules-3'
  when 'panel-07-child-01' then '/modules/?code=07-sla&tab=sla-1'
  when 'panel-07-child-02' then '/modules/?code=07-sla&tab=sla-2'
  when 'panel-07-child-03' then '/modules/?code=07-sla&tab=sla-3'
  when 'panel-07-child-04' then '/modules/?code=07-sla&tab=sla-5'
  else path
end,
updated_at=now()
where menu_key in (
 'panel-05-child-01','panel-05-child-02','panel-05-child-03','panel-05-child-04',
 'panel-06-child-01','panel-06-child-02','panel-06-child-03',
 'panel-07-child-01','panel-07-child-02','panel-07-child-03','panel-07-child-04'
);

with children(menu_key,parent_key,title,path,sort_order,permission) as (values
 ('panel-05-child-05','05-smart-calendar','برنامه‌ریزی','/modules/?code=05-smart-calendar&tab=smart-calendar-5',50,'modules:smart-calendar:read'),
 ('panel-06-child-04','06-business-rules','اولویت اجرای قواعد','/modules/?code=06-business-rules&tab=business-rules-4',40,'modules:business-rules:read'),
 ('panel-06-child-05','06-business-rules','نسخه‌بندی قواعد','/modules/?code=06-business-rules&tab=business-rules-5',50,'modules:business-rules:read'),
 ('panel-07-child-05','07-sla','سیاست زمان حل','/modules/?code=07-sla&tab=sla-4',50,'modules:sla:read')
)
insert into menu_items(menu_key,parent_id,title,path,sort_order,permission,children,is_active)
select c.menu_key,p.id,c.title,c.path,c.sort_order,c.permission,'[]'::jsonb,true
from children c
join menu_items p on p.menu_key=c.parent_key
on conflict(menu_key) where menu_key is not null do update
set parent_id=excluded.parent_id,
    title=excluded.title,
    path=excluded.path,
    sort_order=excluded.sort_order,
    permission=excluded.permission,
    children='[]'::jsonb,
    is_active=true,
    updated_at=now();

commit;
