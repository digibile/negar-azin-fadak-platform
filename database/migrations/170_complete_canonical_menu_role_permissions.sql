begin;

-- The canonical panel roots and their child entries use distinct permission
-- keys in several domains. Grant the existing read-only roles the exact
-- child keys so the database-driven menu does not hide valid submenu entries.
insert into role_permissions(role,permission)
select r.role,p.permission
from (values ('admin'),('manager'),('viewer')) as r(role)
cross join (values
 ('modules:domain-management:read'),
 ('modules:acceptors:read'),
 ('modules:sellers:read'),
 ('modules:payments-settlement:read'),
 ('modules:page-builder:read'),
 ('modules:frontend-management:read'),
 ('modules:communications:read'),
 ('modules:documents-governance:read')
) as p(permission)
on conflict do nothing;

commit;
