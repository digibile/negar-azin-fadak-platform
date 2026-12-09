begin;

-- Keep the canonical reconciliation submenu on the existing accounting
-- reconciliation workspace instead of the generic operational record form.
update menu_items
set path='/modules/?code=49-reconciliation&tab=reconciliation',
    updated_at=now()
where menu_key='panel-08-child-18'
  and parent_id=(select id from menu_items where menu_key='08-accounting-finance');

commit;
