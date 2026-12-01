-- Run once per cluster when the control plane has not already provisioned the two roles.
begin;
create role file_service_api nologin;
create role file_service_gc nologin;
commit;
