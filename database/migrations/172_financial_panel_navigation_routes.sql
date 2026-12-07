begin;

-- Route the financial report and management-accounting entries to their
-- existing dedicated finance workspace tabs instead of the same budget page.
update menu_items
set path=case menu_key
  when 'panel-08-child-03' then '/modules/?code=08-accounting-finance&tab=reports'
  when 'panel-08-child-19' then '/modules/?code=08-accounting-finance&tab=centers'
  else path
end,
updated_at=now()
where menu_key in ('panel-08-child-03','panel-08-child-19');

commit;
